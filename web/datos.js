let version
export const demo=false
export function address(item,part){return location.origin+'/api/items/'+item.id+'/'+part+'?v='+item.updated}
export async function call(path,method='GET',body){
  const headers={'X-Pliego':'1'}
  const options={method,headers,cache:'no-store',credentials:'same-origin',redirect:'error'}
  if(version)headers['X-Revision']=version
  if(body?.file){
    headers['Content-Type']='application/pdf'
    headers['X-Pages']=String(body.pages)
    headers['X-File']=encodeURIComponent(body.file.name)
    options.body=body.file
  }else if(body!==undefined){
    headers['Content-Type']='application/json'
    options.body=JSON.stringify(body)
  }
  let res
  try{res=await fetch('/api/'+path,options)}
  catch{throw Error('No hay conexión. Actualiza el panel para comprobar los cambios.')}
  if(res.status===401){location.replace('/admin');throw Error('Tu sesión ha caducado.')}
  if(res.status===204)return null
  const data=await res.json().catch(()=>({}))
  if(!res.ok||!data.revision)throw Error(data.error||'No se pudo completar la operación.')
  version=data.revision
  return data
}
