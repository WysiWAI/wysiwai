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
      if(next.origin!==location.origin)return ui.tell('只能切换同源页面')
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
      let data=await buildDelivery(ctx)
      const dialog=make('dialog')
      const body=make('textarea',{readOnly:true,value:data.markdown,ariaLabel:'改动单预览'})
      const choose=ctx.revisions.select('导出版本','current')
      let generation=0
      choose.onchange=async()=>{
        const n=++generation
        const v=ctx.revisions.choices().find(v=>v.id===choose.value)
        for(const button of choices.children)button.disabled=true
        body.value='正在整理改动…'
        const next=await buildDelivery(ctx,v.id==='current'?null:v)
        if(n!==generation)return
        data=next
        body.value=data.markdown
        for(const button of choices.children)button.disabled=false
      }
      const one=()=>download('改动单.md',data.markdown,'text/markdown')
      const two=()=>download('改动.json',data.json,'application/json')
      const copy=async()=>{
        try{await navigator.clipboard.writeText(body.value);ui.tell('已复制')}
        catch{body.select();ui.tell('已选中，请复制')}
      }
      const choices=div('actions',btn('复制',copy),btn('下载改动单',one),btn('下载工程文件',two),
        btn('全部下载',()=>{one();two()}))
      dialog.append(div('actions',make('strong',{},'改动单'),choose,div('spacer'),btn('关闭',()=>dialog.close())),
        body,choices)
      dialog.onclose=()=>dialog.remove()
      ui.app.append(dialog)
      dialog.showModal()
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
  const handle={
    get session(){return ctx},
    refresh:actions.refresh,setViewport:actions.viewport,setState:actions.state,
    exportChanges:()=>buildDelivery(ctx),
    destroy(){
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
    await new Promise((resolve,reject)=>{
      ui.frame.onload=async()=>{
        try{
          const doc=ui.frame.contentDocument
          if(!doc){ui.tell('已离开可编辑的页面');return}
          await doc.fonts.ready
          ctx?.dispose()
          ctx=null
          if(!config.page)state.page=doc.location.pathname
          mount(doc)
          resolve()
        }catch(e){ui.tell('分析失败：'+e.message);reject(e);console.error(e)}
      }
      const url=new URL(location.href)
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
