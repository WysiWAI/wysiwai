import {trText} from './locales/index.js'
import {div,make,btn,track} from './ui.js'
import {paths} from './icons.js'
import {snapshot,mirror,fill} from './snapshot.js'

const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
const px=v=>v+'px'
const editable=e=>e.composedPath()[0]?.matches?.('input,select,textarea,[contenteditable=true]')

export function navigation({canvas,frame,stage,zoom,fit,root}){
  const map=div('map-image')
  const view=div('map-view')
  const thumb=mirror(trText('navigationPageOverview'))
  map.append(thumb,view)
  const percent=make('input',{type:'number',min:10,max:500,step:'any',ariaLabel:trText('navigationZoomPercent')})
  const step=k=>change(scale()*k)
  function command(label,caption,fn){
    const b=btn(label,fn,paths[caption]?caption:null,false)
    if(!paths[caption])b.textContent=caption
    return b
  }
  const shrink=command(trText('navigationCollapseOverview'),'down',()=>fold(true))
  const tools=div('map-tools',
    command(trText('navigationZoomOut'),'minus',()=>step(1/1.2)),div('percent',percent,'%'),
    command(trText('navigationZoomIn'),'add',()=>step(1.2)),command(trText('navigationFitCanvas'),trText('navigationFit'),()=>change('fit')),
    command(trText('navigationActualSize'),'100%',()=>change(1)),shrink)
  const open=command(trText('navigationExpandOverview'),trText('navigationOverview'),()=>fold(false))
  const box=div('minimap',map,tools,open)
  canvas.append(box)
  open.hidden=true
  let ctx,signal,refresh,raf,ratio=1
  const scale=()=>frame.getBoundingClientRect().width/frame.contentWindow.innerWidth
  const enabled=()=>ctx&&!ctx.folded&&!ctx.preview&&!ctx.comparing&&!root.querySelector('dialog[open]')
  const dimensions=()=>{
    const win=frame.contentWindow
    const s=scale()
    const a=stage.getBoundingClientRect()
    const b=frame.getBoundingClientRect()
    const w=Math.max(win.innerWidth,ctx.doc.documentElement.scrollWidth)
    const h=Math.max(win.innerHeight,ctx.doc.documentElement.scrollHeight)
    return {win,s,w,h,a,b,left:win.scrollX+Math.max(0,(a.x-b.x)/s),top:win.scrollY+Math.max(0,(a.y-b.y)/s),
      width:Math.min(a.right,b.right)/s-Math.max(a.left,b.left)/s,
      height:Math.min(a.bottom,b.bottom)/s-Math.max(a.top,b.top)/s}
  }
  function fold(on){
    map.hidden=tools.hidden=on
    open.hidden=!on
    if(!on)redraw()
  }
  function sync(){
    if(!ctx||ctx.folded||!frame.contentWindow||!frame.offsetWidth)return
    const {s,w,h,left,top,width,height}=dimensions()
    ratio=Math.min(205/w,123/h)
    const label=Math.round(s*100)
    if(root.activeElement!==percent)percent.value=label
    const text=trText('navigationOverviewAlt')+label+'%'
    if(zoom.lastChild.textContent!==label+'%')zoom.lastChild.textContent=label+'%'
    if(open.textContent!==text)open.textContent=text
    const fits=(w-width)*s<1&&(h-height)*s<1
    box.classList.toggle('compact',fits)
    map.hidden=tools.hidden||fits
    if(map.hidden)return
    map.style.width=px(w*ratio)
    map.style.height=px(h*ratio)
    Object.assign(thumb.style,{width:px(w),height:px(h),transform:'scale('+ratio+')'})
    Object.assign(view.style,{left:px(left*ratio),top:px(top*ratio),width:px(width*ratio),height:px(height*ratio)})
  }
  function redraw(){
    if(!ctx||ctx.folded||tools.hidden||!thumb.contentDocument)return
    sync()
    if(map.hidden)return
    fill(thumb,snapshot(ctx.doc))
  }
  function dirty(){
    clearTimeout(refresh)
    refresh=setTimeout(redraw,180)
  }
  function scroll(){
    if(!raf)raf=requestAnimationFrame(()=>{
      raf=0
      sync()
      ctx?.selection.paint()
      ctx?.rulers?.draw()
    })
  }

  function pan(x,y){
    const {win,s}=dimensions()
    const left=clamp(x*s,0,stage.scrollWidth-stage.clientWidth)
    const top=clamp(y*s,0,stage.scrollHeight-stage.clientHeight)
    stage.scrollTo({left,top,behavior:'instant'})
    win.scrollTo({left:x-left/s,top:y-top/s,behavior:'instant'})
    scroll()
  }
  function change(value,point){
    if(!ctx)return
    const {win,b,s}=dimensions()
    const original=point&&[win.scrollX+(point.x-b.left)/s,win.scrollY+(point.y-b.top)/s]
    const amount=value==='fit'?'fit':String(clamp(value,.1,5))
    zoom.value=amount==='1'?'100%':amount==='fit'?'fit':'manual'
    zoom.dataset.scale=amount
    fit()
    const next=dimensions()
    if(point){
      const x=point.x-next.b.left-stage.scrollLeft
      const y=point.y-next.b.top-stage.scrollTop
      pan(original[0]-x/next.s,original[1]-y/next.s)
    }
    sync()
    scroll()
  }
  percent.onchange=()=>{
    if(percent.value&&Number.isFinite(+percent.value))change(+percent.value/100)
    percent.value=Math.round(scale()*100)
  }
  percent.onkeydown=e=>{if(e.key==='Enter')percent.blur()}
  map.onpointerdown=e=>{
    if(e.button!==0||!ctx)return
    const {left,top,width,height}=dimensions()
    const rect=map.getBoundingClientRect()
    const center=ev=>pan((ev.clientX-rect.x)/ratio-width/2,(ev.clientY-rect.y)/ratio-height/2)
    const dragging=e.target===view
    if(!dragging)center(e)
    let moved=false
    track(e,ev=>{
      moved=true
      if(dragging)pan(left+(ev.clientX-e.clientX)/ratio,top+(ev.clientY-e.clientY)/ratio)
      else center(ev)
    },()=>{if(dragging&&!moved)center(e)})
  }
  function key(e){
    if(!enabled()||editable(e)||e.isComposing)return
    const cmd=e.ctrlKey||e.metaKey
    if(cmd&&['Equal','NumpadAdd','Minus','NumpadSubtract','Digit0','Numpad0'].includes(e.code)){
      if(e.code.endsWith('0'))change(1)
      else step(['Equal','NumpadAdd'].includes(e.code)?1.2:1/1.2)
    }else if(e.shiftKey&&e.code==='Digit1')change('fit')
    else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  function wheel(e){
    if(!enabled()||!(e.ctrlKey||e.metaKey))return
    e.preventDefault()
    e.stopImmediatePropagation()
    const {s,b}=dimensions()
    const point=e.view===window?{x:e.clientX,y:e.clientY}:{x:b.left+e.clientX*s,y:b.top+e.clientY*s}
    change(s*Math.exp(-clamp(e.deltaY,-320,320)*.002),point)
  }
  function attach(session){
    signal?.abort()
    ctx=session
    signal=new AbortController()
    const opts={capture:true,signal:signal.signal}
    for(const w of [window,ctx.doc.defaultView])w.addEventListener('keydown',key,opts)
    for(const w of [canvas,ctx.doc.defaultView])w.addEventListener('wheel',wheel,{...opts,passive:false})
    ctx.doc.defaultView.addEventListener('scroll',scroll,opts)
    stage.addEventListener('scroll',scroll,opts)
    sync()
    clearTimeout(refresh)
    redraw()
  }
  return {attach,sync,dirty,pan,dimensions,change,dispose(){
    signal?.abort()
    clearTimeout(refresh)
    cancelAnimationFrame(raf)
    ctx=null
  }}
}
