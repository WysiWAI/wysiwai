import {trText} from './locales/index.js'
import {intro} from './commands.js'
import {normalize} from './config.js'
import {shell} from './shell.js'
import {start} from './session.js'
import {download} from './export.js'
import {btn,div,make} from './ui.js'
import {buildDelivery} from './delivery.js'

let active
export function mountWysiWAI(user={}){
  if(window.frameElement?.name==='wysiwai-canvas')return
  if(active)return active
  active=openLab(user).catch(err=>{active=null;throw err})
  return active
}

async function openLab(user){
  if(document.readyState==='loading')await new Promise(done=>document.addEventListener('DOMContentLoaded',done,{once:true}))
  const config=normalize(user)
  let ctx,preview=false,folded=false
  const state={page:config.page||location.pathname,viewport:'wide',variant:'default'}
  const actions={
    paint:()=>{ctx?.selection?.paint();ctx?.rulers?.draw()},
    fold:on=>{folded=on;ui.fit();mode()},
    preview:()=>{preview=!preview;mode()},
    page:url=>{
      const next=new URL(url,location.href)
      if(next.origin!==location.origin)return ui.tell(trText('indexOnlySameOriginPages'))
      next.searchParams.set('lab','')
      location.assign(next)
    },
    viewport:id=>switchTo(id),
    state:id=>switchTo(state.viewport,id),
    undo:()=>ctx?.history('undo'),
    redo:()=>ctx?.history('redo'),
    changes:()=>{ui.showRight();ctx?.props.show(true)},
    clear:()=>ctx?.clear(),
    export:async()=>{
      if(!ctx)return
      let data
      try{data=await buildDelivery(ctx)}catch(e){return ui.tell(trText('missingImage'))}
      const dialog=make('dialog')
      const body=make('textarea',{readOnly:true,value:data.markdown,ariaLabel:trText('indexPreviewChanges')})
      const choose=ctx.revisions.select(trText('indexExportVersion'),'current')
      let generation=0
      choose.onchange=async()=>{
        const n=++generation
        const v=ctx.revisions.choices().find(v=>v.id===choose.value)
        for(const button of choices.children)button.disabled=true
        body.value=trText('indexPreparing')
        let next
        try{next=await buildDelivery(ctx,v.id==='current'?null:v)}
        catch(error){
          if(n===generation)body.value=trText('missingImage')
          return
        }
        if(n!==generation)return
        data=next
        body.value=data.markdown
        for(const button of choices.children)button.disabled=false
      }
      const one=()=>download(trText('indexChangesMd'),data.markdown,'text/markdown')
      const two=()=>download(trText('indexChangesJson'),data.json,'application/json')
      const copy=async()=>{
        try{await navigator.clipboard.writeText(body.value);ui.tell(trText('indexCopied'))}
        catch{body.select();ui.tell(trText('indexSelectedCopyToClipboard'))}
      }
      const choices=div('actions',btn(trText('indexCopy'),copy),btn(trText('indexDownloadNotes'),one),btn(trText('indexDownloadJson'),two),
        btn(trText('indexDownloadBoth'),()=>{one();two()}))
      dialog.append(div('actions',make('strong',{},trText('indexChanges')),choose,div('spacer'),btn(trText('dialogClose'),()=>dialog.close())),
        body,choices)
      dialog.onclose=()=>dialog.remove()
      ui.app.append(dialog)
      dialog.showModal()
    },
    language(){
      const tour=ui.app.querySelector('.intro')
      if(tour){tour.remove();intro(ui)}
      Object.assign(config,normalize(user))
      ctx?.scan()
    },
    refresh:()=>ctx?.scan(),
    mode:v=>{config.selectionMode=v;if(ctx)ctx.inside=null}
  }
  const ui=shell(config,actions)
  const stopScroll=document.documentElement.style.overflow
  document.documentElement.style.overflow='hidden'
  function mode(){
    if(!ctx)return
    ctx.cursor.reset()
    Object.assign(ctx,{preview,folded})
    ctx.rulers.draw()
    ui.preview.setAttribute('aria-pressed',String(preview))
    if(!preview&&!folded)ctx.scan()
    ctx.selection.paint()
  }
  function switchTo(viewport,variant=state.variant){
    if(!ctx)return
    const doc=ctx.doc
    ctx.dispose()
    ctx=null
    const last=config.states.find(x=>x.id===state.variant)
    last?.reset?.(doc)
    const next=config.states.find(x=>x.id===variant)
    const attr=config.stateAttr||'data-lab-state'
    doc.body.removeAttribute(attr)
    if(next?.apply)next.apply(doc)
    else if(variant!=='default')doc.body.setAttribute(attr,variant)
    Object.assign(state,{viewport,variant})
    ui.state.value=variant
    mount(doc)
    requestAnimationFrame(()=>ctx?.scan())
  }
  function mount(doc){
    ui.resize(state.viewport)
    ctx=start(doc,ui,config,{...state,preview,folded})
    ui.nav.attach(ctx)
    ctx.selection.paint()
  }
  let destroyed=false,loadSeq=0
  const handle={
    get session(){return ctx},
    refresh:actions.refresh,setViewport:actions.viewport,setState:actions.state,
    exportChanges:()=>buildDelivery(ctx),
    destroy(){
      destroyed=true
      loadSeq++
      ui.frame.onload=null
      ctx?.dispose()
      ctx=null
      ui.dispose()
      document.documentElement.style.overflow=stopScroll
      active=null
      if(window.wysiwai===handle)delete window.wysiwai
    }
  }
  try{
    await ui.ready
    intro(ui)
    ui.app.hidden=false
    ui.resize(state.viewport)
    let mounted=false
    await new Promise((resolve,reject)=>{
      ui.frame.onload=async()=>{
        const seq=++loadSeq
        try{
          const doc=ui.frame.contentDocument
          if(!doc){
            ui.tell(trText('indexLeftTheEditablePage'))
            if(!mounted)reject(Error(trText('indexLeftTheEditablePage')))
            return
          }
          await doc.fonts.ready
          if(destroyed||seq!==loadSeq)return
          ctx?.dispose()
          ctx=null
          if(!config.page){
            state.page=doc.location.pathname
            const match=[...ui.page.options].find(o=>o.value&&new URL(o.value,location.href).pathname===doc.location.pathname)
            if(match)ui.page.value=match.value
          }
          if(state.variant&&state.variant!=='default'){
            const next=config.states.find(x=>x.id===state.variant)
            const attr=config.stateAttr||'data-lab-state'
            if(next?.apply)next.apply(doc)
            else doc.body.setAttribute(attr,state.variant)
          }
          mount(doc)
          mounted=true
          resolve()
        }catch(e){ui.tell(trText('indexLeftTheEditablePage'));if(!mounted)reject(e);console.error(e)}
      }
      const url=new URL(config.canvasURL||location.href,location.href)
      url.searchParams.delete('lab')
      ui.frame.src=url.href
    })
    window.wysiwai=handle
    return handle
  }catch(e){
    handle.destroy()
    throw e
  }
}
