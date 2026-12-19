import {painted,paper,textInk} from '../ink.js'
import {trText as t} from '../locales/index.js'
import {selector} from '../recognize/layers.js'
import {css} from '../apply.js'
const sides=['top','bottom','left','right']
export const categories={
  Color:['color','background-color',...sides.map(k=>'border-'+k+'-color')],
  Font:['font-family'],Size:['font-size'],
  Space:['row-gap','column-gap',...sides.flatMap(s=>['padding-'+s,'margin-'+s])],
  Radius:['top-left','top-right','bottom-left','bottom-right'].map(k=>'border-'+k+'-radius'),
  Shadow:['box-shadow','text-shadow']
}
export function measure(ctx){
  const groups=new Map(),used=new Set()
  const page=paper(ctx.doc)
  const nodes=new Map(ctx.nodes)
  if(page)nodes.set(page,{el:page,name:t('pageBackground')})
  for(const [el,node] of nodes){
    const style=css(el)
    if(el!==page&&(!el.getClientRects().length||style.visibility!=='visible'||style.opacity==='0'))continue
    const text=textInk(el)
    for(const [kind,props] of Object.entries(categories))for(const property of props){
      if(el===page&&property!=='background-color')continue
      if(!text&&['color','font-size','font-family','text-shadow'].includes(property))continue
      const value=style.getPropertyValue(property)
      if(!value||['none','normal','rgba(0, 0, 0, 0)'].includes(value))continue
      if(kind==='Color'&&!painted(style,property,text))continue
      if(['Space','Radius'].includes(kind)&&value==='0px')continue
      const key=kind+':'+value
      if(!groups.has(key))groups.set(key,{kind,value,key,uses:new Map(),names:new Set()})
      const g=groups.get(key)
      const source=ctx.model.get(el,property)||ctx.model.get(el,kind==='Radius'?'border-radius':property.split('-')[0])
      if(el===page)g.names.add(t('pageBackground'))
      if(source?.name)g.names.add(source.name)
      if(!g.uses.has(el))g.uses.set(el,{node,selector:selector(el),props:[],weight:style.fontWeight})
      g.uses.get(el).props.push(property)
    }
  }
  const out=[...groups.values()]
  for(const [i,g] of out.entries()){
    const original=[...g.names].find(n=>/^--[\w-]+$/.test(n)&&!used.has(n))
    let name=original||`--${g.kind.toLowerCase()}-${i+1}`
    while(used.has(name))name+='-copy'
    g.name=name;g.custom=!!original;used.add(name)
  }
  return out
}
export function similar(a,b){
  if(a.kind!==b.kind)return false
  if(a.kind==='Size')return Math.abs(parseFloat(a.value)-parseFloat(b.value))<=1
  if(a.kind!=='Color')return false
  const parse=v=>{
    const m=/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(v)
    if(!m)return null
    const alpha=m[4]?(m[4].endsWith('%')?parseFloat(m[4])/100:Number(m[4])):1
    return [...m.slice(1,4).map(Number),alpha*255]
  }
  const ca=parse(a.value),cb=parse(b.value)
  if(!ca||!cb||Math.abs(ca[3]-cb[3])>12)return false
  return Math.hypot(...ca.slice(0,3).map((v,i)=>v-cb[i]))<=8
}
