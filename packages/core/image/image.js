import {btn,make,div,options} from '../ui.js'
import {elementRow} from '../apply.js'
import {trText as t} from '../locales/index.js'
import {save,load} from '../assets/assets.js'
import {selector} from '../recognize/layers.js'
import {target} from './paint.js'

export function images(ctx){
  const {doc,ui}=ctx
  const controller=new AbortController()
  const events={capture:true,signal:controller.signal}
  const win=doc.defaultView
  let adjust,disposed=false
  const row=(node,key)=>ctx.draft.rows.find(r=>r.property===key&&r.selector===ctxKey(node))
  const ctxKey=node=>selector(node.el)
  const cropFor=node=>({x:50,y:50,zoom:1,fit:'cover',...JSON.parse(row(node,'crop')?.to||'{}')})
  const cropRow=(node,crop)=>elementRow(node,'crop',t('crop'),'',crop?JSON.stringify(crop):null)
  async function swap(nodes,file,compress=true,hideText=true){
    try{
      const data=await save(file,compress)
      if(disposed)return
      const edits=[]
      for(const node of nodes){
        const art=row(node,'image')?.kind==='box'?{el:node.el,kind:'box',src:''}:target(node.el)||{el:node.el,kind:'box',src:''}
        const source=art.el.getAttribute('src')||art.src
        const from=/^(data|blob):/.test(source)?art.kind:source
        edits.push({...elementRow(node,'image',t('swap'),from,data.id),kind:art.kind,hideText:art.kind==='box'&&hideText,tag:art.el.localName,imageId:art.el.id})
      }
      ctx.commit(edits)
      const size=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB'
      ui.tell(data.web<data.original?t('compressed').replace('{a}',size(data.original)).replace('{b}',size(data.web)):t('savedImage'))
    }catch(error){ui.tell(error.message===t('storageFull')?t('storageFull'):t('badImage'))}
  }
  function panel(node){
    const current=row(node,'image')
    const art=target(node.el)||{el:node.el,kind:'box',src:''}
    if(art.kind==='box'&&node.el.matches('input,textarea,iframe,select,video,canvas'))return
    const hide=make('input',{type:'checkbox',checked:current?.hideText??true})
    hide.onchange=()=>{if(current)ctx.commit([{...current,hideText:hide.checked}])}
    const items=[node]
    if(art.src&&!current){
      for(const n of ctx.nodes.values()){
        if(!n.asset&&n.type!=='image'||n===node||n.el===art.el||n.el.matches('picture'))continue
        const other=target(n.el)
        if(other?.src===art.src&&other.kind===art.kind)items.push(n)
      }
    }
    const thumb=make('img',{alt:t('thumbnail')})
    if(current)load(current.to).then(data=>{
      if(!data||!thumb.isConnected)return
      const path=URL.createObjectURL(data.web)
      thumb.onload=thumb.onerror=()=>URL.revokeObjectURL(path)
      thumb.src=path
    }).catch(()=>ui.tell(t('missingImage')))
    else if(art.src)thumb.src=art.src
    else if(art.kind==='svg')thumb.src='data:image/svg+xml,'+encodeURIComponent(new XMLSerializer().serializeToString(art.el))
    const file=make('input',{type:'file',accept:'image/*,.heic,.heif',hidden:true,ariaLabel:t('file')})
    const input=make('input',{type:'url',placeholder:t('url'),ariaLabel:t('url')})
    const compress=make('input',{type:'checkbox',checked:true})
    let all=false
    const replace=f=>swap(all?items:[node],f,compress.checked,hide.checked)
    file.onchange=()=>{if(file.files.length)replace(file.files[0])}
    const fetchImage=async()=>{
      try{
        const url=new URL(input.value)
        if(!['https:','http:'].includes(url.protocol))throw Error()
        const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'})
        if(!res.ok)throw Error()
        await replace(await res.blob())
      }catch{ui.tell(t('urlError'))}
    }
    const reset=()=>ctx.commit([elementRow(node,'image',t('swap'),'',null),cropRow(node,null)])
    const crop=cropFor(node)
    const fit=options(t('fit'),[{value:'cover',name:t('cover')},{value:'contain',name:t('contain')}],crop.fit,
      fit=>ctx.commit([cropRow(node,{...crop,fit,zoom:1})]))
    const panel=div('image-tools',thumb,div('actions',btn(t('swap'),()=>file.click()),btn(t('restoreImage'),reset)),file,
      div('actions',input,btn(t('use'),fetchImage)),make('label',{},compress,t('compress')))
    panel.ondragover=e=>e.preventDefault()
    panel.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files[0])replace(e.dataTransfer.files[0])}
    if(art.kind==='box'&&!current){
      const style=node.el.ownerDocument.defaultView.getComputedStyle(node.el)
      const avatar=parseFloat(style.borderTopLeftRadius)>=node.el.offsetWidth*.3
      const filled=style.backgroundColor!=='rgba(0, 0, 0, 0)'
      if(node.el.matches('h1,h2,h3,h4,h5,h6,p')||node.type!=='box'&&!avatar&&!filled)return
      panel.className='add-image'
      panel.replaceChildren(btn(t('addImage'),()=>file.click()),file)
    }
    if(current?.kind==='box'&&node.el.textContent.trim())panel.append(make('label',{},hide,t('hideText')))
    if(!current&&art.kind==='box')return panel
    if(items.length>1)panel.append(options(t('imageScope'),[{value:'one',name:t('uses').replace('{n}',items.length)+' · '+t('only')},
      {value:'all',name:t('together').replace('{n}',items.length)}],'one',v=>all=v==='all'))
    if(art.kind==='borderImageSource')panel.append(make('small',{},t('slice')))
    else panel.append(div('actions',fit,btn(t('crop'),()=>begin(node))))
    return panel
  }
  let stopCrop
  function begin(node){
    if(!node||node.virtual||!ctx.layers.allowed(node))return false
    const art=target(node.el)
    if(!art||art.kind==='borderImageSource')return false
    stopCrop?.(false)
    ctx.pick(node)
    const crop=cropFor(node)
    const r=art.el.getBoundingClientRect()
    const {b,s}=ui.nav.dimensions()
    if(!(r.width*s>0&&r.height*s>0))return false
    const box=make('div',{className:'crop',tabIndex:0},make('span',{},t('cropHelp')))
    Object.assign(box.style,{left:b.x+r.x*s+'px',top:b.y+r.y*s+'px',width:r.width*s+'px',height:r.height*s+'px'})
    const clamp=v=>Math.min(100,Math.max(0,v))
    const clampZoom=v=>Math.max(1,Math.min(5,Number(v.toFixed(2))))
    const readout=make('output',{className:'crop-zoom'},Math.round(crop.zoom*100)+'%')
    const preview=()=>{
      readout.textContent=Math.round(crop.zoom*100)+'%'
      ctx.tryEdits([cropRow(node,crop)])
    }
    const setZoom=z=>{crop.zoom=clampZoom(z);preview()}
    const resetCrop=()=>{crop.x=50;crop.y=50;crop.zoom=1;preview()}
    const doneBtn=btn(t('cropDone'),()=>finish(true))
    doneBtn.className='primary'
    const bar=div('crop-bar',
      btn(t('cropZoomOut'),()=>setZoom(crop.zoom-.2),'minus',false),
      readout,
      btn(t('cropZoomIn'),()=>setZoom(crop.zoom+.2),'add',false),
      btn(t('cropReset'),resetCrop),
      btn(t('dialogCancel'),()=>finish(false)),
      doneBtn
    )
    bar.onpointerdown=e=>e.stopPropagation()
    ui.app.append(box,bar)
    const barRect=bar.getBoundingClientRect()
    const left=Math.max(12,Math.min(window.innerWidth-barRect.width-12,b.x+r.x*s+(r.width*s-barRect.width)/2))
    const below=b.y+(r.y+r.height)*s+8
    const top=below+barRect.height<=window.innerHeight-8?below:Math.max(8,b.y+r.y*s-barRect.height-8)
    Object.assign(bar.style,{left:left+'px',top:top+'px'})
    adjust=box
    box.focus()
    const finish=save=>{
      if(adjust!==box)return
      adjust=null
      stopCrop=null
      window.removeEventListener('keydown',onKey,true)
      window.removeEventListener('pointerdown',onOutside,true)
      win.removeEventListener('pointerdown',onOutside,true)
      box.remove()
      bar.remove()
      if(save)ctx.commit([cropRow(node,crop)])
      else ctx.refresh()
    }
    const onKey=e=>{
      if(!['Enter','Escape'].includes(e.key))return
      e.preventDefault()
      e.stopImmediatePropagation()
      finish(e.key==='Enter')
    }
    const onOutside=e=>{
      const path=e.composedPath()
      if(!path.includes(box)&&!path.includes(bar))finish(false)
    }
    stopCrop=finish
    window.addEventListener('keydown',onKey,true)
    window.addEventListener('pointerdown',onOutside,true)
    win.addEventListener('pointerdown',onOutside,true)
    box.onwheel=e=>{
      e.preventDefault()
      crop.zoom=clampZoom(crop.zoom-e.deltaY*.002)
      preview()
    }
    box.onpointerdown=e=>{
      box.setPointerCapture(e.pointerId)
      const {x,y}=crop
      box.onpointermove=ev=>{
        crop.x=clamp(x-(ev.clientX-e.clientX)*100/(r.width*s))
        crop.y=clamp(y-(ev.clientY-e.clientY)*100/(r.height*s))
        preview()
      }
      box.onlostpointercapture=()=>box.onpointermove=null
    }
    return true
  }
  function dropTarget(e){
    for(let el=e.target;el;el=el.parentElement){
      const node=ctx.nodes.get(el)
      if(node&&ctx.layers.allowed(node)&&target(el))return node
    }
  }
  win.addEventListener('dragover',e=>{if(!ctx.preview&&dropTarget(e))e.preventDefault()},events)
  win.addEventListener('drop',e=>{
    if(ctx.preview||ctx.folded)return
    const node=dropTarget(e)
    if(!node)return
    e.preventDefault()
    ctx.pick(node)
    if(e.dataTransfer.files[0])swap([node],e.dataTransfer.files[0])
  },events)
  for(const w of [window,win])w.addEventListener('paste',e=>{
    const node=ctx.units[0]
    const file=e.clipboardData.files[0]
    if(ctx.preview||ctx.folded||!file||!node||node.virtual||!target(node.el)||e.composedPath()[0]?.matches?.('textarea,input'))return
    e.preventDefault()
    swap([node],file)
  },events)
  return {panel,begin,dispose(){disposed=true;controller.abort();stopCrop?.(false);adjust?.remove()}}
}
