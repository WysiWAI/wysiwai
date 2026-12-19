export function textInk(el){
  return [...el.childNodes].some(n=>n.nodeType===3&&n.data.trim())||
    el.matches('input,textarea,select')&&!!(el.value||el.placeholder)
}
export function paper(doc){
  for(const el of [doc.body,doc.documentElement]){
    const style=doc.defaultView.getComputedStyle(el)
    if(style.backgroundColor!=='rgba(0, 0, 0, 0)'&&style.visibility==='visible'&&style.opacity!=='0')return el
  }
}
export function painted(style,property,text){
  if(property==='color')return text&&style.webkitTextFillColor!=='rgba(0, 0, 0, 0)'
  if(property.startsWith('border-'))return parseFloat(style.getPropertyValue(property.replace('color','width')))>0
  return true
}
export function hex(value){
  const m=/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(value)
  if(!m)return
  const alpha=m[4]?(m[4].endsWith('%')?parseFloat(m[4])/100:Number(m[4])):1
  if(alpha===0)return
  const channels=m.slice(1,4).map(n=>Math.round(Number(n)))
  if(alpha<1)channels.push(Math.round(alpha*255))
  return '#'+channels.map(n=>Math.max(0,Math.min(255,n)).toString(16).padStart(2,'0')).join('')
}
