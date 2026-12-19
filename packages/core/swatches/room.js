import {hex} from '../ink.js'
import {make,div,btn,group} from '../ui.js'
import {trText as t} from '../locales/index.js'
import {download} from '../export.js'
import {elementRow} from '../apply.js'
import {modal} from '../dialog.js'
import {measure,categories,similar} from './measure.js'
import {design,tokens,reconcile} from './design.js'
import {page,token,reasonButton,reasonFields} from './reasons.js'
function value(g){
  if(g.kind==='Shadow')return g.value.replace(/rgba?\([^)]+\)/g,v=>value({kind:'Color',value:v}))
  return g.kind==='Color'?hex(g.value)?.toUpperCase()||g.value:g.value
}
function preview({kind,value}){
  const chip=make('i')
  if(kind==='Color')chip.style.background=value
  if(kind==='Font'){
    chip.style.fontFamily=value
    chip.textContent=t('deskSample')
  }
  if(kind==='Size'){
    chip.style.fontSize=`clamp(10px,${value},48px)`
    chip.textContent='Aa'
  }
  if(kind==='Space')chip.style.width=Math.min(166,Math.abs(parseFloat(value)))+'px'
  if(kind==='Radius')chip.style.borderRadius=value
  if(kind==='Shadow')chip.style.boxShadow=value
  return chip
}
export function room(ctx,list){
  const groups=measure(ctx),box=div('swatches'),diff=div('comparison')
  const state=ctx.swatches??={selected:new Set(),original:'',chosen:new Map()}
  state.chosen??=new Map()
  const {selected}=state
  const items=()=>groups.filter(g=>selected.has(g.key))
  let result
  const store=ctx.reasons,{pairs,gone}=store.attach(groups)
  function refresh(){result=reconcile(diff,state.original,design(items(),store.list(),store.attach(groups)),state.chosen)}
  function save(css){
    if(!items().length)return ctx.ui.tell(t('swChoose'))
    if(css)download('tokens.css',tokens(items(),store.list()),'text/css')
    else{refresh();download('DESIGN.md',result(),'text/markdown')}
  }
  const all=make('input',{type:'checkbox',checked:items().length===groups.length})
  all.dataset.all=''
  all.onchange=()=>{
    box.querySelectorAll('section input').forEach(c=>{c.checked=all.checked})
    for(const g of groups)selected[all.checked?'add':'delete'](g.key)
    refresh()
  }
  const file=make('input',{type:'file',accept:'.md'})
  file.onchange=async()=>{if(file.files.length){state.original=await file.files[0].text();refresh()}}
  file.hidden=true
  const tools=div('swatch-tools',div('swatch-actions',make('label',{},all,t('swAll')),btn('tokens.css',()=>save(true)),btn('DESIGN.md',()=>save(false))),btn(t('swImport'),()=>file.click()),file,diff)
  const choose=btn(t('deskExport'),()=>{state.picking=!state.picking;toggle()})
  choose.dataset.choose=''
  function toggle(){
    tools.hidden=!state.picking
    choose.textContent=choose.title=choose.ariaLabel=t(state.picking?'deskDone':'deskExport')
    choose.setAttribute('aria-expanded',String(!!state.picking))
    for(const input of box.querySelectorAll('section input'))input.hidden=!state.picking
  }
  box.append(div('wall-title',make('strong',{},t('swatches')),choose),tools)
  function suggestName(g){
    const taken=new Set([...ctx.model.tokens.values()].map(x=>x.name))
    for(const r of ctx.draft.rows)if(r.variable)taken.add(r.variable)
    const base=`--${g.kind.toLowerCase()}`
    if(/^--[a-zA-Z][\w-]*$/.test(g.name)&&!taken.has(g.name))return g.name
    for(let i=1;;i++){
      const candidate=`${base}-${i}`
      if(!taken.has(candidate))return candidate
    }
  }
  function promote(g,editable){
    const input=make('input',{value:suggestName(g),ariaLabel:t('swPromoteName')})
    const cssVal=g.kind==='Color'?hex(g.value)||g.value:g.value
    const summary=div('promote-meta',preview(g),make('span',{},value(g)+' · '+editable.length+t('navigatorUses',editable.length)))
    const content=div('promote-form',summary,input)
    const dlg=modal(ctx.ui,t('swPromoteTitle'),content,[[t('swPromoteApply'),()=>{
      const name=input.value.trim()
      if(!/^--[a-zA-Z][\w-]*$/.test(name)){ctx.ui.tell(t('swPromoteBadName'));input.focus();return false}
      const taken=[...ctx.model.tokens.values()].some(x=>x.scope===':root'&&x.name===name)||ctx.draft.rows.some(r=>r.selector===':root'&&r.variable===name)
      if(taken){ctx.ui.tell(t('swPromoteExists'));input.focus();return false}
      const rootRow={selector:':root',affected:editable.length,property:name,variable:name,name,label:t('sw'+g.kind),from:'',to:cssVal,created:true}
      const edits=[rootRow]
      const corners=categories.Radius
      for(const {node,props} of editable){
        const list=g.kind==='Radius'&&corners.every(c=>props.includes(c))?['border-radius']:props
        for(const prop of list)edits.push(elementRow(node,prop,t('sw'+g.kind),g.value,`var(${name})`))
      }
      ctx.commit(edits,null,t('swPromote'))
      ctx.selection.flash(editable.map(u=>u.node.el))
      ctx.ui.tell(t('swPromoted').replace('{name}',name).replace('{n}',String(editable.length)))
    }]])
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)dlg.querySelector('.primary').click()}
    input.select()
  }
  for(const kind of Object.keys(categories)){
    const wall=make('section',{},make('strong',{},t('sw'+kind)))
    wall.dataset.kind=kind
    if(kind==='Font')wall.append(div('',t('fontTip')))
    const previous=[]
    const samples=groups.filter(x=>x.kind===kind)
    if(kind==='Size')samples.sort((a,b)=>parseFloat(b.value)-parseFloat(a.value))
    for(const g of samples){
      const check=make('input',{type:'checkbox',checked:selected.has(g.key),ariaLabel:g.name})
      check.onchange=()=>{selected[check.checked?'add':'delete'](g.key);all.checked=items().length===groups.length;refresh()}
      const sample=btn('',()=>ctx.selection.flash(g.uses.keys()))
      const uses=[...g.uses.values()],first=uses[0]
      Object.assign(sample.dataset,{sample:g.name,property:first.props[0],selector:first.selector})
      const names=[...g.names].join(' · ')
      sample.title=uses.map(u=>u.node.name+' '+u.selector).join('\n')
      sample.ariaLabel=check.ariaLabel=names+' '+value(g)+' × '+g.uses.size
      sample.replaceChildren(preview(g),div('sample-label',value(g),make('small',{},String(g.uses.size))))
      if(names)sample.append(make('small',{},names))
      const swatch=div('swatch',check,sample),target=token(g)
      const reason=reasonButton(store,target,pairs.get(g)?.target||target,swatch,state,g.key)
      const editable=uses.filter(({node})=>ctx.nodes.has(node.el))
      if(!g.custom&&kind!=='Shadow'&&editable.length>=2){
        const up=btn(t('swPromote'),()=>promote(g,editable),'variables',false)
        up.dataset.promote=''
        swatch.append(up)
      }
      swatch.append(reason.toggle)
      wall.append(swatch)
      if(state.open?.key===g.key)reason.show(state.open.field,state.open.caret)
      const near=previous.find(x=>similar(x,g))
      if(near){
        if(editable.length){
          const merge=btn(t('swMerge')+' '+value(g)+' → '+value(near),()=>{
            const edits=editable.flatMap(({node,props})=>props.map(k=>elementRow(node,k,t('sw'+kind),g.value,near.value)))
            ctx.commit(edits,null,t('sw'+kind))
          })
          merge.dataset.merge='';wall.append(merge)
        }
      }
      previous.push(g)
    }
    box.append(wall)
  }
  // Values that left the page keep their notes, since a rejected color is often the point of the note.
  if(gone.length){
    const old=make('section',{},make('strong',{},t('whyGone')))
    old.dataset.gone=''
    for(const {target} of gone)old.append(div('swatch',div('gone',preview(target),value(target))),reasonFields(store,target))
    box.append(old)
  }
  const told=store.read(page),whole=group(t('whyPage'),!!(told.why||told.avoid))
  whole.classList.add('page-reason');whole.append(reasonFields(store,page))
  box.querySelector('.swatch-tools').after(whole)
  toggle();refresh();list.append(box)
}
