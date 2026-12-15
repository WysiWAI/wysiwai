import {make,div,btn} from '../ui.js'
import {trText as t} from '../locales/index.js'
import {download} from '../export.js'
import {elementRow} from '../apply.js'
import {measure,categories,similar} from './measure.js'
import {design,tokens,reconcile} from './design.js'
export function room(ctx,list){
  const groups=measure(ctx),box=div('swatches'),diff=div('comparison')
  const state=ctx.swatches??={selected:new Set(),original:''}
  const {selected}=state
  const items=()=>groups.filter(g=>selected.has(g.key))
  let result
  function refresh(){result=reconcile(diff,state.original,design(items()))}
  function save(css){
    if(!items().length)return ctx.ui.tell(t('swChoose'))
    if(css)download('tokens.css',tokens(items()),'text/css')
    else download('DESIGN.md',result(),'text/markdown')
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
  box.append(div('swatch-actions',make('label',{},all,t('swAll')),btn('tokens.css',()=>save(true)),btn('DESIGN.md',()=>save(false))),make('label',{},t('swImport'),file),diff)
  for(const kind of Object.keys(categories)){
    const wall=make('section',{},make('strong',{},t('sw'+kind)))
    if(kind==='Font')wall.append(div('',t('fontTip')))
    const previous=[]
    for(const g of groups.filter(x=>x.kind===kind)){
      const check=make('input',{type:'checkbox',checked:selected.has(g.key),ariaLabel:g.name})
      check.onchange=()=>{selected[check.checked?'add':'delete'](g.key);all.checked=items().length===groups.length;refresh()}
      const sample=btn('',()=>ctx.selection.flash(g.uses.keys()))
      const uses=[...g.uses.values()],first=uses[0]
      Object.assign(sample.dataset,{sample:g.name,property:first.props[0],selector:first.selector})
      const names=[...new Set([g.name,...g.names])].join(' · ')
      sample.title=uses.map(u=>u.node.name+' '+u.selector).join('\n')
      sample.ariaLabel=names+' '+g.value
      const chip=make('i')
      if(kind==='Color')chip.style.background=g.value
      sample.replaceChildren(div('',chip,names+' × '+g.uses.size),div('',g.value),make('small',{},first.node.name))
      wall.append(div('swatch',check,sample))
      const near=previous.find(x=>similar(x,g))
      if(near){
        const merge=btn(t('swMerge')+' '+g.value+' → '+near.value,()=>{
          const edits=uses.flatMap(({node,props})=>props.map(k=>elementRow(node,k,t('sw'+kind),g.value,near.value)))
          ctx.commit(edits,null,t('sw'+kind))
        })
        merge.dataset.merge='';wall.append(merge)
      }
      previous.push(g)
    }
    box.append(wall)
  }
  refresh();list.append(box)
}
