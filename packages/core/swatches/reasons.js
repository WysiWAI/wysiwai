import {trText as t} from '../locales/index.js'
import {btn,div,make,group} from '../ui.js'
import {selector as find} from '../recognize/layers.js'
import {measure} from './measure.js'
export const fieldsOf=['why','avoid']
export const longest=600
const placesOf=g=>[...g.uses.values()].flatMap(u=>u.props.map(k=>u.selector+'|'+k)).slice(0,60)
const same=(a,b)=>a.type===b.type&&(a.type==='page'||(a.type==='part'?a.selector===b.selector:a.kind===b.kind&&a.value===b.value))
export const page={type:'page'}
export const part=node=>({type:'part',selector:find(node.el)})
export const token=g=>({type:'token',kind:g.kind,value:g.value,name:g.custom?g.name:undefined,places:placesOf(g)})

// Design notes describe the page, so they live beside drafts and survive clearing, undo and width changes.
export function reasons(ctx){
  const slot=ctx.config.storagePrefix+':reasons:'+JSON.stringify(ctx.page)
  const list=()=>{
    try{
      const saved=JSON.parse(ctx.storage.getItem(slot)||'[]')
      return Array.isArray(saved)?saved.filter(e=>e?.target?.type&&fieldsOf.some(k=>typeof e[k]==='string')):[]
    }catch{return []}
  }
  // A changed value keeps its note: exact value first, then the variable name, then where it was used.
  function attach(groups){
    const pairs=new Map()
    const rest=list().filter(e=>e.target.type==='token')
    const claim=(entry,g)=>{if(!g||pairs.has(g))return false;pairs.set(g,entry);rest.splice(rest.indexOf(entry),1);return true}
    for(const e of [...rest])claim(e,groups.find(g=>g.kind===e.target.kind&&g.value===e.target.value))
    for(const e of [...rest])if(e.target.name)claim(e,groups.find(g=>g.custom&&g.kind===e.target.kind&&g.name===e.target.name))
    for(const e of [...rest]){
      const places=new Set(e.target.places||[])
      const ranked=groups.filter(g=>g.kind===e.target.kind&&!pairs.has(g)).map(g=>[placesOf(g).filter(x=>places.has(x)).length,g]).sort((a,b)=>b[0]-a[0])
      if(ranked[0]&&ranked[0][0]*2>=Math.max(1,places.size))claim(e,ranked[0][1])
    }
    return {pairs,gone:rest}
  }
  const entry=target=>list().find(e=>same(e.target,target))
  const read=target=>{const e=entry(target);return {why:e?.why||'',avoid:e?.avoid||''}}
  function write(target,changes,old=target){
    const all=list()
    let at=all.findIndex(e=>same(e.target,old))
    if(at<0&&old!==target)at=all.findIndex(e=>same(e.target,target))
    const next={...at<0?{}:all[at],target,...changes}
    for(const k of fieldsOf){next[k]=(next[k]||'').trim().slice(0,longest).replace(/[\uD800-\uDBFF]$/,'');if(!next[k])delete next[k]}
    if(at>=0)all.splice(at,1)
    if(fieldsOf.some(k=>next[k]))all.splice(at<0?all.length:at,0,next)
    try{
      if(all.length)ctx.storage.setItem(slot,JSON.stringify(all))
      else ctx.storage.removeItem(slot)
    }catch{ctx.ui.tell(t('draftDraftCouldNotBe'))}
    changed()
  }
  const watchers=new Set()
  const changed=()=>{for(const fn of watchers)fn()}
  // Names such as --size-4 only hold until the next measurement, so a proposal is pinned to its value.
  function locate(name){
    if(name===':root')return {target:page,label:t('whyPage'),...read(page)}
    if(name.startsWith('--')){
      const groups=measure(ctx),g=groups.find(x=>x.name===name)
      if(!g)return
      const e=attach(groups).pairs.get(g)
      return {target:token(g),old:e?.target,label:g.name+' · '+g.value,why:e?.why||'',avoid:e?.avoid||''}
    }
    const node=ctx.byId.get(name)
    if(node?.el&&!node.virtual)return {target:part(node),label:node.name,...read(part(node))}
  }
  return {list,attach,read,write,locate,watchers}
}
export function reasonFields(store,target,old=target,saved=()=>{}){
  const now=store.read(old)
  let home=old
  return div('reason-fields',...fieldsOf.map(k=>{
    const field=make('textarea',{value:now[k],rows:1,maxLength:longest,ariaLabel:t(k),placeholder:t(k+'Hint')})
    field.dataset.field=k
    // Save while typing. A live page can redraw this panel at any moment.
    field.oncompositionstart=()=>{store.composing=true}
    field.oncompositionend=()=>{store.composing=false}
    field.oninput=()=>{store.write(target,{[k]:field.value},home);home=target;saved(target)}
    return make('label',{},make('span',{},t(k)),field)
  }))
}
// state.open remembers the unfolded value and caret across redraws.
export function reasonButton(store,target,old,swatch,state,key){
  const toggle=btn(t('whyTitle'),()=>{
    const open=state.open?.key===key
    state.close?.()
    if(!open)show('why',0)
  },'note',false)
  toggle.dataset.reason='';toggle.setAttribute('aria-expanded','false')
  let home=old
  function mark(){
    const {why,avoid}=store.read(home),text=[why,avoid].filter(Boolean).join('\n')
    toggle.classList.toggle('filled',!!text);toggle.title=text||t('whyTitle')
  }
  function show(field,caret){
    const box=reasonFields(store,target,home,()=>{home=target;mark()})
    toggle.setAttribute('aria-expanded','true')
    state.open={key,field,caret}
    state.close=()=>{box.remove();toggle.setAttribute('aria-expanded','false');state.open=null;state.close=null}
    for(const e of ['focusin','input','keyup','pointerup'])box.addEventListener(e,({target:at})=>{if(at.dataset.field)Object.assign(state.open||{},{field:at.dataset.field,caret:at.selectionStart})})
    // Removal during a redraw also fires focusout, so look again once the dust has settled.
    const mine=state.open
    box.addEventListener('focusout',()=>setTimeout(()=>{if(box.isConnected&&!box.matches(':focus-within'))mine.field=null}))
    swatch.after(box)
    if(!field)return
    const input=box.querySelector(`[data-field=${field}]`)
    const aim=()=>{input.focus({preventScroll:true});input.setSelectionRange(caret,caret)}
    if(input.isConnected)aim()
    else queueMicrotask(aim)
  }
  mark()
  return {toggle,show}
}
export function partReason(ctx,node){
  const target=part(node),{why,avoid}=ctx.reasons.read(target)
  const box=group(t('whyPart'),!!(why||avoid))
  box.classList.add('part-reason');box.append(reasonFields(ctx.reasons,target))
  return box
}
