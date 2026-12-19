import {trText} from './locales/index.js'
import {div,make,btn,track} from './ui.js'
import {snapshot,mirror,fill} from './snapshot.js'
import {painter} from './apply.js'

export function compare(ctx,pair){
  const {doc,ui}=ctx
  ctx.cursor.reset()
  ctx.paint.restore()
  let page
  try{page=snapshot(doc)}finally{ctx.paint.render(ctx.draft.rows)}
  const width=doc.defaultView.innerWidth
  const dialog=make('dialog',{className:'compare',ariaLabel:trText('dressing')})
  const stage=div('compare-stage')
  const frames=pair.map(v=>mirror(v.name))
  const panes=frames.map(f=>div('compare-pane',f))
  const names=div('compare-names',...pair.map(v=>make('strong',{},v.name)))
  const divider=div('divider')
  let split=.5,swipe=false,factor=1,s=1,x=0,y=0
  function scroll(){
    const bottom=Math.max(...frames.map(f=>f.contentDocument.documentElement.scrollHeight))
    y=Math.min(Math.max(0,bottom-panes[0].clientHeight/s),Math.max(0,y))
    x=Math.min(Math.max(0,width-panes[0].clientWidth/s),Math.max(0,x))
    for(const f of frames){
      f.style.left=-x*s+'px'
      if(width*s<panes[0].clientWidth)f.style.left=(panes[0].clientWidth-width*s)/2+'px'
      f.contentWindow.scrollTo({left:0,top:y,behavior:'instant'})
    }
  }
  function layout(){
    if(!dialog.open)return
    stage.classList.toggle('swipe',swipe)
    divider.hidden=!swipe
    toggle.textContent=toggle.ariaLabel=toggle.title=swipe?trText('compareSideBySide'):trText('compareSwipe')
    if(!panes[0]?.clientWidth||!width)return
    s=Math.min(1,panes[0].clientWidth/width)*factor
    if(!s)return
    readout.textContent=Math.round(s*100)+'%'
    for(const f of frames)Object.assign(f.style,{width:width+'px',
      height:Math.ceil(panes[0].clientHeight/s)+'px',transform:'scale('+s+')'})
    scroll()
  }
  function zoom(k){
    factor=Math.max(.25,Math.min(5,factor*k))
    layout()
  }
  const painters=[]
  function close(){
    painters.forEach(p=>p.restore())
    ctx.comparing=false
    observer.disconnect()
    dialog.close()
    dialog.remove()
    ctx.selection.paint()
  }
  const readout=make('output')
  const toggle=btn(trText('compareSwipe'),()=>{swipe=!swipe;layout()})
  const control=(name,key,k)=>btn(name,()=>zoom(k),key,false)
  const tools=div('compare-tools',make('strong',{},trText('compareReadOnlyComparison')),toggle,div('spacer'),
    control(trText('compareZoomComparisonOut'),'minus',1/1.25),readout,control(trText('compareZoomComparisonIn'),'add',1.25),btn(trText('compareExitComparison'),close))
  stage.append(...panes,divider)
  stage.addEventListener('wheel',e=>{
    e.preventDefault()
    if(e.metaKey||e.ctrlKey)return zoom(Math.exp(-e.deltaY*.002))
    if(e.shiftKey)x+=e.deltaY/s
    else{x+=e.deltaX/s;y+=e.deltaY/s}
    scroll()
  },{passive:false})
  stage.onpointerdown=e=>{
    const left=x,top=y
    track(e,ev=>{
      x=left-(ev.clientX-e.clientX)/s
      y=top-(ev.clientY-e.clientY)/s
      scroll()
    })
  }
  divider.onpointerdown=e=>{
    e.stopPropagation()
    const start=split
    track(e,ev=>{
      split=Math.max(.01,Math.min(.99,start+(ev.clientX-e.clientX)/stage.clientWidth))
      stage.style.setProperty('--split',split*100+'%')
    })
  }
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.append(tools,names,stage)
  ui.app.append(dialog)
  ctx.comparing=true
  dialog.showModal()
  const observer=new ResizeObserver(layout)
  observer.observe(stage)
  for(const [i,f] of frames.entries()){
    const dest=fill(f,page)
    const engine=painter(dest,ctx.config)
    painters.push(engine)
    engine.render(pair[i].rows)
  }
  layout()
}
