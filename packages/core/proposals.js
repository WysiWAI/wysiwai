import {trText as t,draftStatus} from './locales/index.js'
import {btn,div,icon,make} from './ui.js'
import {elementRow,css,extent} from './apply.js'
import {fragments} from './text/text.js'
import {keyOf} from './draft.js'
import {identity} from './recognize/identity.js'
import {fieldsOf,longest} from './swatches/reasons.js'

const words={color:'commandsColor','background-color':'commandsFill','font-size':'arrangeFontSize','border-radius':'commandsRadius',width:'applyWidth',height:'applyHeight'}
// Old words and new words already say what a text edit is. Other edits need a name.
function title(item,match){
  if(match?.memo)return match.memo.label+' · '+t(item.property)
  if(!match)return item.selector
  return item.property==='text'?'':match.node.name+' · '+t(words[item.property])
}

export function proposals(ctx){
  const {draft,storage,ui}=ctx
  const slot=draft.key+':proposals'
  const drawer=div('proposals')
  drawer.hidden=true
  ui.right.prepend(drawer)
  let items=[],changed={}
  try{
    const parsed=JSON.parse(storage.getItem(slot)||'{"items":[],"changed":{}}')
    if(!parsed||!Array.isArray(parsed.items)||!parsed.changed||typeof parsed.changed!=='object'||Array.isArray(parsed.changed))throw Error()
    items=parsed.items
    changed=parsed.changed
  }catch{ui.tell(t('draftDraftUnreadableOriginalPreserved'))}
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
  // A design note is pinned to its target when it arrives. Measured names may shift later.
  function memo(item,trusted=false){
    const found=(trusted&&item.memo)||ctx.reasons.locate(item.selector)
    if(!found||typeof item.value!=='string'||!item.value.trim()||item.value.length>longest)return
    const current=ctx.reasons.read(found.target)[item.property]||(found.old?ctx.reasons.read(found.old)[item.property]:'')
    return {memo:found,row:{from:current},stale:'from' in item&&item.from!==current}
  }
  function resolve(item,trusted=false){
    if(fieldsOf.includes(item.property))return memo(item,trusted)
    const node=ctx.byId.get(item.selector)
    if(!node?.el||node.virtual||item.fingerprint&&item.fingerprint!==identity(node.el).fingerprint)return
    const {property,value}=item
    if(typeof value!=='string'||value.length>4096)return
    let row
    if(property==='text'){
      const parts=fragments(node.el,ctx.nodes)
      if(parts.length!==1||!parts[0].key.startsWith('text.'))return
      const part=parts[0]
      row={...elementRow(node,part.key,t('content'),part.value,value),kind:'content',tag:node.el.localName}
    }else{
      if(!['color','background-color','font-size','border-radius','width','height'].includes(property)||!CSS.supports(property,value)||!/^#[\da-f]{3,8}$|^\d{1,4}(?:\.\d+)?px$/i.test(value))return
      const from=['width','height'].includes(property)?Math.round(extent(node.el)[property]*100)/100+'px':css(node.el).getPropertyValue(property)
      row=elementRow(node,property,t(words[property]),from,value)
    }
    return {row,node,stale:(changed[keyOf(row)]||0)>item.baseRevision}
  }
  function remove(set){items=items.filter(i=>!set.includes(i));save();render();ctx.selection.paint()}
  function accept(set){
    const matches=set.map(i=>resolve(i,true))
    if(!matches.every(Boolean)||set.length>1&&matches.some(m=>m.stale))return render()
    const edits=matches.filter(m=>!m.memo)
    if(edits.length&&!ctx.revisions.add(t('aiVersion')))return
    if(edits.length)ctx.commit(edits.map(m=>m.row),null,t('aiMark'))
    set.forEach((item,i)=>{
      const m=matches[i].memo
      if(m)ctx.reasons.write(m.target,{[item.property]:item.value},m.old||m.target)
    })
    remove(set)
    if(edits.length<set.length){ctx.nav.render();ctx.props.show(false)}
  }
  function render(){
    drawer.hidden=!items.length
    drawer.replaceChildren()
    if(!items.length)return
    ui.showRight()
    const all=btn(t('aiAll'),()=>accept(items))
    all.disabled=items.some(i=>!resolve(i,true)||resolve(i,true).stale)
    drawer.append(div('row',make('strong',{className:'titled'},icon('propose'),t('aiBox')),all))
    drawer.append(make('small',{className:'proposal-status'},draftStatus('proposal')))
    for(const item of items){
      const m=resolve(item,true),yes=btn(t('aiAccept'),()=>accept([item])),no=btn(t('aiNo'),()=>remove([item]))
      yes.disabled=!m;yes.dataset.accept='';no.dataset.decline=''
      const head=title(item,m)
      drawer.append(div('proposal',head?make('strong',{title:item.selector},head):'',
        div('',(m?.row.from?m.row.from+' → ':m?.memo?'':' → ')+item.value),div('',item.reason),
        div('warn',!m?t('aiMissing'):m.stale?t(m.memo?'whyStale':'aiStale'):''),div('row',yes,no)))
    }
  }
  function add(raw){
    const item={selector:raw?.selector,baseRevision:raw?.baseRevision,property:raw?.property,value:raw?.value,reason:raw?.reason}
    if(!Number.isSafeInteger(item.baseRevision)||item.baseRevision<0||item.baseRevision>draft.revision||typeof item.selector!=='string'||typeof item.property!=='string'||items.some(i=>keyOf(i)===keyOf(item)))throw Error()
    const m=resolve(item,false)
    if(!m)throw Error()
    items.push(m.memo?{...item,memo:m.memo,from:m.row.from}:{...item,fingerprint:m.row.fingerprint})
    save();render();ctx.selection.paint()
    return {queued:true,conflict:m.stale}
  }
  ctx.reasons.watchers.add(()=>{if(items.some(i=>i.memo))render()})
  return {add,render,dispose:()=>drawer.remove(),marks:()=>items.map(i=>resolve(i,true)?.node?.el).filter(Boolean)}
}
