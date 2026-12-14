import {show} from '../visor.js'
let dispose
addEventListener('message',e=>{
  if(e.origin!==location.origin||e.source!==parent)return
  if(e.data?.type==='pliego:hello')parent.postMessage({type:'pliego:ready'},location.origin)
  if(e.data?.type!=='pliego:preview')return
  const data=e.data.document
  dispose?.()
  if(!data)return
  dispose=show(data)
})
parent.postMessage({type:'pliego:ready'},location.origin)
