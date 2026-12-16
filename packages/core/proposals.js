import {trText as t} from './locales/index.js'
import {btn,div,icon,make} from './ui.js'
import {elementRow,css} from './apply.js'
import {fragments} from './text/text.js'
import {keyOf} from './draft.js'
import {identity} from './recognize/identity.js'

export function proposals(ctx){
  const {draft,storage,ui}=ctx
  const slot=draft.key+':proposals'
  const drawer=div('proposals')
  drawer.hidden=true
  ui.right.prepend(drawer)
  let items=[],changed={}
  try{({items,changed}=JSON.parse(storage.getItem(slot)||'{"items":[],"changed":{}}'))}
  catch{ui.tell(t('draftDraftUnreadableOriginalPreserved'))}
  function save(){
    try{storage.setItem(slot,JSON.stringify({items,changed}))}
    catch{ui.tell(t('draftDraftCouldNotBe'))}
  }
  draft.onEdit=(before,after)=>{
    const prev=new Map(before.map(r=>[keyOf(r),r.to]))
    const next=new Map(after.map(r=>[keyOf(r),r.to]))
    for(const k of new Set([...prev.keys(),...next.keys()]))if(prev.get(k)!==next.get(k))changed[k]=draft.revision
    save()
  }
  function resolve(item){
    const node=ctx.byId.get(item.selector)
    if(!node?.el||item.fingerprint&&item.fingerprint!==identity(node.el).fingerprint)return
    const {property,value}=item
    let row
    if(property==='text'){
      const parts=fragments(node.el)
      if(parts.length!==1||!parts[0].key.startsWith('text.'))return
      const part=parts[0]
      row={...elementRow(node,part.key,t('content'),part.value,value),kind:'content',tag:node.el.localName}
    }else{
      if(!['color','background-color','font-size','border-radius','width','height'].includes(property)||!CSS.supports(property,value)||!/^#[\da-f]{3,8}$|^\d{1,4}(?:\.\d+)?px$/i.test(value))return
      row=elementRow(node,property,property,css(node.el).getPropertyValue(property),value)
    }
    return {row,node,stale:(changed[keyOf(row)]||0)>item.baseRevision}
  }
  function remove(set){items=items.filter(i=>!set.includes(i));save();render();ctx.selection.paint()}
  function accept(set){
    const matches=set.map(resolve)
    if(!matches.every(Boolean)||set.length>1&&matches.some(m=>m.stale))return render()
    if(!ctx.revisions.add(t('aiVersion')))return
    ctx.commit(matches.map(m=>m.row),null,t('aiMark'))
    remove(set)
  }
  function render(){
    drawer.hidden=!items.length
    drawer.replaceChildren()
    if(!items.length)return
    ui.showRight()
    const all=btn(t('aiAll'),()=>accept(items))
    all.disabled=items.some(i=>!resolve(i)||resolve(i).stale)
    drawer.append(div('row',make('strong',{className:'titled'},icon('propose'),t('aiBox')),all))
    for(const item of items){
      const m=resolve(item),yes=btn(t('aiAccept'),()=>accept([item])),no=btn(t('aiNo'),()=>remove([item]))
      yes.disabled=!m;yes.dataset.accept='';no.dataset.decline=''
      drawer.append(div('proposal',make('strong',{},item.selector+' · '+item.property),
        div('',(m?.row.from||'')+' → '+item.value),div('',item.reason),
        div('warn',!m?t('aiMissing'):m.stale?t('aiStale'):''),div('row',yes,no)))
    }
  }
  function add(item){
    if(item.baseRevision>draft.revision||items.some(i=>keyOf(i)===keyOf(item)))throw Error()
    const m=resolve(item)
    if(!m)throw Error()
    items.push({...item,fingerprint:m.row.fingerprint})
    save();render();ctx.selection.paint()
    return {queued:true,conflict:m.stale}
  }
  return {add,render,dispose:()=>drawer.remove(),marks:()=>items.map(i=>resolve(i)?.node.el).filter(Boolean)}
}
