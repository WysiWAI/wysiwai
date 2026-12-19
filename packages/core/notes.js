import {elementRow,css} from './apply.js'
import {btn,make,div,icon} from './ui.js'
import {selector} from './recognize/layers.js'
import {trText as t} from './locales/index.js'

export function notes(ctx,node,trail){
  const key=selector(node.el)
  const row=ctx.draft.rows.find(r=>r.selector===key&&r.property==='annotation')
  const field=make('textarea',{ariaLabel:t('annotation'),placeholder:t('noteHint'),value:row?.to||'',rows:1})
  let saved=row?.to||'',composing=false
  const save=()=>{
    if(!ctx.layers.allowed(node)||field.value===saved)return
    saved=field.value
    const edit=elementRow(node,'annotation',t('annotation'),'',saved)
    ctx.commit([{...edit,kind:'annotation'}])
  }
  field.onfocus=()=>field.rows=3
  field.onblur=()=>{field.rows=1;save()}
  field.addEventListener('compositionstart',()=>composing=true)
  field.addEventListener('compositionend',()=>composing=false)
  field.onkeydown=e=>{
    if(composing||e.isComposing||e.keyCode===229)return
    if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();save()}
  }
  const remove=btn(t('removeNode'),()=>{
    if(!ctx.layers.allowed(node))return
    const edit=elementRow(node,'display',t('removeNode'),css(node.el).display,'none')
    ctx.commit([{...edit,status:'pending',tag:node.el.localName}],[])
    ctx.props.show(true)
    ctx.ui.tell(t('removeHint'))
  })
  remove.replaceChildren(icon('trash'))
  trail.append(remove)
  remove.title=t('removeHint')
  remove.className='remove-node'
  const label=make('label',{},make('span',{className:'titled'},icon('note'),t('annotation')),field)
  if(ctx.config.trial)label.append(make('small',{},t('trialNote')))
  return div('copy-field notes',label)
}

