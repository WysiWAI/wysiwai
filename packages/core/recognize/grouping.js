import {trText} from '../locales/index.js'
import {selector} from './selector.js'
import {boxVisible,paintVisible} from './visibility.js'

let serial=0
const memberKey=n=>n.virtual?n.id:(n.el.getAttribute('data-key')||n.el.getAttribute('data-id')||n.el.getAttribute('data-st')||n.el.id||selector(n.el))
const box=n=>n.el.getBoundingClientRect()
const overlap=(a,b,axis)=>Math.min(a[axis==='x'?'right':'bottom'],b[axis==='x'?'right':'bottom'])-
  Math.max(a[axis==='x'?'left':'top'],b[axis==='x'?'left':'top'])
const center=(r,axis)=>axis==='x'?(r.left+r.right)/2:(r.top+r.bottom)/2

function virtualGroup(children,parent,kind,auto=false){
  const members=children.flatMap(n=>n.virtual?n.members:[n.el])
  const id='next:'+kind+':'+children.map(memberKey).join('+')
  const el={
    matches:()=>false,
    getAttribute:()=>null,
    get isConnected(){return members.every(x=>x.isConnected)},
    getBoundingClientRect(){
      const rs=members.map(x=>x.getBoundingClientRect())
      return {left:Math.min(...rs.map(r=>r.left)),top:Math.min(...rs.map(r=>r.top)),
        right:Math.max(...rs.map(r=>r.right)),bottom:Math.max(...rs.map(r=>r.bottom)),
        width:Math.max(...rs.map(r=>r.right))-Math.min(...rs.map(r=>r.left)),
        height:Math.max(...rs.map(r=>r.bottom))-Math.min(...rs.map(r=>r.top))}
    }
  }
  const node={id,el,name:trText('groupsGroup')+' '+(++serial),
    search:'',type:'box',virtual:true,auto,configured:true,leaf:true,text:false,
    members,parent,children:children.slice(),kind,
    signature:children.map(n=>n.virtual?(n.signature||n.kind):n.type).join('+')}
  for(const child of children)child.parent=node
  return node
}

function contained(candidate,other){
  const a=box(candidate),b=box(other)
  const x=center(b,'x'),y=center(b,'y')
  return x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom
}

function backdrop(parent,children,nodes){
  const candidates=children.filter(n=>!n.virtual&&n.type==='box'&&!n.text&&!n.children.length&&n.painted)
  if(!candidates.length)return children
  const assigned=new Map(candidates.map(n=>[n,[]]))
  const taken=new Set(candidates)
  for(const other of children){
    if(taken.has(other)||other.virtual)continue
    const holders=candidates.filter(c=>contained(c,other)).sort((a,b)=>a.el.getBoundingClientRect().width*a.el.getBoundingClientRect().height-
      b.el.getBoundingClientRect().width*b.el.getBoundingClientRect().height)
    if(holders.length){assigned.get(holders[0]).push(other);taken.add(other)}
  }
  const make=new Map()
  for(const [candidate,items] of assigned)if(items.length)make.set(candidate,items)
  if(!make.size)return children
  const grouped=new Set([...make.keys(),...[...make.values()].flat()])
  const result=[]
  for(const child of children){
    if(make.has(child)){
      const items=[child,...make.get(child)]
      const node=virtualGroup(items,parent,'backdrop',true)
      result.push(node)
    }else if(!grouped.has(child))result.push(child)
  }
  return result
}

function axis(a,b){
  const horizontal=overlap(a,b,'y')>=Math.min(a.height,b.height)*.35&&
    b.left>=a.right-2&&b.left-a.right<=40&&Math.abs(center(a,'y')-center(b,'y'))<=Math.max(10,Math.min(a.height,b.height)*.45)
  if(horizontal)return 'x'
  const vertical=overlap(a,b,'x')>=Math.min(a.width,b.width)*.3&&
    b.top>=a.bottom-2&&b.top-a.bottom<=40&&Math.abs(a.left-b.left)<=32
  return vertical?'y':null
}

function compatible(a,b){
  if(a.virtual||b.virtual||a.type!==b.type)return null
  if(a.type==='image'&&a.label&&b.label&&a.label!==b.label)return null
  return axis(box(a),box(b))
}

const fontCache=new WeakMap()

function fontOf(n){
  if(fontCache.has(n))return fontCache.get(n)
  const read=el=>{
    const view=el?.ownerDocument?.defaultView
    if(typeof view?.getComputedStyle!=='function')return 0
    const value=parseFloat(view.getComputedStyle(el).fontSize)
    return Number.isFinite(value)?value:0
  }
  const textSize=root=>{
    let size=0
    const walk=el=>{
      const own=[...(el.childNodes||[])].some(node=>node.nodeType===3&&node.data.trim())
      if(own)size=Math.max(size,read(el))
      for(const child of el.children||[])walk(child)
    }
    if(root)walk(root)
    return size
  }
  let size=0
  if(n.el?.ownerDocument)size=textSize(n.el)||read(n.el)
  else for(const el of n.members||[])size=Math.max(size,textSize(el))
  fontCache.set(n,size)
  return size
}

function rowCompatible(a,b){
  if(a.virtual||b.virtual||a.type==='box'||b.type==='box')return false
  const A=box(a),B=box(b)
  if(Math.max(A.height,B.height)>80)return false
  return axis(A,B)==='x'
}

function mixedRows(children,parent){
  const result=[]
  let run=[]
  const flush=()=>{
    if(run.length>1)result.push(virtualGroup(run,parent,'row',true))
    else if(run.length)result.push(run[0])
    run=[]
  }
  for(const child of children){
    if(child.virtual){flush();result.push(child);continue}
    if(!run.length){run.push(child);continue}
    if(rowCompatible(run.at(-1),child)){run.push(child);continue}
    flush()
    run.push(child)
  }
  flush()
  return result
}

function pairable(a,b){
  if(a.virtual&&b.virtual&&a.kind!=='row'&&b.kind!=='row')return false
  const A=box(a),B=box(b)
  if(B.top<A.bottom-2||B.top-A.bottom>24)return false
  if(overlap(A,B,'x')<Math.min(A.width,B.width)*.3)return false
  if(Math.abs(A.left-B.left)>48&&overlap(A,B,'x')<Math.min(A.width,B.width)*.5)return false
  const bBoxy=b.virtual?b.children.some(child=>child.type==='box'):b.type==='box'
  const aBoxy=a.virtual?a.children.some(child=>child.type==='box'):a.type==='box'
  const tableRows=a.el?.matches?.('tr')&&b.el?.matches?.('tr')
  if(bBoxy&&!tableRows)return false
  if(aBoxy&&!tableRows)return false
  const fa=fontOf(a),fb=fontOf(b)
  if(fa&&fb)return fb<=fa*.9
  return !!(a.el?.matches?.('h1,h2,h3,h4,h5,h6')&&b.type==='text')
}

function pairItems(children,parent){
  const result=[]
  for(let i=0;i<children.length;i++){
    const a=children[i],b=children[i+1]
    if(b&&pairable(a,b)){
      result.push(virtualGroup([a,b],parent,'item',true))
      i++
    }else result.push(a)
  }
  return result
}

function runs(children,parent){
  const result=[]
  let run=[],direction=null
  const flush=()=>{
    if(run.length>1){
      const plainBoxes=run.every(n=>n.type==='box'&&!n.el.matches('li'))
      if(plainBoxes&&!parent)result.push(...run)
      else for(let i=0;i<run.length;i+=60){
        const part=run.slice(i,i+60)
        if(part.length>1)result.push(virtualGroup(part,parent,'flow',true))
        else result.push(part[0])
      }
    }else if(run.length)result.push(run[0])
    run=[];direction=null
  }
  for(const child of children){
    if(child.virtual){flush();result.push(child);continue}
    if(!run.length){run.push(child);continue}
    const prev=run.at(-1)
    const next=compatible(prev,child)
    if(!next||direction&&next!==direction){flush();run.push(child);continue}
    direction=next
    run.push(child)
  }
  flush()
  return result
}

function seriesCompatible(a,b){
  if(!a.virtual||!b.virtual||a.kind!==b.kind)return false
  if(!['row','item','flow'].includes(a.kind))return false
  if(a.signature!==b.signature)return false
  return axis(box(a),box(b))==='y'
}

function series(children,parent){
  const result=[]
  let run=[]
  const flush=()=>{
    if(run.length>1)result.push(virtualGroup(run,parent,'series',true))
    else if(run.length)result.push(run[0])
    run=[]
  }
  for(const child of children){
    if(!run.length){run.push(child);continue}
    if(seriesCompatible(run.at(-1),child)){run.push(child);continue}
    flush()
    run.push(child)
  }
  flush()
  return result
}

function groupLevel(parent,children){
  for(const child of [...children]){
    if(!child.children?.length)continue
    const interactive=child.type==='button'||child.el?.matches?.('a[href],button,input,textarea,select,summary,label,[role=button],[role=tab]')
    if(!interactive)child.children=groupLevel(child,child.children)
  }
  let next=backdrop(parent,children)
  if(next.length>60&&next.every(n=>!n.virtual&&n.type==='text'))return next
  next=mixedRows(next,parent)
  next=pairItems(next,parent)
  next=runs(next,parent)
  next=series(next,parent)
  return next
}

function collectReal(nodes,found){
  for(const node of nodes){
    if(!node.virtual)found.add(node)
    if(node.children?.length)collectReal(node.children,found)
  }
  return found
}

// Grouping may only add a layer. If a node ever goes missing, keep the ungrouped tree.
function keepsEveryNode(before,after){
  const a=collectReal(before,new Set()),b=collectReal(after,new Set())
  return a.size===b.size&&[...a].every(node=>b.has(node))
}

function unitElements(node){
  return node.virtual?node.members:[node.el]
}

function siblingRecords(rec,byElement){
  const parent=rec.el.parentElement
  if(parent)return [...parent.children].map(el=>byElement.get(el)).filter(Boolean)
  return rec.parent?.children||[]
}

function rectGap(a,b){
  const x=Math.max(0,Math.max(a.left,b.left)-Math.min(a.right,b.right))
  const y=Math.max(0,Math.max(a.top,b.top)-Math.min(a.bottom,b.bottom))
  return Math.max(x,y)
}

function outerGap(rec,byElement){
  const siblings=siblingRecords(rec,byElement).filter(other=>other!==rec&&boxVisible(other))
  if(!siblings.length)return 0
  return Math.min(...siblings.map(other=>rectGap(rec.box,other.box)))
}

function innerGap(units){
  let gap=0
  for(let i=0;i<units.length;i++)for(let j=i+1;j<units.length;j++)
    gap=Math.max(gap,rectGap(box(units[i]),box(units[j])))
  return gap
}

let structuralCache=new WeakMap()
function structure(el,byElement){
  if(structuralCache.has(el))return structuralCache.get(el)
  const rec=byElement.get(el)
  if(rec&&!boxVisible(rec)){structuralCache.set(el,'');return ''}
  let value=el.localName+'('
  for(const child of el.children){const part=structure(child,byElement);if(part)value+=part+','}
  value+=')'
  structuralCache.set(el,value)
  return value
}

function isomorphicSibling(rec,byElement){
  const siblings=siblingRecords(rec,byElement).filter(other=>other!==rec&&boxVisible(other)&&other.tag===rec.tag)
  if(!siblings.length)return false
  const signature=structure(rec.el,byElement)
  return siblings.some(other=>structure(other.el,byElement)===signature)
}

function titledSection(rec,byElement){
  if(!rec.el.querySelectorAll)return false
  if(!siblingRecords(rec,byElement).some(other=>other!==rec&&boxVisible(other)))return false
  const headings=[...rec.el.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(el=>{
    const child=byElement.get(el)
    return child&&boxVisible(child)
  })
  return headings.length===1
}

function tooLarge(rec,count){
  const width=rec.win?.innerWidth||0,height=rec.win?.innerHeight||0
  if(!width||!height)return false
  const r=rec.box
  if(r.width*r.height>width*height*.8&&count>4)return true
  return r.height>height*.9&&r.width>width*.2&&count>6
}

function shellShape(rec,units,byElement){
  if(units.length<2||tooLarge(rec,units.length))return false
  if(['li','article','figure','section'].includes(rec.tag))return true
  if(titledSection(rec,byElement))return true
  if(isomorphicSibling(rec,byElement))return true
  const outer=outerGap(rec,byElement)
  return outer>0&&outer>innerGap(units)
}

// Group from the outside in: a transparent shell with several visible members
// can hold them even when the members sit at different DOM depths.
function shellGroups(roots,observation,scope=null){
  if(!observation)return roots
  const {records,byElement}=observation
  const scopeRec=scope?byElement.get(scope):null
  const real=collectReal(roots,new Set())
  const candidates=new Set()
  const pool=[]
  if(scopeRec){
    const stack=[...scopeRec.children]
    while(stack.length){const rec=stack.pop();pool.push(rec);stack.push(...rec.children)}
  }else pool.push(...records)
  for(const rec of pool){
    if(real.has(rec.el)||!boxVisible(rec)||paintVisible(rec))continue
    candidates.add(rec)
  }
  if(!candidates.size)return roots
  const childShells=new Map([...candidates].map(rec=>[rec,[]]))
  for(const rec of candidates){
    let parent=rec.parent
    while(parent&&!candidates.has(parent))parent=parent.parent
    if(parent)childShells.get(parent).push(rec)
  }
  const order=new WeakMap()
  roots.forEach((node,index)=>order.set(node,index))
  const assigned=new Map([...candidates].map(rec=>[rec,[]]))
  const free=[]
  for(const unit of roots){
    const elements=unitElements(unit)
    let common=null
    for(const el of elements){
      const rec=byElement.get(el)
      const ancestors=[]
      for(let cur=rec;cur;cur=cur.parent)if(candidates.has(cur))ancestors.push(cur)
      common=common?common.filter(item=>ancestors.includes(item)):ancestors
      if(!common.length)break
    }
    if(common?.length)assigned.get(common[0]).push(unit)
    else free.push(unit)
  }
  const topShell=rec=>{
    let parent=rec.parent
    while(parent&&!candidates.has(parent))parent=parent.parent
    return parent
  }
  const emit=rec=>{
    const units=[...assigned.get(rec)]
    for(const child of childShells.get(rec))units.push(...emit(child))
    units.sort((a,b)=>(order.get(a)??0)-(order.get(b)??0))
    if(!shellShape(rec,units,byElement))return units
    const group=virtualGroup(units,null,'shell',true)
    order.set(group,Math.min(...units.map(unit=>order.get(unit)??0)))
    return [group]
  }
  const result=[...free]
  for(const rec of candidates)if(!topShell(rec))result.push(...emit(rec))
  result.sort((a,b)=>(order.get(a)??0)-(order.get(b)??0))
  return keepsEveryNode(roots,result)?result:roots
}

function applyShells(nodes,observation,scope){
  for(const node of nodes){
    if(!node.virtual&&node.children?.length)node.children=applyShells(node.children,observation,node.el)
  }
  return shellGroups(nodes,observation,scope)
}

export function groupTree(roots,observation){
  serial=0
  structuralCache=new WeakMap() // the page may have changed since the last tree
  const tree=applyShells(groupLevel(null,roots),observation,null)
  nameGroups(tree)
  return tree
}

// A group goes by its heading, or else the first words in it. Numbers are only for groups without any.
export function automaticGroupName(node){
  const words=leadingText(node,true)||leadingText(node,false)
  return words?(words.length>12?words.slice(0,12)+'…':words)+' · '+node.children.length+trText('arrangeItems'):''
}
function nameGroups(nodes){
  for(const node of nodes){
    if(node.children?.length)nameGroups(node.children)
    if(!node.virtual)continue
    const name=automaticGroupName(node)
    if(name)node.name=name
  }
}

function leadingText(node,heading){
  for(const child of node.children||[]){
    const own=!child.virtual&&['text','button'].includes(child.type)&&(!heading||child.el?.matches?.('h1,h2,h3,h4,h5,h6'))
    const words=own&&String(child.value||'').trim()||leadingText(child,heading)
    if(words)return words
  }
  return ''
}
