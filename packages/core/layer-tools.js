import {trText} from './locales/index.js'
import {btn,div} from './ui.js'
import {members,key} from './groups.js'
import {ancestors} from './recognize/layers.js'

export function layerTools(ctx){
  const {doc,ui}=ctx
  ui.layers ||= new Map()
  if(!ui.layers.has(ctx.draft.key))ui.layers.set(ctx.draft.key,{hidden:new Set(),locked:new Set()})
  const {hidden,locked}=ui.layers.get(ctx.draft.key)
  const css=doc.createElement('style')
  css.textContent='[data-lab-hidden],[data-lab-hidden] *{visibility:hidden!important;pointer-events:none!important}'
  css.dataset.labCursor=''
  doc.head.append(css)
  const marked=new Set()
  const clear=()=>{
    for(const el of marked)el.removeAttribute('data-lab-hidden')
    marked.clear()
  }
  function apply(){
    clear()
    for(const id of hidden){
      const node=ctx.byId.get(id)
      if(node)for(const el of members(node)){
        marked.add(el)
        el.setAttribute('data-lab-hidden','')
      }
    }
  }
  function allowed(n){
    if(!hidden.size&&!locked.size)return true
    return !ancestors(n).some(p=>locked.has(key(p))||hidden.has(key(p)))
  }
  function controls(row,name,node){
    const id=key(node)
    function toggle(list){
      if(list.has(id))list.delete(id)
      else list.add(id)
      ctx.selection.hover(null)
      apply()
      ctx.select(ctx.units,true)
      ctx.nav.render()
      ui.nav.dirty()
    }
    const lock=btn(locked.has(id)?trText('layer-toolsUnlock'):trText('layer-toolsLock'),()=>toggle(locked),locked.has(id)?'lock':'unlock',false)
    const eye=btn(hidden.has(id)?trText('layer-toolsShow'):trText('layer-toolsHide'),()=>toggle(hidden),hidden.has(id)?'hidden':'preview',false)
    lock.setAttribute('aria-pressed',locked.has(id))
    eye.setAttribute('aria-pressed',hidden.has(id))
    const tools=div('layer-tools',eye,lock)
    if(locked.has(id)||hidden.has(id))tools.classList.add('fixed')
    row.append(tools)
    if(node.virtual||!allowed(node))return
    name.draggable=true
    name.ondragstart=e=>{
      e.dataTransfer.effectAllowed='move'
      e.dataTransfer.setData('application/x-lab-layer',id)
    }
    const above=e=>e.clientY<row.getBoundingClientRect().top+row.offsetHeight/2
    row.ondragover=e=>{
      if(!e.dataTransfer.types.includes('application/x-lab-layer'))return
      e.preventDefault()
      row.dataset.drop=above(e)?'above':'below'
    }
    row.ondragleave=()=>delete row.dataset.drop
    row.ondrop=e=>{
      e.preventDefault()
      delete row.dataset.drop
      const from=ctx.byId.get(e.dataTransfer.getData('application/x-lab-layer'))
      if(!from||node===from||!allowed(from))return
      if(node.el.parentElement!==from.el.parentElement)return ui.tell(trText('layer-toolsOnlyOverlappingSiblingsCan'))
      ctx.order.run('insert',{source:from,target:node.el,above:above(e)})
    }
  }
  function ordered(list){
    const z=new Map(ctx.draft.rows.filter(r=>r.property==='z-index').map(r=>[r.selector,+r.to]))
    if(z.size<2)return list
    const changed=list.filter(n=>z.has(key(n))).sort((a,b)=>z.get(key(b))-z.get(key(a)))
    return list.map(n=>z.has(key(n))?changed.shift():n)
  }
  return {allowed,apply,clear,controls,ordered,dispose(){clear();css.remove()}}
}
