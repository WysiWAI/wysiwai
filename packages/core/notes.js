import {elementRow,css} from './apply.js'
import {btn,make,div,icon} from './ui.js'
import {selector} from './recognize/layers.js'
import {trText as t} from './locales/index.js'

export function notes(ctx,node,trail){
  const key=selector(node.el)
  const row=ctx.draft.rows.find(r=>r.selector===key&&r.property==='annotation')
  const field=make('textarea',{ariaLabel:t('annotation'),placeholder:t('noteHint'),value:row?.to||'',rows:1})
  field.onfocus=()=>field.rows=3
  field.onblur=()=>field.rows=1
  field.onchange=()=>{
    if(!ctx.layers.allowed(node))return
    const edit=elementRow(node,'annotation',t('annotation'),'',field.value)
    ctx.commit([{...edit,kind:'annotation'}])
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
  return div('copy-field notes',make('label',{},make('span',{className:'titled'},icon('note'),t('annotation')),field))
}

