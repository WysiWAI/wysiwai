export function make(tag,props={},...children){
  const el=document.createElement(tag)
  Object.assign(el,props)
  el.append(...children.filter(x=>x!=null))
  return el
}
const paths={
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  gear:'M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8zM13 15h4v4h-4z',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',
  undo:'M8 4 3 9l5 5M3 9h11a6 6 0 0 1 0 12h-2',
  redo:'M16 4l5 5-5 5m5-5H10a6 6 0 0 0 0 12h2',
  box:'M4 4h16v16H4zM4 9h16M9 9v11',
  image:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 8h1v1h-1z',
  text:'M4 8V5h16v3M12 5v14m-4 0h8',
  button:'M4 6h16q2 0 2 2v8q0 2-2 2H4q-2 0-2-2V8q0-2 2-2M9 12h6',
  left:'M3 4h18v16H3zM9 4v16',
  right:'M3 4h18v16H3zM15 4v16',
  down:'m7 10 5 5 5-5',
  next:'m10 7 5 5-5 5',
  export:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  preview:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  mark:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6m-3-3h6',
  cursor:'M5 4l5 16 3-7 7-3z',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  reset:'M4 5v6h6M4 11a8 8 0 1 1 2 7'
}
export function icon(key){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  const path=document.createElementNS(svg.namespaceURI,'path')
  path.setAttribute('d',paths[key])
  svg.append(path)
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
export function track(e,move,done){
  e.preventDefault()
  const target=e.currentTarget
  target.setPointerCapture(e.pointerId)
  function up(ev){
    target.removeEventListener('pointermove',move)
    target.removeEventListener('lostpointercapture',up)
    done?.(ev)
  }
  target.addEventListener('pointermove',move)
  target.addEventListener('lostpointercapture',up)
}
