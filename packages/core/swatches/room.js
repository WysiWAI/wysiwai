import {make,div,btn} from '../ui.js'
import {trText as t} from '../locales/index.js'
import {download} from '../export.js'
import {elementRow} from '../apply.js'
import {measure,categories,similar} from './measure.js'
import {design,tokens,reconcile} from './design.js'
function value(g){
  if(g.kind==='Shadow')return g.value.replace(/rgba?\([^)]+\)/g,v=>value({kind:'Color',value:v}))
  if(g.kind!=='Color'||!/^rgba?\(/.test(g.value))return g.value
  const channels=g.value.match(/[\d.]+/g).map(Number)
  if(channels.length===4)channels[3]=Math.round(channels[3]*255)
  return '#'+channels.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()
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
      wall.append(div('swatch',check,sample))
      const near=previous.find(x=>similar(x,g))
      if(near){
        const merge=btn(t('swMerge')+' '+value(g)+' → '+value(near),()=>{
          const edits=uses.flatMap(({node,props})=>props.map(k=>elementRow(node,k,t('sw'+kind),g.value,near.value)))
          ctx.commit(edits,null,t('sw'+kind))
        })
        merge.dataset.merge='';wall.append(merge)
      }
      previous.push(g)
    }
    box.append(wall)
  }
  toggle();refresh();list.append(box)
}
