// Autenticación de la edición para GitHub + Cloudflare. Ningún token de GitHub llega al navegador.
const enc=new TextEncoder()
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('/','_').replaceAll('+','-').replace(/=+$/,'')
export const random=()=>b64url(crypto.getRandomValues(new Uint8Array(32)))
const digest=async text=>b64url(await crypto.subtle.digest('SHA-256',enc.encode(text)))
const policy='; Secure; HttpOnly; SameSite=Lax; Path=/; Max-Age='
const loginName='__Host-pliego_login',authName='__Host-pliego_sid'
const cookie=(key,value,lifetime)=>key+'='+value+policy+lifetime
const value=(req,name)=>(req.headers.get('Cookie')||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(name+'='))?.slice(name.length+1)
const expiry=8*3600
const validKey=s=>/^[a-zA-Z0-9_-]{43}$/.test(s||'')
const redirect=(where,...cookies)=>{
  const headers=new Headers({Location:where})
  for(const item of cookies)headers.append('Set-Cookie',item)
  return new Response(null,{status:303,headers})
}
export function ready(env){
  return !!(env.PDFS && env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && /^[1-9]\d{0,15}$/.test(env.GITHUB_OWNER_ID))
}
export async function begin(request,env){
  const origin=new URL(request.url).origin
  const nonce=random(),verifier=random()
  const to=new URL('https://github.com/login/oauth/authorize')
  to.search=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:origin+'/auth/callback',
    state:nonce,code_challenge:await digest(verifier),code_challenge_method:'S256',allow_signup:'false',prompt:'select_account'})
  return redirect(to.href,cookie(loginName,nonce+'.'+verifier,600))
}
const sessionKey=async id=>'sesiones/'+await digest(id)
export async function callback(req,env,network=fetch){
  const url=new URL(req.url)
  const [nonce,verifier]=(value(req,loginName)||'').split('.')
  const clear=cookie(loginName,'',0)
  const fail=reason=>redirect('/admin?error='+reason,clear)
  const code=url.searchParams.get('code')
  if(!validKey(verifier)||!validKey(nonce)||url.searchParams.get('state')!==nonce||!code)return fail('estado')
  try{
    const tokenRes=await network('https://github.com/login/oauth/access_token',{
      method:'POST',redirect:'error',headers:{Accept:'application/json','User-Agent':'Pliego-Auth'},
      body:new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code,
        redirect_uri:url.origin+'/auth/callback',code_verifier:verifier})
    })
    if(!tokenRes.ok)return fail('conexion')
    const {access_token:token}=await tokenRes.json()
    if(!token)return fail('conexion')
    const profile=await network('https://api.github.com/user',{redirect:'error',headers:{
      Authorization:'Bearer '+token,Accept:'application/vnd.github+json','User-Agent':'Pliego-Auth'}})
    if(!profile.ok)return fail('conexion')
    const user=await profile.json()
    if(!user.id||user.type!=='User'||String(user.id)!==String(env.GITHUB_OWNER_ID))return fail('cuenta')
    const sid=random()
    const info={id:String(user.id),login:user.login,until:Date.now()+expiry*1000}
    await env.PDFS.put(await sessionKey(sid),JSON.stringify(info))
    return redirect('/admin',clear,cookie(authName,sid,expiry))
  }catch{return fail('conexion')}
}
export async function identity(req,env){
  const sid=value(req,authName)
  if(!validKey(sid)||!ready(env)) return null
  const key=await sessionKey(sid),record=await env.PDFS.get(key)
  if(!record)return null
  const data=await record.json()
  if(data.id!==String(env.GITHUB_OWNER_ID)||!Number.isFinite(data.until)||data.until<=Date.now()){
    await env.PDFS.delete(key)
    return null
  }
  return data
}
export async function logout(req,env){
  const sid=value(req,authName)
  if(validKey(sid))await env.PDFS.delete(await sessionKey(sid))
  return new Response(null,{status:204,headers:{'Set-Cookie':cookie(authName,'',0)}})
}
export async function sweep(env){
  const result=await env.PDFS.list({prefix:'sesiones/',limit:1000})
  const expired=result.objects.filter(o=>o.uploaded.getTime()+expiry*1000<Date.now()).map(o=>o.key)
  if(expired.length)await env.PDFS.delete(expired)
}
