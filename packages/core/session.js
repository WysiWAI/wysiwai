import {proposals} from './proposals.js'
import {reasons} from './swatches/reasons.js'
import {trText} from './locales/index.js'
import {images} from './image/image.js'
import {editor} from './text/text.js'
import {words} from './recognize/text.js'
import {remember,identity} from './recognize/identity.js'
import {confirmAction} from './dialog.js'
import {layerTools} from './layer-tools.js'
import {rulers} from './rulers.js'
import {commands} from './commands.js'
import {versions} from './versions.js'
import {pointer} from './cursor.js'
import {Draft,encodeRow,decodeRow} from './draft.js'
import {tree,ancestors,resolve as resolveSelector} from './recognize/layers.js'
import {painter} from './apply.js'
import {selection} from './selection.js'
import {properties} from './properties.js'
import {navigatorPanel} from './navigator.js'
import {model} from './variables.js'
import {arrangement} from './arrange.js'
import {ordering} from './order.js'
import {grouping,project,key,members} from './groups.js'


export function start(doc,ui,config,state){
  const title=config.pages.find(p=>new URL(p.href||p.url,doc.URL).pathname===doc.location.pathname)?.name||doc.title||trText('sessionPage')
  let storage
  try{storage=localStorage}catch{ui.tell(trText('sessionLocalStorageUnavailable'))}
  const prefix=config.storagePrefix
  config.migrate?.(storage,prefix+':'+JSON.stringify([state.page,state.viewport+'@'+state.variant]),ui.tell)
  const draft=new Draft(storage,state.page,state.viewport+'@'+state.variant,ui.tell,prefix)
  const paint=painter(doc,config)
  let lastClear=null,timer,disposed=false
  const startKey=prefix+':['+JSON.stringify(state.page)+','
  const ctx={...state,storage,startKey,doc,ui,config,draft,title,paint,units:[],picked:[],token:null,
    select,pick,resolve,enter,commit,history,scan,refresh,dispose,clear,
    tryEdits(edits){
      // Our own strokes are not page code at work, so they never reach the observer.
      noticed(observer.takeRecords())
      ctx.cursor.beforeRender()
      paint.render(draft.merge(edits))
      observer.takeRecords()
      ctx.cursor.afterRender()
      ctx.selection.paint()
    }}
  ctx.reasons=reasons(ctx)
  ctx.arrange=arrangement(ctx)
  ctx.order=ordering(ctx)
  ctx.rulers=rulers(ctx)
  ctx.layers=layerTools(ctx)
  ctx.commands=commands(ctx)
  ctx.revisions=versions(ctx)
  ctx.cursor=pointer(ctx)
  config.notify=ui.tell
  ctx.images=images(ctx)
  ctx.text=editor(ctx)
  ctx.selection=selection(ctx)
  if(config.collaborative)ctx.proposals=proposals(ctx)
  const stop=grouping(ctx)
  const noticed=records=>{
    ctx.text.observe(records)
    if(records.some(r=>r.type!=='childList'||[...r.addedNodes,...r.removedNodes].some(n=>!['wysiwai-paper','wysiwai-ink'].includes(n.localName))))schedule()
  }
  const observer=new MutationObserver(noticed)
  function schedule(){
    clearTimeout(timer)
    timer=setTimeout(()=>{
      if(ctx.reasons.composing||ctx.selection.busy())return schedule()
      if(!disposed&&!ctx.preview&&!ctx.folded)scan()
    },100)
  }
  function watch(){
    observer.takeRecords()
    observer.observe(doc.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','aria-expanded'],characterData:true})
  }
  function target(row){
    if(!row.group&&!row.variable)try{return resolveSelector(doc,row.selector)}catch{}
  }
  function scan(){
    if(disposed)return
    const keys=ctx.units.map(key)
    observer.disconnect()
    ctx.layers.clear()
    ctx.cursor.clear()
    paint.restore()
    ctx.model?.dispose()
    ctx.model=model(doc,config)
    Object.assign(ctx,tree(doc,config),{baseRoots:null,clusters:null,inside:null,token:null})
    for(const [el,n] of ctx.nodes){
      remember(el)
      n.initial={name:n.name,search:n.search}
    }
    for(const row of draft.rows){
      const data=decodeRow(encodeRow(row))
      row.label=data.label
      row.name=ctx.nodes.get(target(row))?.name||data.name
    }
    ctx.nav=navigatorPanel(ctx)
    ctx.props=properties(ctx)
    refresh(keys)
    watch()
  }
  function resolve(node,direct=false){
    if(!node||direct||config.selectionMode==='leaf')return node
    const path=ancestors(node)
    const from=path.findIndex(n=>key(n)===ctx.inside)
    const options=path.slice(from+1)
    return options.find(n=>n.virtual&&!n.auto)||options.find(n=>n.virtual)||options.find(n=>n.children.length>1)||node
  }
  function enter(node){
    const path=ancestors(node)
    const current=ctx.units[0]
    const i=path.indexOf(current)
    if(i>=0&&path[i+1]){
      ctx.inside=key(current)
      select([path[i+1]])
    }
  }
  function pick(node,add=false,fromTree=false){
    if(!node){ctx.commands.drop();return select([])}
    if(!ctx.layers.allowed(node))return ui.tell(trText('propertiesUnlockOrRevealThis'))
    const units=add?ctx.units.filter(n=>n!==node):[]
    if(!add||!ctx.units.includes(node))units.push(node)
    const paste=ctx.commands.take(units)
    select(units,fromTree)
    paste?.()
  }
  function choose(items){
    const all=[...new Set(items.map(x=>ctx.nodes.get(x)||x).filter(Boolean).filter(ctx.layers.allowed))]
    ctx.units=all.filter(n=>!all.some(other=>n!==other&&
      (ancestors(n).includes(other)||members(other).some(el=>members(n).every(x=>el.contains(x))))))
    ctx.picked=[...new Set(ctx.units.flatMap(members))]
  }
  function select(items,fromTree=false){
    ctx.token=null
    choose(items)
    if(ctx.units.length)ui.showRight()
    ctx.cursor.clear()
    ctx.selection.paint()
    ctx.props.select()
    ctx.nav.reveal(fromTree)
  }
  ctx.selectToken=t=>{
    ctx.token=t
    choose([])
    ui.showRight()
    ctx.props.select()
    ctx.nav.render()
  }
  function refresh(keys=ctx.units.map(key)){
    observer.disconnect()
    ctx.cursor.clear()
    paint.render(draft.rows.filter(r=>!ctx.text.controlled(r)))
    ctx.palette=null
    for(const n of ctx.renamed||[])Object.assign(n,n.initial)
    ctx.renamed=new Set()
    for(const row of draft.rows){
      if(row.kind!=='content'||paint.missing.has(row.selector))continue
      const n=ctx.nodes.get(target(row))
      if(!n||n.configured)continue
      const value=row.property.startsWith('text.')?words(n.el):row.to.trim().replace(/\s+/g,' ')
      const prefix=n.initial.name.includes(' · ')?n.initial.name.split(' · ')[0]+' · ':''
      n.name=prefix+(value.length>16?value.slice(0,16)+'…':value)||trText('groupsText')
      n.search=value
      ctx.renamed.add(n)
    }
    for(const row of draft.rows){
      const n=ctx.nodes.get(target(row))
      if(n)row.name=n.name
    }
    ctx.imageIndex=null
    ctx.contentIndex=null
    project(ctx)
    ctx.layers.apply()
    choose(keys.map(id=>ctx.byId.get(id)))
    ctx.model.index(ctx.nodes)
    ui.nav.dirty()
    ctx.nav.render(true)
    ctx.props.render()
    ctx.proposals?.render()
    ui.undo.disabled=!draft.canUndo&&!lastClear
    ui.redo.disabled=!draft.canRedo
    const counts=[trText('sessionChanges')+draft.rows.length]
    for(const [id,label] of [['wide','wideCount'],['768','tabletCount'],['390','phoneCount']]){
      if(id===ctx.viewport)continue
      try{
        const count=JSON.parse(storage.getItem(prefix+':'+JSON.stringify([ctx.page,id+'@'+ctx.variant]))||'[]').length
        if(count)counts.push(trText(label)+' '+count)
      }catch{ui.tell(trText('deliveryAnotherViewportHasA'))}
    }
    ui.change.textContent=counts.join(' · ')
    if(paint.missing.size)ui.tell(trText('sessionCheck')+paint.missing.size+trText('sessionChangedTargetsInThe',paint.missing.size))
    ctx.selection.paint()
    watch()
  }
  function commit(edits,keys,action,extend=false){
    if(edits.length)lastClear=null
    for(const row of edits)if(row.group&&row.to){
      row.anchors=JSON.parse(row.to).members?.flatMap(selector=>{
        const n=ctx.byId.get(selector)
        return n&&!n.virtual?[{selector,identity:identity(n.el)}]:[]
      })
    }
    draft.commit(edits.map(r=>action?{...r,action}:r),extend)
    refresh(keys||ctx.units.map(key))
  }
  function history(which){
    if(which==='undo'&&lastClear){
      for(const [k,v] of lastClear)if(k!==draft.key&&!storage.getItem(k))storage.setItem(k,v)
      lastClear=null
    }
    draft[which]()
    refresh()
  }
  function clear(){
    const keys=storage?Object.keys(storage).filter(k=>k.startsWith(startKey)&&k.endsWith(']')):[]
    if(draft.blocked||draft.conflict)return ui.tell(trText('sessionExportAndCheckThe'))
    if(!keys.length&&!draft.rows.length)return ui.tell(trText('sessionNoChangesHere'))
    confirmAction(ui,trText('sessionResetAllChanges'),trText('sessionResetAllViewportsFor'),trText('sessionConfirmReset'),()=>restoreAll(keys))
  }
  function restoreAll(keys){
    lastClear=keys.map(k=>[k,storage.getItem(k)])
    keys.filter(k=>k!==draft.key).forEach(k=>storage.removeItem(k))
    draft.clear()
    refresh([])
  }
  function dispose(){
    disposed=true
    clearTimeout(timer)
    observer.disconnect()
    stop()
    ctx.proposals?.dispose()
    ctx.rulers.dispose()
    ctx.layers.dispose()
    ctx.cursor.dispose()
    ctx.images.dispose()
    ctx.text.dispose()
    ctx.selection.dispose()
    ctx.model.dispose()
    paint.restore()
    doc.defaultView?.removeEventListener('resize',schedule)
    doc.fonts.removeEventListener('loadingdone',schedule)
  }
  scan()
  doc.defaultView.addEventListener('resize',schedule)
  doc.fonts.addEventListener('loadingdone',schedule)
  ctx.legacy=config.importDraft?.(ctx,storage)
  return ctx
}
