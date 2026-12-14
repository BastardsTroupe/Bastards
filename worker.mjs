import {begin,callback,identity,logout,ready,random,sweep} from './acceso.mjs'
const DB='pliego/catalogo-v1.json'
const LIMIT=80*1024*1024
const common={
  'Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY',
  'X-Robots-Tag':'noindex, nofollow, noarchive','Cache-Control':'private, no-store, max-age=0',
  'Permissions-Policy':'geolocation=(), microphone=(), camera=()',
  'Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data:; connect-src 'self' blob:; frame-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"
}
const json=(obj,status=200)=>Response.json(obj,{status})
class Problem extends Error{constructor(status,msg){super(msg);this.status=status}}
const fail=(s,t)=>{throw new Problem(s,t)}
const miss=()=>fail(404,'La presentación no está disponible.')
const conflict=()=>fail(409,'Hay cambios en otra ventana. Actualiza el panel y vuelve a intentarlo.')
const clean=(input,max)=>typeof input==='string'?input.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):''
function asset(req,env,file){
  const url=new URL('/'+file,req.url)
  return env.ASSETS.fetch(new Request(url,{method:'GET'}))
}
async function load(env){
  const catalog=await env.PDFS.get(DB)
  if(!catalog)return {etag:'new',data:{brand:{name:'Pliego',logo:'default',hideName:false},items:[]}}
  return {etag:catalog.etag,data:await catalog.json()}
}
const info=part=>part?{name:part.name,size:part.size,pages:part.pages}:null
function adminView(state,user){
  return {revision:state.etag,login:user.login,brand:state.data.brand,
    items:state.data.items.map(it=>({...it,main:info(it.main),mobile:info(it.mobile)}))}
}
async function readJson(req){
  if(!req.headers.get('Content-Type')?.startsWith('application/json')||Number(req.headers.get('Content-Length')||0)>1000000)fail(400,'Datos de formulario no válidos.')
  try{const o=await req.json();if(o&&typeof o==='object'&&!Array.isArray(o))return o}catch{}
  fail(400,'No se pudo leer el formulario.')
}
async function upload(req,env){
  const size=Number(req.headers.get('Content-Length')),pages=Number(req.headers.get('X-Pages'))
  if(!Number.isInteger(size)||size<=5||!req.body||req.headers.get('Content-Type')!=='application/pdf')fail(400,'Selecciona un archivo PDF válido.')
  if(size>LIMIT)fail(413,'El PDF supera los 80 MB de esta edición.')
  if(!Number.isInteger(pages)||pages<1||pages>100000)fail(400,'Número de páginas no válido.')
  let name
  try{name=clean(decodeURIComponent(req.headers.get('X-File')||''),140)}catch{}
  if(!name||!/\.pdf$/i.test(name))fail(400,'Elige un archivo con extensión PDF.')
  const key='documentos/'+random()+'.pdf'
  const result=await env.PDFS.put(key,req.body,{httpMetadata:{contentType:'application/pdf'}})
  const head=await env.PDFS.get(key,{range:{offset:0,length:Math.min(1024,size)}})
  if(result.size!==size||!head||!(await head.text()).includes('%PDF-')){
    await env.PDFS.delete(key)
    fail(400,'El archivo no contiene un PDF válido.')
  }
  return {key,name,size,pages}
}
async function sendPdf(req,env,part){
  if(!part)miss()
  const total=part.size
  const headers={'Content-Type':'application/pdf','Accept-Ranges':'bytes','Content-Disposition':'inline; filename="presentacion.pdf"'}
  let offset=0,end=total-1,range=req.headers.get('Range')
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(range)
    if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}})
    if(!match[1])offset=Math.max(0,total-Number(match[2]))
    else{offset=Number(match[1]);if(match[2])end=Math.min(end,Number(match[2]))}
    if(offset>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+total}})
    headers['Content-Range']='bytes '+offset+'-'+end+'/'+total
  }
  const length=end-offset+1
  headers['Content-Length']=String(length)
  let body=null
  if(req.method!=='HEAD'){
    const file=await env.PDFS.get(part.key,range?{range:{offset,length}}:{})
    if(!file)miss()
    body=file.body
  }
  return new Response(body,{status:range?206:200,headers})
}
const branding=body=>{
  const name=clean(body.name,62)
  const logo=body.logo
  if(!name)fail(400,'Indica un nombre para tu marca.')
  if(typeof logo!=='string'||logo.length>800000 || !(logo===''||logo==='default'||/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/=]+$/.test(logo)))fail(400,'Elige un logotipo de menor tamaño.')
  return {name,logo,hideName:Boolean(logo&&body.hideName)}
}
async function manage(req,env,user,path){
  const state=await load(env),data=state.data
  const verb=req.method
  const match=/^\/api\/items\/([0-9a-f-]{36})(?:\/(main|mobile|link))?$/.exec(path)
  const item=match?data.items.find(o=>o.id===match[1]):null
  const part=match?.[2]
  if(verb==='GET'&&path==='/api/catalog')return json(adminView(state,user))
  if(verb==='GET'||verb==='HEAD'){
    if(item&&['main','mobile'].includes(part))return sendPdf(req,env,item[part])
    miss()
  }
  if(req.headers.get('X-Revision')!==state.etag)conflict()
  const remove=[]
  let created
  if(path==='/api/brand'&&verb==='PUT'){
    data.brand=branding(await readJson(req))
  }else if(path==='/api/items'&&verb==='POST'){
    created=await upload(req,env)
    data.items.unshift({id:crypto.randomUUID(),title:created.name.replace(/\.pdf$/i,'').slice(0,100)||'Presentación',
      updated:Date.now(),main:created,mobile:null,layout:'auto',share:null})
  }else if(item){
    item.updated=Date.now()
    if(part==='link'&&verb==='PUT'){
      const {publish}=await readJson(req)
      if(typeof publish!=='boolean')fail(400,'Estado de publicación no válido.')
      item.share=publish?(item.share||random()):null
    }else if((part==='main'||part==='mobile')&&verb==='PUT'){
      created=await upload(req,env)
      if(item[part])remove.push(item[part].key)
      item[part]=created
    }else if(part==='mobile'&&verb==='DELETE'&&item.mobile){
      remove.push(item.mobile.key)
      item.mobile=null
    }else if(!part&&verb==='PATCH'){
      const body=await readJson(req)
      if(!['auto','single','pairs'].includes(body.layout)||!clean(body.title,100))fail(400,'Revisa el nombre y la disposición.')
      item.title=clean(body.title,100)
      item.layout=body.layout
    }else if(!part&&verb==='DELETE'){
      remove.push(item.main.key)
      if(item.mobile)remove.push(item.mobile.key)
      data.items=data.items.filter(o=>o.id!==item.id)
    }else miss()
  }else miss()
  const onlyIf=state.etag==='new'?new Headers({'If-None-Match':'*'}):{etagMatches:state.etag}
  const saved=await env.PDFS.put(DB,JSON.stringify(data),{onlyIf,httpMetadata:{contentType:'application/json'}})
  if(!saved){
    if(created)await env.PDFS.delete(created.key)
    conflict()
  }
  state.etag=saved.etag
  if(remove.length)await env.PDFS.delete(remove)
  return json(adminView(state,user))
}
const viewerAssets=new Set(['visor.css','visor.js','publico.js','pdf.min.mjs','pdf.worker.min.mjs','recursos.json','Inter-400Regular.woff','Inter-700Bold.woff','entrada.css'])
const adminAssets=new Map([['/admin/panel.css','panel.css'],['/admin/panel.js','panel.js'],['/admin/datos.js','datos.js'],['/admin/lector','lector-local.html'],['/admin/previa','previa.html'],['/admin/previa.js','previa.js']])
async function route(req,env,ctx){
  const url=new URL(req.url),path=url.pathname
  const read=req.method==='GET'||req.method==='HEAD'
  if(!read && (req.headers.get('Origin')!==url.origin||req.headers.get('X-Pliego')!=='1'))fail(403,'Solicitud no autorizada.')
  if(read&&viewerAssets.has(path.slice(1)))return asset(req,env,path.slice(1))
  const link=/^\/p\/([A-Za-z0-9_-]{43})(?:\/(meta|main|mobile))?$/.exec(path)
  if(read&&link){
    const {data}=await load(env)
    const item=data.items.find(d=>d.share===link[1])
    if(!item) return link[2]?miss():new Response((await asset(req,env,'retirada.html')).body,{status:404,headers:{'content-type':'text/html;charset=UTF-8'}})
    if(!link[2])return asset(req,env,'presentacion.html')
    if(link[2]==='meta')return json({brand:data.brand,mobile:!!item.mobile,layout:item.layout})
    return sendPdf(req,env,item[link[2]])
  }
  if(path==='/'&&read)return asset(req,env,'inicio.html')
  if(!ready(env)){
    if(path==='/admin'&&read)return asset(req,env,'configurar.html')
    fail(503,'El propietario debe completar la configuración.')
  }
  if(path==='/auth/github'&&req.method==='GET')return begin(req,env)
  if(path==='/auth/callback'&&req.method==='GET'){
    const res=await callback(req,env)
    if(res.headers.get('location')==='/admin')ctx.waitUntil(sweep(env).catch(()=>{}))
    return res
  }
  const user=await identity(req,env)
  if(path==='/admin'&&read){
    if(user)return asset(req,env,'panel.html')
    return asset(req,env,url.searchParams.has('error')?'rechazo.html':'entrar.html')
  }
  if(!user)fail(401,'Inicia sesión con la cuenta propietaria de GitHub.')
  if(req.method==='POST'&&path==='/api/logout')return logout(req,env)
  if(read&&adminAssets.has(path))return asset(req,env,adminAssets.get(path))
  if(path.startsWith('/api/'))return manage(req,env,user,path)
  miss()
}
export default {
  async fetch(req,env,ctx){
    let out
    try{out=await route(req,env,ctx)}
    catch(e){out=e instanceof Problem?json({error:e.message},e.status):json({error:'No se pudo completar la operación. Actualiza la página e inténtalo de nuevo.'},500)}
    const res=new Response(req.method==='HEAD'?null:out.body,out)
    for(const [key,val] of Object.entries(common))res.headers.set(key,val)
    const p=new URL(req.url).pathname
    if(res.ok&&p.endsWith('.mjs'))res.headers.set('Content-Type','text/javascript;charset=utf-8')
    if(p==='/admin/previa'){
      res.headers.set('X-Frame-Options','SAMEORIGIN')
      res.headers.set('Content-Security-Policy',common['Content-Security-Policy'].replace("frame-ancestors 'none'","frame-ancestors 'self'"))
    }
    if(p==='/admin/lector'&&res.status===200)res.headers.delete('Content-Security-Policy')
    return res
  }
}
