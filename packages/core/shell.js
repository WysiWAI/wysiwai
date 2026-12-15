import {make,div,btn,options,icon,track} from './ui.js'

import {navigation} from './navigation.js'

export function shell(config,act){
  const host=make('wysiwai-editor')
  host.setAttribute('data-wysiwai','')
  const root=host.attachShadow({mode:'open'})
  const link=make('link',{rel:'stylesheet',href:new URL('style.css',import.meta.url).href})
  const ready=new Promise((resolve,reject)=>{
    link.onload=resolve
    link.onerror=()=>reject(Error('面板样式加载失败'))
  })
  const app=div('app')
  app.hidden=true
  const toolbar=make('header')
  const canvas=make('main')
  const frame=make('iframe',{title:'样稿画布',name:'wysiwai-canvas'})
  const overlay=div('overlay')
  const board=div('board',frame)
  const scaleInfo=make('output')
  const stage=div('stage',board)
  canvas.append(stage,overlay,scaleInfo)
  const left=make('aside',{className:'left'})
  const right=make('aside',{className:'right'})
  const body=div('workspace',left,canvas,right)
  const toast=make('output',{className:'toast',role:'status',hidden:true})
  let timer
  function tell(message){
    toast.textContent=message
    toast.hidden=false
    clearTimeout(timer)
    timer=setTimeout(()=>toast.hidden=true,3000)
  }
  const reopen=btn('样板间',()=>fold(false),'mark')
  reopen.className='reopen'
  reopen.hidden=true
  function fold(on){
    app.classList.toggle('fold',on)
    reopen.hidden=!on
    act.fold(on)
  }
  const command=(label,action,key,show=false)=>btn(label,()=>act[action](),key,show)
  const undo=command('撤销','undo','undo')
  const redo=command('重做','redo','redo')
  const clear=command('还原全部','clear',null,true)
  clear.title='还原当前页面所有视口的全部改动，可撤销'
  const preview=command('预览模式','preview','preview',true)
  preview.setAttribute('aria-pressed','false')
  const save=command('导出改动单','export','export',true)
  save.className='primary'
  const zoom=options('缩放',[{name:'适应',value:'fit'},{value:'100%'},{value:'manual',name:'自定'}],'fit',fit)
  const widths=[['wide','宽屏'],['768','平板 768'],['390','手机 390']]
  for(const n of config.viewports||[])if(n>0&&![390,768].includes(+n))widths.push([String(n),n+' px'])
  const sizes=div('segment')
  for(const [id,label] of widths){
    const b=btn(label,()=>act.viewport(id))
    b.dataset.vp=id
    sizes.append(b)
  }
  const pages=config.pages.map(p=>({name:p.name,value:new URL(p.href||p.url,location.href).href}))
  const page=options('切换页面',pages,location.origin+location.pathname,act.page)
  if(!page.value && pages.length)page.value=pages.find(p=>new URL(p.value).pathname===location.pathname)?.value||''
  if(!pages.length){
    page.append(make('option',{},document.title||'本页'))
    page.disabled=true
  }
  const state=options('页面状态',[{value:'default',name:'默认'},...config.states.filter(s=>s.id!=='default').map(s=>({...s,value:s.id}))],'default',act.state)
  state.hidden=!config.states.length
  const mode=options('选取方式',[{name:'选最小对象',value:'leaf'},{name:'优先选组',value:'group'}],config.selectionMode,act.mode)
  const change=btn('改动',act.changes)
  const rule=btn('标尺')
  const refresh=btn('重新分析',act.refresh,'reset',false)
  function side(side,area,caption){
    const b=btn('切换'+caption+'栏',()=>{
      area.hidden=!area.hidden
      b.setAttribute('aria-pressed',String(!area.hidden))
    },side,false)
    area.hidden=innerWidth<(side==='left'?940:670)
    b.setAttribute('aria-pressed',String(!area.hidden))
    const grip=div('grip')
    grip.title='拖动调整'+caption+'栏宽度'
    grip.onpointerdown=e=>{
      const start=area.offsetWidth
      const sign=side==='left'?1:-1
      const min=side==='left'?204:288
      track(e,ev=>{
        const width=Math.min(Math.max(min,innerWidth*.36),Math.max(min,start+sign*(ev.clientX-e.clientX)))
        area.style.width=width+'px'
      })
    }
    area.append(grip)
    return b
  }
  toolbar.append(div('brand',icon('mark'),'WysiWAI'),page,state,make('i'),
    side('left',left,'图层'),side('right',right,'属性'),make('i'),undo,redo,
    div('spacer'),sizes,zoom,rule,mode,preview,refresh,div('spacer'),change,clear,save,
    btn('收起样板间',()=>fold(true),'down',false))
  const leftContent=div('pane')
  const rightContent=div('pane')
  left.append(leftContent)
  right.append(rightContent)
  app.append(toolbar,body,reopen,toast)
  const tip=make('div',{className:'tooltip',role:'tooltip',hidden:true})
  app.append(tip)
  function prompt(e){
    const b=e.target.closest('button[title]')
    tip.hidden=!b||!!b.innerText.trim()
    if(tip.hidden)return
    const r=b.getBoundingClientRect()
    tip.textContent=b.title
    tip.style.left=Math.min(innerWidth-tip.offsetWidth-6,Math.max(4,r.left))+'px'
    tip.style.top=(r.bottom+38>innerHeight?r.top-32:r.bottom+5)+'px'
  }
  for(const event of ['focusin','pointerover'])app.addEventListener(event,prompt)
  for(const event of ['focusout','pointerout','pointerdown'])app.addEventListener(event,()=>tip.hidden=true)
  root.append(link,app)
  document.documentElement.append(host)
  let viewport='wide'
  function fit(){
    if(!canvas.clientWidth)return
    const folded=!reopen.hidden
    const pad=folded?0:16
    const wide=viewport==='wide'
    const width=wide?innerWidth:Number(viewport)
    const avail=canvas.clientHeight-2*pad
    const adapted=folded?1:Math.max(.05,Math.min(1,(canvas.clientWidth-2*pad)/width))
    const scale=folded||zoom.value==='100%'?1:zoom.value==='manual'?Number(zoom.dataset.scale)||1:adapted
    const height=Math.max(1,Math.floor(viewport==='390'?Math.min(844,avail/scale):avail/scale))
    frame.style.width=width+'px'
    frame.style.height=height+'px'
    frame.style.transform='scale('+scale+')'
    board.style.width=width*scale+'px'
    board.style.height=height*scale+'px'
    scaleInfo.textContent=width+' × '+height+'　'+Math.round(scale*100)+'%'
    nav.sync()
    act.paint()
  }
  zoom.lastChild.hidden=true
  const nav=navigation({canvas,frame,stage,zoom,fit,root})
  const observer=new ResizeObserver(fit)
  observer.observe(canvas)
  window.addEventListener('resize',fit)
  function resize(vp){
    viewport=vp
    for(const b of sizes.children)b.setAttribute('aria-pressed',String(b.dataset.vp===vp))
    fit()
  }
  return {root,nav,rule,app,ready,tell,frame,canvas,overlay,leftContent,rightContent,preview,undo,redo,clear,save,
    resize,fit,page,state,right,zoom,mode,host,change,dispose(){
      nav.dispose()
      observer.disconnect()
      clearTimeout(timer)
      window.removeEventListener('resize',fit)
      host.remove()
    },showRight:()=>{
      if(right.hidden)toolbar.querySelector('[aria-label="切换属性栏"]').click()
    }}
}
