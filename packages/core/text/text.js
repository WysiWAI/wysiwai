import {make,div,options} from '../ui.js'
import {elementRow} from '../apply.js'
import {resolve} from '../recognize/layers.js'
import {trText as t} from '../locales/index.js'

export function fragments(el){
  if(el.matches('picture'))el=el.querySelector('img')||el
  if(el.matches('img'))return [{key:'alt',value:el.getAttribute('alt')||''}]
  if(el.matches('textarea,input'))return [{key:'placeholder',value:el.getAttribute('placeholder')||''}]
  const parts=[]
  el.childNodes.forEach((n,i)=>{
    if(n.nodeType===3&&n.data.trim())parts.push({key:'text.'+i,value:n.data,node:n})
  })
  return parts
}
export function setFragment(el,key,value,undo){
  if(key==='alt'&&el.matches('picture'))el=el.querySelector('img')||el
  const node=key.startsWith('text.')?el.childNodes[Number(key.slice(5))]:null
  if(node?.nodeType===3){
    const before=node.data
    undo.push(()=>{if(node.data===value)node.data=before})
    node.data=value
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
      for(const other of fragments(node.el)){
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
  function commit(targets,value){
    const edits=targets.filter(([,part])=>part.value!==value).map(([node,part])=>{
      const r=elementRow(node,part.key,t('content'),part.value,value)
      counts.delete(r.selector)
      return {...r,kind:'content',tag:node.el.localName}
    })
    if(!edits.length)return
    const before=targets.map(([node])=>trouble(node.el))
    ctx.commit(edits)
    // Tight headings spill a little by design, so only a spill that grows is worth a word.
    if(targets.some(([node],i)=>Object.entries(trouble(node.el)).some(([k,v])=>v>Math.max(0,before[i][k])+1)))ctx.ui.tell(t('overflow'))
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
    }
    input.onblur=accept
  }
  function panel(container,node){
    const el=node.el
    const parts=fragments(el)
    const parent=el.parentElement
    const children=[...(parts[0]?.value.length===1?parent:el).children]
    if(children.length>2&&children.every(c=>c.textContent.trim().length===1)){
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
      bindings(input,()=>{
        input.onblur=null
        if(input.value!==part.value)commit(scope==='all'?all:[[node,part]],input.value)
        input.blur()
      },()=>{input.value=part.value;input.blur()})
      container.append(block)
    })
  }
  function begin(node,event){
    if(!node||node.virtual||!ctx.layers.allowed(node))return false
    const doc=ctx.doc
    const caret=event&&doc.caretPositionFromPoint(event.clientX,event.clientY)
    const el=node.el
    const parts=fragments(el)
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
    range.selectNodeContents(part.node)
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
    const index=caret?.offsetNode===part.node?caret.offset:part.value.length
    input.setSelectionRange(index,index)
    return true
  }
  function observe(records){
    for(const r of records){
      if(r.type!=='characterData')continue
      const el=r.target.parentElement
      const row=ctx.draft.rows.find(x=>x.kind==='content'&&resolve(ctx.doc,x.selector)===el&&x.to!==r.target.data)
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
  return {panel,begin,observe,controlled,dispose(){active?.remove();active=null}}
}
