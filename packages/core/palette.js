import {div,btn} from './ui.js'
import {trText as t} from './locales/index.js'
function colors(el){
  const style=el.ownerDocument.defaultView.getComputedStyle(el)
  return [style.backgroundColor,style.color,style.borderTopColor,style.fill].flatMap(value=>{
    const m=/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(value)
    if(!m||m[4]==='0')return []
    return ['#'+m.slice(1,4).map(x=>Number(x).toString(16).padStart(2,'0')).join('')]
  })
}
export function palette(ctx){
  if(ctx.palette)return ctx.palette
  const set=new Set()
  let examined=0
  for(const el of ctx.nodes.keys()){
    if(++examined>160)break
    for(const color of colors(el))set.add(color)
    if(set.size>=14)break
  }
  return ctx.palette=[...set].slice(0,14)
}
export function light(ctx,el){
  const nearby=[...colors(el),...colors(el.parentElement||el),...palette(ctx)]
  const vivid=nearby.find(color=>{
    const c=color.slice(1).match(/../g).map(x=>parseInt(x,16))
    return Math.max(...c)-Math.min(...c)>26
  })
  return vivid||nearby[0]||'#888888'
}
export function swatches(ctx,change){
  const strip=div('swatches')
  strip.ariaLabel=strip.title=t('palette')
  for(const color of palette(ctx)){
    const b=btn(color,()=>change(color),null,false)
    b.style.backgroundColor=color
    strip.append(b)
  }
  return strip
}
