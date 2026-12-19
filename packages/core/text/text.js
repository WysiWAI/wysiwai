import {make,div,btn,options} from '../ui.js'
import {hasEdit,own,linesOf,setLines,setData,setFlow,flow,loose} from './lines.js'
import {elementRow} from '../apply.js'
import {resolve} from '../recognize/layers.js'
import {trText as t} from '../locales/index.js'

export function fragments(el,nodes){
  if(el.matches('picture'))el=el.querySelector('img')||el
  if(el.matches('img'))return [{key:'alt',value:el.getAttribute('alt')||''}]
  if(el.matches('textarea,input'))return [{key:'placeholder',value:el.getAttribute('placeholder')||''}]
  const lines=linesOf(el)
  if(lines)return [{key:'text.lines',...lines}]
  const parts=[]
  // Inline markup may have been folded into the selected layer by recognition.
  function visit(parent,path){
    own(parent).forEach((n,i)=>{
      if(n.nodeType===3&&(n.data.trim()||hasEdit(n)))parts.push({key:path+i,value:n.data,node:n})
      else if(n.nodeType===1&&!nodes?.has(n)&&n.matches('span,em,strong,b,i,u,s,small,mark,sub,sup,code,a')&&
        n.getClientRects().length&&n.ownerDocument.defaultView.getComputedStyle(n).visibility==='visible')visit(n,path+i+'.')
    })
  }
  visit(el,'text.')
  return parts
}
function textNode(el,key){
  if(!/^text\.\d+(?:\.\d+)*$/.test(key))return
  return key.slice(5).split('.').reduce((node,i)=>node&&own(node)[Number(i)],el)
}
export function setFragment(el,key,value,undo,set){
  if(key==='alt'&&el.matches('picture'))el=el.querySelector('img')||el
  if(key==='text.lines')return setLines(el,value,undo,set)
  if(key==='text.breaks')return setFlow(el,undo,set)
  const node=textNode(el,key)
  if(node?.nodeType===3){
    if(value.includes('\n')&&!node.data.includes('\n'))set(node.parentElement,'white-space','pre-wrap')
    setData(node,value,undo)
    return true
  }
  if(!['placeholder','alt'].includes(key))return false
  const old=el.getAttribute(key)
  undo.push(()=>old===null?el.removeAttribute(key):el.setAttribute(key,old))
  el.setAttribute(key,value)
  return true
}
function repeats(ctx,part){
  const key=p=>p.key.split('.')[0]+'|'+p.value
  if(!ctx.contentIndex){
    const index=new Map()
    for(const node of ctx.nodes.values()){
      for(const other of fragments(node.el,ctx.nodes)){
        const id=key(other)
        if(!index.has(id))index.set(id,[])
        index.get(id).push([node,other])
      }
    }
    ctx.contentIndex=index
  }
  return ctx.contentIndex.get(key(part))||[]
}
const rect=el=>el.getBoundingClientRect()
// How far this text is cut off, out of its parent or on top of a neighbour, in pixels.
function trouble(el){
  const a=rect(el),parent=el.parentElement
  const found={wide:el.clientWidth&&el.scrollWidth-el.clientWidth,tall:el.clientWidth&&el.scrollHeight-el.clientHeight,out:0,over:0}
  if(!parent)return found
  const r=rect(parent)
  found.out=Math.max(0,a.right-r.right,r.left-a.left)
  for(const sib of parent.children){
    if(sib===el||!sib.textContent.trim())continue
    const b=rect(sib),across=Math.min(a.right,b.right)-Math.max(a.left,b.left),down=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
    if(across>1)found.over=Math.max(found.over,down)
  }
  return found
}
export function editor(ctx){
  let active
  const counts=new Map()
  // Older drafts kept one edit for each side of a break. They fold into the single edit that replaces them.
  function rows(node,part,value){
    const row={...elementRow(node,part.key,t('content'),part.value,value),kind:'content',tag:node.el.localName}
    if(part.key!=='text.lines')return [row]
    const old=ctx.draft.rows.filter(r=>r.selector===row.selector&&/^text\.\d+$/.test(r.property))
    if(!old.length)return [row]
    const first=new Map(old.map(r=>[own(node.el)[Number(r.property.slice(5))],r.from]))
    return [...old.map(r=>({...r,to:null})),{...row,from:linesOf(node.el,n=>first.get(n)??n.data).value}]
  }
  // What it takes for the words to follow the width of their box. Empty when nothing holds them.
  function unbreak(node){
    if(!node?.text||node.virtual)return []
    const [part]=fragments(node.el,ctx.nodes)
    if(part?.key==='text.lines'){
      const value=flow(part.value)
      return value===part.value?[]:rows(node,part,value)
    }
    return flowing(node)||!loose(node.el)?[]:[{...elementRow(node,'text.breaks',t('breaks'),'<br>','—'),kind:'content',tag:node.el.localName}]
  }
  const flowing=node=>ctx.draft.rows.find(r=>r.property==='text.breaks'&&resolve(ctx.doc,r.selector)===node.el)
  function commit(targets,value){
    const edits=targets.filter(([,part])=>part.value!==value).flatMap(([node,part])=>rows(node,part,value))
    for(const r of edits)counts.delete(r.selector)
    if(!edits.length)return
    const before=targets.map(([node])=>trouble(node.el))
    ctx.commit(edits)
    // Tight headings spill a little by design, so only a spill that grows is worth a word.
    if(targets.some(([node],i)=>Object.entries(trouble(node.el)).some(([k,v])=>v>Math.max(0,before[i][k])+1)))ctx.ui.tell(t('overflow'))
  }
  function preview(targets,value){
    ctx.tryEdits(targets.filter(([,part])=>part.value!==value).flatMap(([node,part])=>rows(node,part,value)))
  }
  function bindings(input,accept,cancel){
    let composing=false
    input.addEventListener('compositionstart',()=>composing=true)
    input.addEventListener('compositionend',()=>composing=false)
    input.onkeydown=e=>{
      if(composing||e.isComposing||e.keyCode===229)return
      if(e.key==='Escape'){e.preventDefault();cancel()}
      if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();accept()}
    }
    input.onpaste=e=>{
      e.preventDefault()
      input.setRangeText(e.clipboardData.getData('text/plain'),input.selectionStart,input.selectionEnd,'end')
      input.dispatchEvent(new Event('input'))
    }
    input.onblur=accept
  }
  function panel(container,node){
    const el=node.el
    const parts=fragments(el,ctx.nodes)
    const single=parts.length===1&&parts[0].node?.parentElement===el&&Array.from(parts[0].value).length===1
    const children=[...(single&&el.parentElement?el.parentElement:el).children]
    if(children.length>2&&children.every(c=>Array.from(c.textContent.trim()).length===1)){
      container.append(make('small',{},t('pieces').replace('{n}',children.length)))
    }
    parts.forEach((part,i)=>{
      const name=t('content')+(i?' '+(i+1):'')
      const input=make('textarea',{value:part.value,ariaLabel:name,rows:2})
      const label=part.key==='alt'?t('alt'):part.key==='placeholder'?t('placeholder'):name
      const block=div('copy-field',label,input)
      const all=part.value?repeats(ctx,part):[]
      let scope='one'
      if(all.length>1)block.append(options(t('textScope'),[
        {name:t('only'),value:'one'},{name:t('together').replace('{n}',all.length),value:'all'}
      ],scope,v=>scope=v),make('small',{},t('uses').replace('{n}',all.length)))
      const targets=()=>scope==='all'?all:[[node,part]]
      input.oninput=()=>preview(targets(),input.value)
      let handling=false
      input.addEventListener('focus',()=>{handling=false})
      bindings(input,()=>{
        if(handling)return
        handling=true
        // Drop the preview first, so the commit measures and diffs against the page as it was.
        ctx.tryEdits([])
        if(input.value!==part.value)commit(targets(),input.value)
        input.blur()
      },()=>{handling=true;input.value=part.value;ctx.tryEdits([]);input.blur()})
      container.append(block)
    })
    const loosen=unbreak(node),held=flowing(node)
    if(loosen.length)container.append(div('actions',btn(t('unbreak'),()=>ctx.commit(loosen,null,t('unbreak')))))
    else if(held)container.append(div('actions',btn(t('rebreak'),()=>ctx.commit([{...held,to:null}],null,t('rebreak')))))
  }
  function begin(node,event){
    if(!node||node.virtual||!ctx.layers.allowed(node))return false
    const doc=ctx.doc
    const caret=event&&doc.caretPositionFromPoint?.(event.clientX,event.clientY)
    const el=node.el
    const parts=fragments(el,ctx.nodes)
    const part=parts.find(p=>p.node&&p.node===caret?.offsetNode)||parts[0]
    if(!part?.node)return false
    active?.blur()
    ctx.pick(node)
    const input=make('textarea',{ariaLabel:t('inline'),value:part.value})
    input.dataset.inline=''
    const cs=doc.defaultView.getComputedStyle(el)
    const frame=rect(ctx.ui.frame)
    const scale=frame.width/doc.defaultView.innerWidth
    const range=doc.createRange()
    range.selectNodeContents(part.segments?el:part.node)
    const r=range.getBoundingClientRect()
    Object.assign(input.style,{left:frame.left+r.left*scale-4+'px',top:frame.top+r.top*scale-4+'px',
      width:Math.max(110,r.width*scale+20)+'px',height:Math.max(38,r.height*scale+18)+'px',
      fontFamily:cs.fontFamily,fontWeight:cs.fontWeight,fontSize:Math.max(12,parseFloat(cs.fontSize)*scale)+'px'})
    active=input
    function finish(save){
      if(active!==input)return
      active=null
      input.remove()
      if(save)commit([[node,part]],input.value)
      ctx.ui.frame.focus()
    }
    bindings(input,()=>finish(true),()=>finish(false))
    ctx.ui.app.append(input)
    input.focus()
    const index=place(part,caret)
    input.setSelectionRange(index,index)
    return true
  }
  // Where a click on the page lands in the box, counting the lines above it.
  function place(part,caret){
    const line=part.segments?.findIndex(s=>s.includes(caret?.offsetNode))??-1
    if(line<0)return caret?.offsetNode===part.node?caret.offset:part.value.length
    const list=part.value.split('\n'),near=caret.offsetNode.data.slice(0,caret.offset).replace(/\s+/g,' ').trimStart().length
    return list.slice(0,line).join('\n').length+(line?1:0)+Math.min(near,list[line]?.length||0)
  }
  // Only a node that holds an edit and lost it counts as page code at work.
  function lost(row,el,node){
    if(row.kind!=='content')return false
    const target=resolve(ctx.doc,row.selector)
    if(!target||!target.contains(node))return false
    if(row.property==='text.lines')return linesOf(target)?.value!==row.to
    return textNode(target,row.property)===node&&node.data!==row.to
  }
  function observe(records){
    for(const r of records){
      if(r.type!=='characterData')continue
      const el=r.target.parentElement
      const row=ctx.draft.rows.find(x=>lost(x,el,r.target))
      if(!row)continue
      const prev=counts.get(row.selector)||[]
      const times=prev.filter(time=>performance.now()-time<2000)
      times.push(performance.now())
      counts.set(row.selector,times)
    }
  }
  function controlled(row){
    if(row.kind!=='content'||counts.get(row.selector)?.length<4||!counts.has(row.selector))return false
    ctx.ui.tell(t('controlled'))
    return true
  }
  return {panel,begin,observe,controlled,unbreak,dispose(){active?.remove();active=null}}
}
