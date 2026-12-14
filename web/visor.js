let library,resources
async function engine(){
  library??=import('./pdf.min.mjs')
  const pdf=await library
  pdf.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.min.mjs',import.meta.url).href
  return pdf
}
class Resources {
  async fetch({filename}){
    resources??=fetch(new URL('recursos.json',import.meta.url)).then(r=>r.json())
    const files=await resources
    if(!Object.hasOwn(files,filename))throw Error('Recurso de impresión no disponible')
    return Uint8Array.from(atob(files[filename]),c=>c.charCodeAt(0))
  }
}
function parse(lib,source){
  return lib.getDocument({...source,BinaryDataFactory:Resources,cMapPacked:true,useWorkerFetch:false,isEvalSupported:false,enableXfa:false,stopAtErrors:false})
}
export async function inspect(file){
  if(!file || !/\.pdf$/i.test(file.name))throw Error('Selecciona un archivo PDF.')
  if(file.size>80*1024*1024)throw Error('Elige un PDF de hasta 80 MB.')
  const lib=await engine()
  const task=parse(lib,{data:new Uint8Array(await file.arrayBuffer())})
  try{
    const pdf=await task.promise
    await pdf.getPage(1)
    return pdf.numPages
  }catch(e){throw Error(e.name==='PasswordException'?'Elige una copia del PDF sin contraseña.':'No se puede leer este PDF.')}
  finally{await task.destroy().catch(()=>{})}
}
export function drawBrand(target,brand){
  target.replaceChildren()
  if(brand.logo==='default'){
    target.innerHTML='<svg viewBox="0 0 34 32" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M1 7 11 2v23L1 30zm11.8 0 10-5v23l-10 5zm11.8 0 8.4-4.2v23L24.6 30z"/></svg>'
  }else if(brand.logo){
    const img=new Image()
    img.src=brand.logo;img.alt=brand.hideName?brand.name:''
    target.append(img)
  }
  if(!brand.hideName||!brand.logo){
    const name=document.createElement('span')
    name.textContent=brand.name;target.append(name)
  }
}
export function chooseLayout(width,layout,ratio,count,hasMobile){
  const mobile=width<=700&&hasMobile
  const pairs=count>1 && width>=1100 && (layout==='pairs'||layout==='auto'&&ratio<.87)
  return {mobile,pairs}
}
export function show(data){
  const brand=document.querySelector('#brand'),sheets=document.querySelector('#document'),note=document.querySelector('#note')
  drawBrand(brand,data.brand)
  document.title=data.brand.name
  brand.hidden=false
  let token=0,task=null,observer,items=[],ratio=1,currentUrl,resizeTimer
  const visible=new Set()
  const viewport=()=>document.documentElement.clientWidth
  const source=()=>viewport()<=700&&data.mobile?data.mobile:data.main
  function layout(){
    const pair=chooseLayout(viewport(),data.layout,ratio,items.length,!!data.mobile).pairs
    sheets.className=pair?'pairs':ratio<1?'portrait':'landscape'
    sheets.style.setProperty('--fit',Math.max(800,(innerHeight-115)*ratio)+'px')
  }
  function forget(item){
    item.pass++
    item.render?.cancel()
    if(item.canvas){item.canvas.width=0;item.canvas.remove();item.canvas=null}
    item.width=0;item.page?.cleanup()
  }
  async function paint(item){
    const w=Math.round(item.holder.getBoundingClientRect().width)
    if(!w||item.width===w)return
    item.width=w;item.render?.cancel()
    const pass=++item.pass
    try{
      const page=await item.pdf.getPage(item.n)
      if(pass!==item.pass||!item.holder.isConnected)return
      item.page=page
      const natural=page.getViewport({scale:1})
      const ratio=natural.width/natural.height
      item.holder.style.aspectRatio=String(ratio)
      const scale=Math.min(Math.max(1.7,devicePixelRatio)*w/natural.width,Math.sqrt(10000000/(natural.width*natural.height)),7800/Math.max(natural.width,natural.height))
      const view=page.getViewport({scale})
      const canvas=document.createElement('canvas')
      canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height)
      canvas.setAttribute('aria-hidden','true')
      item.render=page.render({canvasContext:canvas.getContext('2d',{alpha:false}),viewport:view})
      await item.render.promise
      if(pass!==item.pass||!item.holder.isConnected)return
      if(item.canvas){item.canvas.width=0;item.canvas.remove()}
      item.holder.append(canvas);item.canvas=canvas;item.render=null
      if(!item.text){
        item.text=document.createElement('span')
        item.text.className='sr';item.holder.append(item.text)
        page.getTextContent().then(c=>{item.text.textContent=c.items.map(x=>x.str).join(' ')}).catch(()=>{})
      }
    }catch(e){
      if(pass===item.pass&&item.holder.isConnected&&e.name!=='RenderingCancelledException'){
        item.holder.textContent='No se ha podido mostrar esta página.'
      }
    }
  }
  function clear(){
    observer?.disconnect()
    items.forEach(forget);visible.clear();items=[]
    task?.destroy().catch(()=>{})
    sheets.replaceChildren()
  }
  async function open(){
    const seq=++token
    const active=items.length?Math.max(0,items.findIndex(i=>i.holder.getBoundingClientRect().bottom>90)):0
    clear()
    currentUrl=source()
    try{
      const lib=await engine()
      if(seq!==token)return
      const options=currentUrl.startsWith('blob:')?{data:new Uint8Array(await (await fetch(currentUrl)).arrayBuffer())}:{url:currentUrl,disableAutoFetch:true,disableStream:true,rangeChunkSize:512*1024}
      if(seq!==token)return
      task=parse(lib,options)
      const pdf=await task.promise
      const v=(await pdf.getPage(1)).getViewport({scale:1})
      if(seq!==token)return
      ratio=v.width/v.height
      observer=new IntersectionObserver(events=>{
        for(const entry of events){
          if(seq!==token)return
          const item=items[Number(entry.target.dataset.index)]
          if(entry.isIntersecting){visible.add(item);paint(item)}
          else if(visible.delete(item))forget(item)
        }
      },{rootMargin:'650px 0px'})
      const batch=document.createDocumentFragment()
      for(let i=0;i<pdf.numPages;i++){
        const holder=document.createElement('section')
        holder.dataset.index=i;holder.setAttribute('aria-label','Página '+(i+1));holder.className='sheet'
        holder.style.aspectRatio=String(ratio)
        items.push({holder,n:i+1,pdf,pass:0})
        batch.append(holder)
      }
      layout()
      sheets.append(batch);note.hidden=true
      if(active>0)items[Math.min(active,items.length-1)].holder.scrollIntoView()
      items.forEach(i=>observer.observe(i.holder))
    }catch(e){
      if(seq!==token)return
      note.textContent='La presentación no está disponible. Comprueba el enlace o vuelve a abrirlo.'
      note.hidden=false
    }
  }
  function resize(){
    clearTimeout(resizeTimer)
    resizeTimer=setTimeout(()=>{
      if(currentUrl!==source())open()
      else{layout();visible.forEach(paint)}
    },120)
  }
  function move(e){
    if(!items.length||!['ArrowRight','ArrowLeft'].includes(e.key))return
    const i=Math.max(0,items.findIndex(item=>item.holder.getBoundingClientRect().bottom>95))
    const step=sheets.classList.contains('pairs')?2:1
    const destination=i+(e.key==='ArrowRight'?step:-step)
    if(items[destination])items[destination].holder.scrollIntoView()
  }
  window.addEventListener('keydown',move);window.addEventListener('resize',resize)
  open()
  return ()=>{++token;clearTimeout(resizeTimer);window.removeEventListener('resize',resize);window.removeEventListener('keydown',move);clear()}
}
export async function thumbnail(url,target){
  const lib=await engine()
  const src=url.startsWith('blob:')?{data:new Uint8Array(await(await fetch(url)).arrayBuffer())}:{url,disableAutoFetch:true,disableStream:true}
  if(!target.isConnected)return
  const task=parse(lib,src)
  try{
    const pdf=await task.promise
    const page=await pdf.getPage(1)
    if(!target.isConnected)return
    const view=page.getViewport({scale:1}),v=page.getViewport({scale:154/Math.max(view.width,view.height)})
    const c=document.createElement('canvas')
    c.width=Math.ceil(v.width);c.height=Math.ceil(v.height)
    await page.render({canvasContext:c.getContext('2d'),viewport:v}).promise
    target.replaceChildren(c)
  }finally{await task.destroy().catch(()=>{})}
}
