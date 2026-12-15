import {swatches,light} from '../palette.js'
import {make,div,btn,options} from '../ui.js'
import {elementRow} from '../apply.js'
import {selector} from '../recognize/layers.js'
import {variableRow} from '../variables.js'
import {numeric,scrub} from '../fields.js'
import {trText as t} from '../locales/index.js'
import {surface,types,parse,property,rules,presets,fresh} from './model.js'

function clipped(el,list){
  const margin=Math.max(0,...list.filter(f=>f.on).map(f=>Math.max(Math.abs(f.x),Math.abs(f.y))+f.soft+f.spread))
  const r=el.getBoundingClientRect()
  for(let p=el.parentElement;p&&p!==el.ownerDocument.body;p=p.parentElement){
    const cs=p.ownerDocument.defaultView.getComputedStyle(p)
    if(cs.overflow==='visible')continue
    const a=p.getBoundingClientRect()
    if(Math.min(r.x-a.x,a.right-r.right,r.y-a.y,a.bottom-r.bottom)<margin)return true
  }
  return false
}
export function effects(ctx,node,section){
  const {el}=node
  const {mode,cs,placement}=surface(el,ctx.config)
  const panel=section(t('effects'))
  const key=selector(el)
  const row=ctx.draft.rows.find(r=>r.selector===key&&r.property==='effects')
  const source=mode!=='image'&&ctx.model.get(el,property(mode))
  const token=source&&CSS.supports(property(mode),source.base)&&!source.base.includes('var(')&&source
  const shared=token&&ctx.draft.rows.find(r=>r.variable===token.name&&r.selector===token.scope)
  const old=row?JSON.parse(row.to):shared?.effectParts
  const list=old?.list||parse(cs,mode)
  if(!list){panel.append(make('small',{},t('unsupportedFx')));return}
  const base=JSON.stringify({mode,list})
  const choices=types.filter(type=>mode==='box'||!type.startsWith('inner'))
  const toolbar=div('presets')
  const scope=token&&token.uses.size>1?options(t('fxScope'),[
    {value:'one',name:t('only')},{value:'all',name:t('together').replace('{n}',token.uses.size)}
  ],shared&&!row?'all':'one',()=>{}):null
  function apply(next,preset,preview=false){
    const data={mode,list:next,preset}
    const values=rules(data,cs)
    const edit=elementRow(node,'effects',t('fxLabel'),base,JSON.stringify(data))
    const local={...edit,tag:el.localName,styleValues:values,layer:placement}
    let edits=[local]
    if(scope?.value==='all'){
      if(next.some(f=>['blur','backdrop'].includes(f.type)))return ctx.ui.tell(t('localBlur'))
      const variable=variableRow(token,values[property(mode)])
      edits=[{...variable,effectParts:data}, {...local,to:null}]
    }
    if(preview)return ctx.tryEdits(edits)
    ctx.commit(edits)
    if(next.some(f=>f.on&&f.alpha>60&&(f.type==='innerGlow'||mode==='text'&&f.type==='glow')))ctx.ui.tell(t('strongFx'))
    else if(clipped(el,next))ctx.ui.tell(t('clipped'))
  }
  for(const [key,items] of Object.entries(presets)){
    const b=btn(t(key),()=>apply(items.map(f=>f.type==='glow'?{...f,color:light(ctx,el)}:f),key))
    b.dataset.preset=key
    toolbar.append(b)
  }
  panel.append(toolbar)
  if(scope)panel.append(div('actions',make('small',{},t('uses').replace('{n}',token.uses.size)),scope))
  function move(i,delta){
    const next=list.slice()
    next.splice(i+delta,0,...next.splice(i,1))
    apply(next)
  }
  list.forEach((f,i)=>{
    const update=(patch,preview=false)=>apply(list.map((item,j)=>j===i?{...item,...patch}:item),undefined,preview)
    const enabled=make('input',{type:'checkbox',checked:f.on,title:t('toggleFx'),ariaLabel:t('toggleFx'),onchange:()=>update({on:enabled.checked})})
    const up=btn(t('upFx'),()=>move(i,-1))
    const down=btn(t('downFx'),()=>move(i,1))
    const remove=btn(t('deleteFx'),()=>apply(list.filter((_,j)=>j!==i)))
    up.textContent='↑'
    down.textContent='↓'
    remove.textContent='×'
    up.disabled=!i
    down.disabled=i===list.length-1
    const controls=div('fx-actions',enabled,make('strong',{},t(f.type)),up,down,remove)
    const body=div('fx-body')
    const group=make('details',{className:'fx',open:true},make('summary',{},controls),body)
    panel.append(group)
    function field(name,k,min,max){
      const label=t(name)
      const box=numeric(label,f[k],v=>update({[k]:v}),{...(min!=null?{min}:{}),...(max!=null?{max}:{})})
      const grip=make('span',{},label)
      scrub(grip,box,v=>update({[k]:v},true),v=>update({[k]:Number(v)}))
      box.oninput=()=>{if(box.value&&box.checkValidity())update({[k]:Number(box.value)},true)}
      body.append(div('fx-number',grip,box))
    }
    if(f.type==='blur'||f.type==='backdrop')field('sizeFx','soft',0)
    else{
      const color=make('input',{type:'color',value:f.color,ariaLabel:t('colorFx')})
      color.oninput=()=>update({color:color.value},true)
      color.onchange=()=>update({color:color.value})
      body.append(make('label',{},t('colorFx'),color),swatches(ctx,color=>update({color}),true))
      field('alphaFx','alpha',0,100)
      if(f.type==='glow'||f.type==='innerGlow')field('sizeFx','soft',0)
      else{
        field('offsetX','x')
        field('offsetY','y')
        field('softFx','soft',0)
        if(mode==='box')field('spreadFx','spread')
      }
    }
  })
  const type=options(t('typeFx'),choices.map(value=>({value,name:t(value)})),choices[0],()=>{})
  const add=btn(t('addFx'),()=>apply([...list,{...fresh(type.value),...(/glow/i.test(type.value)?{color:light(ctx,el)}:{})}]))
  add.textContent='＋'
  panel.append(div('actions',type,add))
}
