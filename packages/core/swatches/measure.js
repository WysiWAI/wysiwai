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
  for(const [el,node] of ctx.nodes){
    const style=css(el)
    if(!el.getClientRects().length||style.visibility==='hidden')continue
    const text=[...el.childNodes].some(n=>n.nodeType===3&&n.data.trim())||
      el.matches('input,textarea,select')&&!!(el.value||el.placeholder)
    for(const [kind,props] of Object.entries(categories))for(const property of props){
      if(!text&&['color','font-size','font-family','text-shadow'].includes(property))continue
      const value=style.getPropertyValue(property)
      if(!value||['none','normal','rgba(0, 0, 0, 0)'].includes(value))continue
      if(kind==='Color'&&property.startsWith('border')&&style.getPropertyValue(property.replace('color','width'))==='0px')continue
      if(['Space','Radius'].includes(kind)&&value==='0px')continue
      const key=kind+':'+value
      if(!groups.has(key))groups.set(key,{kind,value,key,uses:new Map(),names:new Set()})
      const g=groups.get(key)
      const source=ctx.model.get(el,property)||ctx.model.get(el,kind==='Radius'?'border-radius':property.split('-')[0])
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
    g.name=name;used.add(name)
  }
  return out
}
export function similar(a,b){
  if(a.kind!==b.kind)return false
  if(a.kind==='Size')return Math.abs(parseFloat(a.value)-parseFloat(b.value))<=1
  if(a.kind!=='Color'||![a,b].every(g=>g.value.startsWith('rgb(')))return false
  const channels=g=>g.value.match(/\d+/g).map(Number)
  const other=channels(b)
  return Math.hypot(...channels(a).map((v,i)=>v-other[i]))<=8
}
