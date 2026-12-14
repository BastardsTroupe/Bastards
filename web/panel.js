import {drawBrand,inspect,thumbnail} from '../visor.js'
import {call,address,demo} from './datos.js'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const paths={
  stack:'M3 7l9-4 9 4-9 4z M3 12l9 4 9-4M3 17l9 4 9-4',
  paint:'M3 20h18M5 16v-3L16 2l4 4L9 17H5z M13 5l4 4',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9.5 9.2a2.6 2.6 0 1 1 4.1 2.2Q12 12.5 12 14M12 17h.01',
  exit:'M11 3H4v18h7M9 12h12m-5-5 5 5-5 5',close:'M6 6l12 12M6 18 18 6',
  plus:'M5 12h14M12 5v14',book:'M12 6Q8 3 2 4v14q6-1 10 2 4-3 10-2V4q-6-1-10 2v14',
  monitor:'M3 4h18v13H3z M9 21h6m-3-4v4',phone:'M7 2.5h10a1 1 0 0 1 1 1v17a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-17a1 1 0 0 1 1-1ZM11 18.5h2',
  expand:'M9 4H4v5m11-5h5v5m-16 6v5h5m6 0h5v-5',
  settings:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  file:'M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4',
  auto:'M3 4h18v16H3zM10 8H8v8h2m4-8h2v8h-2',one:'M5 3h14v18H5zM8.5 8h7m-7 4h7m-7 4h5',two:'M2 4h20v16H2zM12 4v16M5.5 8h3m-3 4h3m-3 4H8m7.5-8h3m-3 4h3m-3 4H18',
  replace:'M4 10a8 8 0 0 1 14-3l2 3m0-5v5h-5m5 4a8 8 0 0 1-14 3l-2-3m0 5v-5h5',
  link:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  eye:'M2 12Q12-2 22 12 12 26 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  trash:'M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7',
  upload:'M12 15V3m-5 5 5-5 5 5M3 16v4h18v-4'
}
const icon=k=>'<svg width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
all('[data-i]').forEach(n=>n.innerHTML=icon(n.dataset.i))
let model,selected,layout,brand,uploadType='add',phone=false,frameReady=false,timer,working=false
const frame=$('#frame'),area=$('#canvas'),preview=$('#preview')
const overlay=$('#overlay')
const layouts={
  auto:'En PC se emparejan las páginas verticales cuando hay espacio. En móvil se muestra una a la vez.',
  single:'Las páginas se muestran una debajo de otra en todas las pantallas.',
  pairs:'Dos páginas por fila a partir de 1100 px de ancho. En pantallas menores se muestra una.'
}
const fmt=part=>part.pages+(part.pages===1?' página':' páginas')+' · '+(part.size<1048576?Math.ceil(part.size/1024)+' KB':(part.size/1048576).toFixed(1).replace('.',',')+' MB')
const fileLabel=(part,name)=>{$(name+'-name').textContent=part.name;$(name+'-name').title=part.name;$(name+'-size').textContent=fmt(part)}
function toast(text,ms=3500){
  clearTimeout(timer)
  $('#toast').textContent=text;$('#toast').hidden=false
  timer=setTimeout(()=>$('#toast').hidden=true,ms)
}
function modal(title,message,ok,red=false,link=''){
  const dialog=$('#question')
  $('#q-title').textContent=title;$('#q-body').textContent=message
  $('#yes').classList.toggle('red',red);$('#yes').textContent=ok
  $('#copyable').hidden=!link;$('#copyable').value=link
  $('#yes').onclick=()=>dialog.close('yes')
  dialog.showModal();dialog.returnValue=''
  if(link)$('#copyable').select()
  return new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue==='yes'),{once:true}))
}
all('[data-dismiss]').forEach(b=>b.onclick=()=>b.closest('dialog').close('cancel'))
function drawer(name){
  const open=name&&getComputedStyle($(name+' .close-side')).display!=='none'
  overlay.hidden=!open
  for(const id of ['#library','#options'])$(id).classList.toggle('open',open&&id===name)
}
all('[data-close]').forEach(b=>b.onclick=()=>drawer(null))
overlay.onclick=()=>drawer(null)
$('#show-library').onclick=()=>drawer('#library')
$('#show-options').onclick=()=>drawer('#options')
$('#manage').onclick=()=>drawer('#library')
$('#big').onclick=()=>{
  const large=document.body.classList.toggle('big')
  $('#big').title=large?'Volver al panel':'Ampliar vista previa'
  $('#big').setAttribute('aria-label',$('#big').title)
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog[open]')){drawer(null);if(document.body.classList.contains('big'))$('#big').click()}})
window.addEventListener('resize',()=>{drawer(null);sizePreview()})
window.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==='pliego:ready'){
    frameReady=true;refreshPreview()
  }
})
function sizePreview(){
  const w=Math.min(area.clientWidth,phone?390:Infinity)
  const h=area.clientHeight
  const natural=phone?390:Math.max(w,1200)
  const scale=w/natural
  if(!w||!h)return
  const height=Math.min(h,phone?844*scale:h)
  Object.assign(preview.style,{width:w+'px',height:height+'px',top:(h-height)/2+'px',left:(area.clientWidth-w)/2+'px'})
  Object.assign(frame.style,{width:natural+'px',height:Math.ceil(height/scale)+'px',transform:'scale('+scale+')'})
}
new ResizeObserver(sizePreview).observe(area)
let lastPreview=''
frame.addEventListener('load',()=>{
  frameReady=true
  lastPreview=''
  refreshPreview()
})
frame.contentWindow?.postMessage({type:'pliego:hello'},location.origin)
function refreshPreview(){
  preview.hidden=!selected
  $('#blank').hidden=!!selected||!model
  $('#bottom').textContent=selected?(phone?(selected.mobile?'Versión móvil':'PDF principal · Ajuste automático'):'PDF principal'):''
  if(!frameReady)return
  sizePreview()
  const data=selected?{layout,brand:model.brand,main:address(selected,'main'),mobile:selected.mobile?address(selected,'mobile'):null}:null
  const key=JSON.stringify(data)
  if(key!==lastPreview){
    frame.contentWindow.postMessage({type:'pliego:preview',document:data},location.origin)
    lastPreview=key
  }
}
function device(mobile){
  phone=mobile
  $('#desktop').setAttribute('aria-pressed',!phone)
  $('#mobile').setAttribute('aria-pressed',phone)
  refreshPreview()
}
$('#mobile').onclick=()=>device(true)
$('#desktop').onclick=()=>device(false)
const covers=new IntersectionObserver(events=>{
  for(const e of events)if(e.isIntersecting&&e.target.isConnected){
    covers.unobserve(e.target)
    thumbnail(e.target.dataset.url,e.target).catch(()=>{})
  }
},{root:$('#documents')})
function showList(){
  const list=$('#documents')
  covers.disconnect();list.replaceChildren()
  $('#count').textContent=model.items.length
  for(const item of model.items){
    const row=document.createElement('button')
    row.className='doc'
    row.setAttribute('aria-current',selected?.id===item.id)
    row.title=item.title
    row.innerHTML='<span class="mini">'+icon('file')+'</span><span class="details"><strong></strong><small></small></span>'
    row.querySelector('strong').textContent=item.title
    row.querySelector('small').textContent=(item.share?'Compartido':'Borrador')+' · '+item.main.pages+' pág.'
    const cover=row.querySelector('.mini')
    cover.dataset.url=address(item,'main')
    row.onclick=async()=>{
      if(selected?.id!==item.id&&!$('#save').hidden&&!(await modal('Cambios sin guardar','¿Descartar los ajustes de esta presentación?','Descartar')))return
      drawer(null);select(item.id)
    }
    list.append(row)
    covers.observe(cover)
  }
}
function select(id){
  selected=model.items.find(i=>i.id===id)||model.items[0]
  $('#delete').hidden=$('#details').hidden=!selected
  $('#show-options').disabled=!selected
  $('#save').hidden=true
  if(selected){
    $('#title').value=selected.title
    layout=selected.layout
    fileLabel(selected.main,'#file')
    $('#mobile-file').hidden=!selected.mobile;$('#add-mobile').hidden=!!selected.mobile
    if(selected.mobile)fileLabel(selected.mobile,'#phone')
    $('#mobile-note').textContent=selected.mobile?'Se mostrará automáticamente en pantallas de hasta 700 px.':'Sin esta versión, el móvil ajusta el PDF principal al ancho disponible.'
    $('#state').textContent=selected.share?'Enlace activo':'Borrador privado'
    $('#state').classList.toggle('on',!!selected.share)
    $('#share span').textContent=demo?'Ver como cliente':selected.share?'Copiar enlace':'Crear enlace'
    $('#retire').hidden=$('#see').hidden=!selected.share
    updateLayout()
  }
  showList();refreshPreview()
}
function updateLayout(){
  all('[data-layout]').forEach(b=>b.setAttribute('aria-pressed',layout===b.dataset.layout))
  $('#layout-note').textContent=layouts[layout]
  $('#save').hidden=layout===selected.layout&&$('#title').value.trim()===selected.title
}
all('[data-layout]').forEach(b=>b.onclick=()=>{layout=b.dataset.layout;updateLayout();refreshPreview()})
$('#title').oninput=updateLayout
async function action(callback,message='Guardando…'){
  if(working)return false
  working=true;document.body.classList.add('busy')
  $('#work').inert=true;$('.top').inert=true
  $('#busy').textContent=message;$('#busy').hidden=false
  try{await callback();return true}
  catch(e){toast(e.message||'No se pudo guardar. Vuelve a intentarlo.',5500);return false}
  finally{working=false;document.body.classList.remove('busy');$('#work').inert=false;$('.top').inert=false;$('#busy').hidden=true}
}
async function mutate(path,method,payload,id=selected?.id){
  model=await call(path,method,payload)
  select(id)
}
async function save(){
  if(!selected||$('#save').hidden)return true
  const title=$('#title').value.trim()
  if(!title){toast('Escribe un nombre interno.');return false}
  return action(()=>mutate('items/'+selected.id,'PATCH',{title,layout}))
}
$('#save').onclick=async()=>{if(await save())toast('Cambios guardados.')}
function pick(part){uploadType=part;$('#pdf').click()}
all('[data-add]').forEach(b=>b.onclick=()=>pick('add'))
$('#replace').onclick=()=>pick('main')
$('#replace-mobile').onclick=$('#add-mobile').onclick=()=>pick('mobile')
$('#pdf').onchange=async e=>{
  const file=e.target.files[0],part=uploadType
  e.target.value=''
  if(!file)return
  if(part!=='add'&&selected[part]&&!await modal('Reemplazar PDF','El nuevo archivo sustituirá al anterior. Si el enlace ya está activo, mostrará la nueva versión.','Reemplazar'))return
  if(!await save())return
  const done=await action(async()=>{
    const pages=await inspect(file)
    const type=part==='add'
    await mutate(type?'items':'items/'+selected.id+'/'+part,type?'POST':'PUT',{file,pages},type?null:selected.id)
    device(part==='mobile')
  },'Procesando PDF…')
  if(done){drawer(null);toast(part==='add'?'Borrador creado.':'PDF actualizado.')}
}
$('#remove-mobile').onclick=async()=>{
  if(!await modal('Retirar versión móvil','En el móvil se volverá a mostrar el PDF principal.','Retirar',true)||!await save())return
  if(await action(()=>mutate('items/'+selected.id+'/mobile','DELETE')))toast('Versión móvil retirada.')
}
$('#delete').onclick=async()=>{
  if(!await modal('Eliminar presentación','Se borrará «'+selected.title+'» junto con sus archivos y su enlace. No podrás recuperar esta presentación.','Eliminar',true))return
  if(await action(()=>mutate('items/'+selected.id,'DELETE'))){drawer(null);toast('Presentación eliminada.')}
}
const link=()=>location.origin+'/p/'+selected.share
async function copy(){
  const url=link()
  try{await navigator.clipboard.writeText(url);toast('Enlace copiado.')}
  catch{await modal('Enlace de lectura','Selecciona el enlace y cópialo para compartirlo.','Listo',false,url)}
}
$('#share').onclick=async()=>{
  if(!await save())return
  if(demo){
    drawer(null)
    const viewer=window.open('./cliente.html#previa','_blank')
    if(viewer){
      const respond=e=>{
        if(e.origin!==location.origin||e.source!==viewer||e.data?.type!=='pliego:cliente')return
        window.removeEventListener('message',respond)
        viewer.postMessage({type:'pliego:preview',document:{brand:model.brand,layout,main:address(selected,'main'),mobile:selected.mobile?address(selected,'mobile'):null}},location.origin)
      }
      window.addEventListener('message',respond)
      setTimeout(()=>window.removeEventListener('message',respond),30000)
      return
    }
    document.body.classList.add('big')
    $('#big').title='Volver al panel'
    $('#big').setAttribute('aria-label','Volver al panel')
    toast('Vista previa local. La publicación se activa al conectar GitHub y Cloudflare.',5000)
    return
  }
  if(selected.share){await copy();return}
  if(!await modal('Crear enlace de lectura','Cualquier persona con el enlace podrá ver y guardar el PDF. Podrás desactivar el enlace desde aquí.','Crear enlace'))return
  if(await action(()=>mutate('items/'+selected.id+'/link','PUT',{publish:true}))){
    if(await modal('Tu presentación está lista','Este enlace abre únicamente la presentación con tu marca.','Copiar enlace',false,link()))await copy()
  }
}
$('#see').onclick=()=>{if(!demo&&selected.share)window.open(link(),'_blank','noopener,noreferrer')}
$('#retire').onclick=async()=>{
  if(!await modal('Desactivar enlace','El enlace actual dejará de funcionar. Podrás crear otro diferente cuando lo necesites.','Desactivar',true)||!await save())return
  if(await action(()=>mutate('items/'+selected.id+'/link','PUT',{publish:false})))toast('Enlace desactivado.')
}
function brandPreview(){
  const field=$('#hide-name')
  field.disabled=!brand.logo
  if(field.disabled)field.checked=false
  brand.name=$('#brand-name').value.trim()
  brand.hideName=field.checked
  drawBrand($('#brand-test'),brand)
  $('#save-brand').disabled=!brand.name
  $('#clear-logo').disabled=!brand.logo
}
function editBrand(value){
  brand={...value}
  $('#brand-name').value=brand.name;$('#hide-name').checked=!!brand.hideName
  $('#brand-error').textContent=''
  brandPreview()
}
$('#identity').onclick=()=>{if(model){editBrand(model.brand);$('#brand-dialog').showModal()}}
$('#brand-name').oninput=$('#hide-name').onchange=brandPreview
$('#reset-brand').onclick=()=>editBrand({name:'Pliego',logo:'default'})
$('#clear-logo').onclick=()=>{brand.logo='';brandPreview()}
$('#change-logo').onclick=()=>$('#logo').click()
$('#logo').onchange=async e=>{
  const file=e.target.files[0]
  e.target.value=''
  if(!file)return
  $('#brand-error').textContent=''
  const url=URL.createObjectURL(file)
  try{
    if(file.size>5*1024*1024||!/\.(png|jpe?g|svg|webp)$/i.test(file.name))throw Error()
    $('#save-brand').disabled=true
    const pic=new Image()
    pic.src=url;await pic.decode()
    if(!pic.naturalWidth||!pic.naturalHeight)throw Error()
    const factor=Math.min(900/pic.naturalWidth,270/pic.naturalHeight)
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(pic.naturalWidth*factor));canvas.height=Math.max(1,Math.round(pic.naturalHeight*factor))
    const ctx=canvas.getContext('2d')
    ctx.imageSmoothingQuality='high';ctx.drawImage(pic,0,0,canvas.width,canvas.height)
    const encoded=canvas.toDataURL('image/png')
    if(encoded.length>800000)throw Error()
    brand.logo=encoded
  }catch{$('#brand-error').textContent='Prueba un logotipo PNG, SVG, WebP o JPG de menor tamaño.'}
  finally{URL.revokeObjectURL(url);brandPreview()}
}
$('#save-brand').onclick=async()=>{
  if(!brand.name)return
  $('#brand-dialog').close()
  if(!await save())return
  if(await action(()=>mutate('brand','PUT',brand)))toast('Marca actualizada.')
}
$('#guide').onclick=()=>$('#instructions').showModal()
$('#out').onclick=async()=>{if(await action(()=>call('logout','POST')))location.replace('/admin')}
window.addEventListener('pageshow',e=>{if(e.persisted&&!demo)location.reload()})
async function init(){
  if(demo){
    $('#out').hidden=true
    $('#who').className='user demo'
    $('#demo-instructions').hidden=false
    $('#demo-instructions').innerHTML='<p><b>Prueba local.</b> Los cambios solo duran hasta que recargues la página. Para compartir enlaces instala la edición conectada.</p><a href="../Pliego-GitHub.zip" download>Descargar edición para GitHub</a> <a href="./Empezar.html" target="_blank" rel="noopener">Guía de instalación</a>'
  }
  try{
    model=await call('catalog')
    $('#who').textContent=demo?'Prueba local':'@'+model.login
    $('#loading').hidden=true
    select()
  }catch(e){$('#loading').textContent=e.message}
}
init()
