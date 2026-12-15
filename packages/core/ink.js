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
  const m=/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(value)
  if(!m||m[4]==='0')return
  const channels=m.slice(1,4).map(Number)
  if(m[4])channels.push(Math.round(Number(m[4])*255))
  return '#'+channels.map(n=>n.toString(16).padStart(2,'0')).join('')
}
