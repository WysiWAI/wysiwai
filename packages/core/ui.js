import {iconParts} from './icons.js'

export function make(tag,props={},...children){
  const el=document.createElement(tag)
  Object.assign(el,props)
  el.append(...children.filter(x=>x!=null))
  return el
}
export function icon(key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const {line,solid}=iconParts(key)
  const draw=(d,attrs={})=>{
    const path=document.createElementNS(svg.namespaceURI,'path')
    path.setAttribute('d',d)
    for(const [name,value] of Object.entries(attrs))path.setAttribute(name,value)
    svg.append(path)
  }
  if(line)draw(line)
  if(solid)draw(solid,{fill:'currentColor',stroke:'none'})
  return svg
}
export const btn=(name,onclick,key,text=true)=>make('button',{
  type:'button',title:name,ariaLabel:name,onclick
},key?icon(key):null,text?name:null)
export const group=(name,open=true)=>make('details',{open},make('summary',{},name,icon('down')))
export function options(name,items,current,change){
  const select=make('select',{ariaLabel:name,title:name,onchange:()=>change(select.value)})
  for(const item of items){
    const option=make('option',{value:item.value},item.name || item.value)
    if(item.font)option.style.fontFamily=item.font
    select.append(option)
  }
  select.value=current
  return select
}
export const div=(className,...children)=>make('div',{className},...children)
const captured=new WeakSet()
export const tracking=root=>captured.has(root)
export function track(e,move,done){
  e.preventDefault()
  const target=e.currentTarget
  target.setPointerCapture(e.pointerId)
  const root=target.getRootNode()
  captured.add(root)
  function up(ev){
    captured.delete(root)
    target.removeEventListener('pointermove',move)
    target.removeEventListener('lostpointercapture',up)
    done?.(ev)
  }
  target.addEventListener('pointermove',move)
  target.addEventListener('lostpointercapture',up)
}
