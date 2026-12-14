// Pruebas sin red. Los dobles sustituyen únicamente a GitHub, R2 y el servicio de archivos estáticos.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import worker from '../worker.mjs'
import {callback} from '../acceso.mjs'
import {chooseLayout} from '../web/visor.js'

const origin='https://pliego.test'
class MemoryR2{
  records=new Map()
  version=0
  async put(key,value,{onlyIf:c}={}){
    const old=this.records.get(key)
    if(c?.get?.('if-none-match')==='*'&&old)return null
    if(c?.etagMatches&&old?.etag!==c.etagMatches)return null
    const bytes=new Uint8Array(await new Response(value).arrayBuffer())
    const record={key,bytes,size:bytes.length,etag:String(++this.version),uploaded:new Date()}
    this.records.set(key,record)
    return record
  }
  async get(key,{range}={}){
    const x=this.records.get(key)
    if(!x)return null
    const bytes=range?x.bytes.slice(range.offset,range.offset+range.length):x.bytes
    return {...x,body:new Response(bytes).body,text:()=>new Response(bytes).text(),json:()=>new Response(bytes).json()}
  }
  async delete(keys){for(const k of [keys].flat())this.records.delete(k)}
  async list({prefix}){return {objects:[...this.records.values()].filter(x=>x.key.startsWith(prefix))}}
}
function setup(){
  return {GITHUB_CLIENT_ID:'prueba',GITHUB_CLIENT_SECRET:'prueba',GITHUB_OWNER_ID:'123',PDFS:new MemoryR2(),
    ASSETS:{async fetch(req){
      const name=new URL(req.url).pathname
      try{return new Response(await readFile(new URL('../web'+name,import.meta.url)))}
      catch{return new Response('',{status:404})}
    }}}
}
const run=(env,path,params={})=>worker.fetch(new Request(origin+path,params),env,{waitUntil(){}})
const get=(env,path,cookie='',headers={})=>run(env,path,{headers:{cookie,...headers}})
const sid=res=>res.headers.getSetCookie().find(s=>s.startsWith('__Host-pliego_sid='))?.split(';')[0]
async function login(env,id=123,valid=true){
  const first=await get(env,'/auth/github')
  const target=new URL(first.headers.get('location')),q=target.searchParams
  assert.equal(target.host,'github.com')
  assert.equal(q.get('scope'),null)
  assert.equal(q.get('redirect_uri'),origin+'/auth/callback')
  assert.equal(q.get('code_challenge_method'),'S256')
  const cookie=first.headers.getSetCookie()[0].split(';')[0]
  const state=valid?q.get('state'):'invalid'
  let checked=false,api=false
  const result=await callback(new Request(origin+'/auth/callback?code=ok&state='+state,{headers:{cookie}}),env,async(url,opt)=>{
    if(url==='https://github.com/login/oauth/access_token'){
      checked=createHash('sha256').update(opt.body.get('code_verifier')).digest('base64url')===q.get('code_challenge')
      return Response.json({access_token:'test'})
    }
    api=url==='https://api.github.com/user'&&opt.headers.Authorization==='Bearer test'
    return Response.json({id,login:'prueba',type:'User'})
  })
  assert.equal(checked,valid)
  assert.equal(api,valid)
  return result
}
function change(env,cookie,revision,path,method,body,extra={}){
  const pdf=typeof body==='string'
  const headers={cookie,Origin:origin,'X-Pliego':'1','X-Revision':revision,...(pdf?{
    'Content-Type':'application/pdf','X-File':encodeURIComponent('Borrador interno.pdf'),'X-Pages':'2','Content-Length':String(Buffer.byteLength(body))
  }:{'Content-Type':'application/json'}),...extra}
  return run(env,'/api/'+path,{method,headers,body:pdf?body:JSON.stringify(body)})
}
const pdf='%PDF-1.6\ncontenido de muestra\n%%EOF'
test('El panel, los documentos y el código de edición requieren sesión. La configuración falla con acceso cerrado.',async()=>{
  const env=setup()
  assert.match(await(await get(env,'/admin')).text(),/Entrar con GitHub/)
  for(const path of ['/admin/panel.js','/api/catalog','/admin/previa','/admin/lector','/panel.html','/datos.js','/lector-local.html']){
    assert.equal((await get(env,path)).status,401)
  }
  assert.equal((await change(env,'','new','items','POST',pdf)).status,401)
  delete env.GITHUB_CLIENT_SECRET
  assert.equal((await get(env,'/api/catalog')).status,503)
  assert.match(await(await get(env,'/admin')).text(),/Configuración pendiente/)
})
test('GitHub simulado rechaza el estado alterado y una cuenta con otro ID. Cambio de dueño y cierre invalidan la sesión.',async()=>{
  const env=setup()
  const wrongState=await login(env,123,false),other=await login(env,987)
  assert.equal(sid(wrongState),undefined)
  assert.equal(sid(other),undefined)
  assert.equal(other.headers.get('location'),'/admin?error=cuenta')
  assert.equal(env.PDFS.records.size,0)
  const ok=await login(env),cookie=sid(ok)
  assert.match(ok.headers.getSetCookie().join(' '),/Secure; HttpOnly; SameSite=Lax/)
  assert.match(await(await get(env,'/admin',cookie)).text(),/Subir PDF/)
  assert.equal((await get(env,'/admin/previa',cookie)).headers.get('x-frame-options'),'SAMEORIGIN')
  assert.equal((await get(env,'/api/catalog',cookie)).status,200)
  env.GITHUB_OWNER_ID='987'
  assert.equal((await get(env,'/api/catalog',cookie)).status,401)
  env.GITHUB_OWNER_ID='123'
  const cookie2=sid(await login(env))
  assert.equal((await change(env,cookie2,'','logout','POST')).status,204)
  assert.equal((await get(env,'/api/catalog',cookie2)).status,401)
})
test('Se rechazan otros orígenes, revisiones desactualizadas, archivos inválidos y logos externos.',async()=>{
  const env=setup(),cookie=sid(await login(env))
  const send=(b,h,rev='new')=>change(env,cookie,rev,'items','POST',b,h)
  assert.equal((await send(pdf,{Origin:'https://otro.test'})).status,403)
  assert.equal((await send(pdf,{'X-Pliego':''})).status,403)
  assert.equal((await send(pdf,{'Content-Length':String(81*1024*1024)})).status,413)
  assert.equal((await send('datos inválidos')).status,400)
  assert.equal((await change(env,cookie,'new','brand','PUT',{name:'Estudio',logo:'https://otro.test/logo.png'})).status,400)
  assert.equal((await send(pdf)).status,200)
  assert.equal((await send(pdf)).status,409)
  assert.equal((await env.PDFS.list({prefix:'documentos/'})).objects.length,1)
})
test('Un borrador solo se muestra al dueño. Un enlace permite leer un solo documento, reemplazar, desactivar y eliminar.',async()=>{
  const env=setup(),cookie=sid(await login(env))
  let revision=(await(await get(env,'/api/catalog',cookie)).json()).revision
  async function act(path,method,payload){
    const r=await change(env,cookie,revision,path,method,payload)
    assert.equal(r.status,200)
    const result=await r.json()
    revision=result.revision
    return result.items[0]
  }
  const doc=await act('items','POST',pdf)
  const route='items/'+doc.id
  assert.equal(doc.share,null)
  assert.equal(doc.main.key,undefined)
  assert.equal((await get(env,'/api/'+route+'/main')).status,401)
  assert.equal((await get(env,'/p/'+'a'.repeat(43)+'/main')).status,404)
  assert.equal(await(await get(env,'/api/'+route+'/main',cookie)).text(),pdf)
  const brand={name:'Mi Estudio',logo:'',hideName:false}
  await act('brand','PUT',brand)
  await act(route,'PATCH',{layout:'single',title:'Nombre reservado'})
  const doc2=await act(route+'/link','PUT',{publish:true})
  const url='/p/'+doc2.share
  assert.match(doc2.share,/^[\w-]{43}$/)
  const page=await(await get(env,url)).text()
  assert.doesNotMatch(page,/admin|button|Nombre reservado|Borrador interno/)
  assert.match(page,/publico\.js/)
  assert.deepEqual(await(await get(env,url+'/meta')).json(),{brand,layout:'single',mobile:false})
  assert.equal((await get(env,url+'/mobile')).status,404)
  let r=await get(env,url+'/main','',{Range:'bytes=0-4'})
  assert.equal(r.status,206)
  assert.equal(await r.text(),'%PDF-')
  assert.equal(r.headers.get('Content-Range'),'bytes 0-4/'+pdf.length)
  assert.match(r.headers.get('Cache-Control'),/no-store/)
  assert.equal((await get(env,url+'/main','',{Range:'bytes=500-900'})).status,416)
  assert.equal((await change(env,'',revision,route,'DELETE')).status,401)
  assert.equal((await act(route+'/main','PUT',pdf+'v2')).share,doc2.share)
  assert.equal(await(await get(env,url+'/main')).text(),pdf+'v2')
  await act(route+'/mobile','PUT',pdf+'tel')
  assert.equal(await(await get(env,url+'/mobile')).text(),pdf+'tel')
  assert.equal((await(await get(env,url+'/meta')).json()).mobile,true)
  await act(route+'/mobile','DELETE')
  assert.equal((await get(env,url+'/mobile')).status,404)
  await act(route+'/link','PUT',{publish:false})
  for(const suffix of ['','/main','/meta'])assert.equal((await get(env,url+suffix)).status,404)
  const next=await act(route+'/link','PUT',{publish:true})
  assert.notEqual(next.share,doc2.share)
  await act(route+'/mobile','PUT',pdf+'tel')
  await act(route,'DELETE')
  assert.equal((await get(env,'/p/'+next.share+'/main')).status,404)
  assert.equal((await env.PDFS.list({prefix:'documentos/'})).objects.length,0)
})
test('El modo automático empareja páginas verticales y distingue móvil, tableta y PC',()=>{
  assert.deepEqual(chooseLayout(390,'pairs',.71,4,true),{mobile:true,pairs:false})
  assert.deepEqual(chooseLayout(700,'auto',.71,4,false),{mobile:false,pairs:false})
  assert.deepEqual(chooseLayout(701,'auto',.7,4,true),{mobile:false,pairs:false})
  assert.equal(chooseLayout(1100,'auto',.71,4,true).pairs,true)
  assert.equal(chooseLayout(1600,'auto',1.45,3,false).pairs,false)
  assert.equal(chooseLayout(1400,'pairs',1.45,3,false).pairs,true)
  assert.equal(chooseLayout(1400,'pairs',.71,1,false).pairs,false)
  assert.equal(chooseLayout(1400,'single',.76,3,false).pairs,false)
})
