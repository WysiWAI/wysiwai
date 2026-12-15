import {div,btn} from './ui.js'
import {trText as t} from './locales/index.js'
import {hex,textInk,paper,painted} from './ink.js'
const props=['background-color','color',...['top','bottom','left','right'].map(s=>'border-'+s+'-color')]
function colors(el){
  const style=el.ownerDocument.defaultView.getComputedStyle(el)
  if(!el.getClientRects().length||style.visibility!=='visible'||style.opacity==='0')return []
  const text=textInk(el)
  return props.filter(k=>painted(style,k,text)).map(k=>hex(style.getPropertyValue(k))).filter(Boolean)
}
function background(ctx){
  const el=paper(ctx.doc)
  return el&&hex(ctx.doc.defaultView.getComputedStyle(el).backgroundColor)
}
export function palette(ctx){
  if(ctx.palette)return ctx.palette
  const page=background(ctx)
  const set=new Set(page?[page]:[])
  let examined=0
  for(const el of ctx.nodes.keys()){
    if(++examined>160)break
    for(const color of colors(el))set.add(color)
    if(set.size>=14)break
  }
  return ctx.palette=[...set].slice(0,14)
}
export function light(ctx,el){
  const nearby=[...colors(el),...colors(el.parentElement||el),...palette(ctx)].map(v=>v.slice(0,7))
  const vivid=nearby.find(color=>{
    const c=color.slice(1).match(/../g).map(x=>parseInt(x,16))
    return Math.max(...c)-Math.min(...c)>26
  })
  return vivid||nearby[0]||'#888888'
}
export function swatches(ctx,change,opaque=false){
  const strip=div('palette')
  strip.ariaLabel=strip.title=t('palette')
  const page=background(ctx)
  for(const color of palette(ctx)){
    const label=(color===page?t('pageBackground')+' · ':'')+color.toUpperCase()
    const b=btn(label,()=>change(opaque?color.slice(0,7):color),null,false)
    b.style.backgroundColor=color
    strip.append(b)
  }
  strip.hidden=!strip.childElementCount
  return strip
}
