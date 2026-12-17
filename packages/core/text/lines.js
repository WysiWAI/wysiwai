// Text that breaks with <br> is edited as one piece, one line of the box for each line on the page.
// Nothing here touches the page until a setter runs, so the file writer can share the same rules.
const mark='data-wysiwai-lines'
const spaces=/[ \t\n\r\f]+/g
const wide=/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/
const added=new WeakSet()
const rendered=new WeakMap()
const changed=new WeakSet()
export const hasEdit=node=>changed.has(node)

export const own=el=>[...el.childNodes].filter(n=>!added.has(n))
export const tidy=list=>list.map(s=>s.replace(spaces,' ').replace(/^ | $/g,'')).join('\n').replace(/\n+$/,'')
// Chinese and Japanese run on. Words in other scripts need a space where the break was.
export const glue=(a,b)=>wide.test(a)||wide.test(b)?'':' '
// Blank lines separate paragraphs, so they stay.
export const flow=text=>text.replace(/([^\n])\n(?=([^\n]))/g,(_,a,b)=>a+glue(a,b))
// Takes words and breaks in page order. Answers what each break turns into, or null to keep it.
export function joins(tokens){
  const list=tokens.filter(t=>t.br||t.text.trim())
  return list.flatMap((t,i)=>{
    if(!t.br)return []
    const a=list[i-1]?.text?.trim(),b=list[i+1]?.text?.trim()
    return [a&&b?glue(a.at(-1),b[0]):null]
  })
}

function split(el){
  const segments=[[]],breaks=[]
  for(const n of own(el)){
    if(n.nodeType===3)segments.at(-1).push(n)
    else if(n.localName==='br'){breaks.push(n);segments.push([])}
    else if(n.nodeType!==8)return
  }
  const words=segments.flat()
  return words.some(n=>n.data.trim())||el.hasAttribute(mark)?{segments,breaks,words}:undefined
}
const collapses=el=>/^(normal|nowrap)$/.test(el.ownerDocument.defaultView.getComputedStyle(el).whiteSpace)
export function linesOf(el,swap=n=>n.data){
  const current=rendered.get(el)
  if(current&&current.nodes.every(([n,data])=>n.parentNode===el&&n.data===data))return current.part
  const found=split(el)
  if(!found)return
  const {segments,breaks,words}=found
  if(el.hasAttribute(mark))return {value:words[0].data,node:words[0]}
  if(!breaks.length&&!words.some(n=>/\n/.test(n.data))||!collapses(el))return
  return {value:tidy(segments.map(s=>s.map(swap).join(''))),node:words.find(n=>n.data.trim()),segments}
}
export function setData(node,value,undo){
  const before=node.data
  if(before===value)return
  changed.add(node)
  undo.push(()=>changed.delete(node))
  undo.push(()=>{if(node.data===value)node.data=before})
  node.data=value
}
export function setLines(el,value,undo,set){
  const found=split(el)
  if(!found)return false
  const {segments,breaks,words}=found,lines=value.split('\n')
  // Keep the original field identity even when the last break or last word disappears.
  function remember(part){
    rendered.set(el,{part,nodes:words.map(n=>[n,n.data])})
    undo.push(()=>rendered.delete(el))
    return true
  }
  if(lines.length<segments.length&&segments.slice(lines.length).every(s=>s.every(n=>!n.data.trim())))while(lines.length<segments.length)lines.push('')
  if(lines.length===segments.length&&lines.every((line,i)=>!line||segments[i].length)){
    segments.forEach((s,i)=>s.forEach((n,k)=>setData(n,k?'':lines[i],undo)))
    return remember({value,node:words[0],segments})
  }
  words.forEach((n,i)=>setData(n,i?'':value,undo))
  el.setAttribute(mark,'')
  undo.push(()=>el.removeAttribute(mark))
  for(const br of breaks)set(br,'display','none')
  if(lines.length>1)set(el,'white-space','pre-line')
  return remember({value,node:words[0]})
}
function tokens(el){
  const list=[],walk=n=>{
    if(added.has(n))return
    if(n.nodeType===3)list.push({text:n.data})
    else if(n.localName==='br')list.push({br:n})
    else n.childNodes.forEach(walk)
  }
  el.childNodes.forEach(walk)
  return list
}
export const loose=el=>joins(tokens(el)).some(j=>j!==null)
export function setFlow(el,undo,set){
  const list=tokens(el),breaks=list.filter(t=>t.br),found=joins(list)
  breaks.forEach(({br},i)=>{
    if(found[i]===null)return
    set(br,'display','none')
    if(!found[i])return
    const space=el.ownerDocument.createTextNode(found[i])
    added.add(space)
    br.before(space)
    undo.push(()=>space.remove())
  })
  return breaks.length>0
}
