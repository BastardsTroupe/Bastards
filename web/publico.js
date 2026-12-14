import {show} from './visor.js'
const base=location.origin+location.pathname
try{
  const result=await fetch(base+'/meta',{credentials:'omit',cache:'no-store'})
  if(!result.ok)throw Error()
  const info=await result.json()
  show({brand:info.brand,main:base+'/main',mobile:info.mobile?base+'/mobile':null,layout:info.layout})
}catch{document.getElementById('note').textContent='La presentación no está disponible.'}
