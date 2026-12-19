import {wordmark} from './wordmark.js'
import {settings} from './settings.js'
import {trText,language,translateShell} from './locales/index.js'
import {make,div,btn,options,icon,track} from './ui.js'

import {navigation} from './navigation.js'

export function shell(config,act){
  const host=make('wysiwai-editor')
  host.setAttribute('data-wysiwai','')
  const root=host.attachShadow({mode:'open'})
  const link=make('link',{rel:'stylesheet',href:new URL('style.css',import.meta.url).href})
  const ready=new Promise((resolve,reject)=>{
    link.onload=resolve
    link.onerror=()=>reject(Error(trText('shellFailedToLoadStyles')))
  })
  const app=div('app')
  app.hidden=true
  const toolbar=make('header')
  const canvas=make('main')
  const frame=make('iframe',{title:trText('shellShowflatCanvas'),name:'wysiwai-canvas'})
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
  const reopen=btn(trText('shellShowflat'),()=>fold(false),'mark')
  reopen.className='reopen'
  reopen.hidden=true
  function fold(on){
    app.classList.toggle('fold',on)
    reopen.hidden=!on
    act.fold(on)
  }
  const command=(label,action,key,show=false)=>btn(label,()=>act[action](),key,show)
  const undo=command(trText('groupsUndo'),'undo','undo')
  const redo=command(trText('shellRedo'),'redo','redo')
  const clear=command(trText('shellResetAll'),'clear',null,true)
  clear.title=trText('shellResetThisPageIn')
  const preview=command(trText('propertiesPreview'),'preview','preview',true)
  preview.setAttribute('aria-pressed','false')
  const save=command(trText('shellExport'),'export','export',true)
  let primary=save
  if(config.onReview){
    const write=btn(trText(config.kind==='folder'?'deskWrite':'deskDev'),config.onReview,config.kind==='folder'?'pen':'propose')
    write.id='write'
    const menu=div('export-menu',save)
    function toggle(open){
      menu.hidden=!open
      more.setAttribute('aria-expanded',String(open))
      if(open){
        const r=more.getBoundingClientRect()
        menu.style.top=Math.round(r.bottom+4)+'px'
        menu.style.right=Math.max(8,Math.round(innerWidth-r.right))+'px'
        save.focus()
      }
    }
    const more=btn(trText('deskMore'),()=>toggle(menu.hidden),'down',false)
    more.dataset.more=''
    toggle(false)
    primary=div('split',write,more,menu)
    primary.onkeydown=e=>{
      if(e.key==='Escape'&&!menu.hidden){e.stopPropagation();toggle(false);more.focus()}
    }
    primary.onfocusout=e=>{if(!primary.contains(e.relatedTarget))toggle(false)}
    save.addEventListener('click',()=>toggle(false))
    write.className='primary'
  }else save.className='primary'
  const zoom=options(trText('shellZoom'),[{name:trText('navigationFit'),value:'fit'},{value:'100%'},{value:'manual',name:trText('shellCustom')}],'fit',fit)
  const widths=[['wide',trText('shellWide')],['768',trText('shellTablet')],['390',trText('shellPhone')]]
  for(const n of config.viewports||[])if(n>0&&![390,768].includes(+n))widths.push([String(n),n+' px'])
  const sizes=div('segment')
  for(const [id,label] of widths){
    const b=btn(label,()=>act.viewport(id))
    b.dataset.vp=id
    sizes.append(b)
  }
  const pages=config.pages.map(p=>({name:p.name,value:new URL(p.href||p.url,location.href).href}))
  const page=options(trText('shellSwitchPage'),pages,location.origin+location.pathname,act.page)
  if(!page.value && pages.length)page.value=pages.find(p=>new URL(p.value).pathname===location.pathname)?.value||''
  if(!pages.length){
    page.append(make('option',{},document.title||trText('shellThisPage')))
    page.disabled=true
  }
  const state=options(trText('shellPageState'),[{value:'default',name:trText('shellDefault')},...config.states.filter(s=>s.id!=='default').map(s=>({...s,value:s.id}))],'default',act.state)
  state.hidden=!config.states.length
  const mode=options(trText('shellSelect'),[{name:trText('shellSmallest'),value:'leaf'},{name:trText('shellGroupsFirst'),value:'group'}],config.selectionMode,act.mode)
  const change=btn(trText('shellChanges'),act.changes)
  const rule=btn(trText('shellRulers'))
  const refresh=btn(trText('shellRescan'),act.refresh,'reset',false)
  const relabel=[]
  function side(side,area,caption){
    const b=btn(trText('shellToggle')+caption+trText('shellPanel'),()=>{
      area.hidden=!area.hidden
      b.setAttribute('aria-pressed',String(!area.hidden))
    },side,false)
    area.hidden=innerWidth<(side==='left'?940:670)
    b.setAttribute('aria-pressed',String(!area.hidden))
    const grip=div('grip')
    grip.title=trText('shellResize')+caption+trText('shellPanelWidth')
    relabel.push(()=>{
      const text=trText(side==='left'?'navigatorLayers':'propertiesProperties')
      b.title=b.ariaLabel=trText('shellToggle')+text+trText('shellPanel')
      grip.title=trText('shellResize')+text+trText('shellPanelWidth')
    })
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
  const menu=settings(app,frame,next=>{
    toast.hidden=true
    translateShell({root,app},next)
    relabel.forEach(fn=>fn())
    act.language()
    fit()
  })
  app.lang=language()
  page.dataset.user=''
  rule.title=trText('guide')
  canvas.setAttribute('aria-label',trText('measure'))
  toolbar.append(div('brand',icon('mark'),wordmark(trText('brand'))),page,state,make('i'),
    side('left',left,trText('navigatorLayers')),side('right',right,trText('propertiesProperties')),make('i'),undo,redo,
    div('spacer'),sizes,zoom,rule,mode,preview,refresh,div('spacer'),change,clear,primary,
    btn(trText('shellCollapseShowflat'),()=>fold(true),'down',false),menu.el)
  const leftContent=div('pane')
  const rightContent=div('pane')
  left.append(leftContent)
  right.append(rightContent)
  app.append(toolbar,body,reopen,toast)
  const tip=make('div',{className:'tooltip',role:'tooltip',hidden:true})
  app.append(tip)
  function prompt(e){
    const b=e.target.closest('button[title]')
    tip.hidden=!b||!!b.textContent.trim()||b.getAttribute('aria-expanded')==='true'
    if(tip.hidden)return
    const r=b.getBoundingClientRect()
    tip.textContent=b.title
    tip.style.left=Math.min(innerWidth-tip.offsetWidth-6,Math.max(4,r.left))+'px'
    tip.style.top=(r.bottom+38>innerHeight?r.top-32:r.bottom+5)+'px'
  }
  for(const event of ['focusin','pointerover'])app.addEventListener(event,prompt)
  for(const event of ['focusout','pointerout','pointerdown','click'])app.addEventListener(event,()=>tip.hidden=true)
  root.append(link,app)
  document.documentElement.append(host)
  let viewport='wide'
  function fit(){
    if(!canvas.clientWidth)return
    const folded=!reopen.hidden
    const pad=folded?0:16
    const wide=viewport==='wide'
    const width=wide?innerWidth:Number(viewport)
    const dock=folded?0:32
    const avail=canvas.clientHeight-2*pad-dock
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
      menu.dispose()
      observer.disconnect()
      clearTimeout(timer)
      window.removeEventListener('resize',fit)
      host.remove()
    },showRight:()=>{
      if(right.hidden)toolbar.querySelector(trText('shellAriaLabelToggleProperties')).click()
    }}
}
