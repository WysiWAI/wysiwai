import {trText} from '../locales/index.js'
import {material} from '../materials.js'
import {observe} from './observe.js'
import {boxVisible,paintVisible,paintDeclared,visibleTextNodes,isTransparent,boxPainted} from './visibility.js'
import {textPlan,visibleString,visibleStringExcept,words} from './text.js'
import {labelOf,graphic} from './graphics.js'
import {classify} from './content.js'
import {groupTree} from './grouping.js'
import {exposeFrameRects,rawRect} from './geometry.js'


const compact=s=>String(s??'').replace(/\s+/g,' ').trim()
const short=s=>s.length>16?s.slice(0,16)+'…':s
const names=()=>({text:trText('groupsText'),image:trText('navigatorImage'),button:trText('layersButton'),box:trText('layersCard')})

function configuredRules(doc,config){
  const configured=new Map()
  for(const rule of [...(config.targets||[]),...(config.layers||[])]){
    let list
    try{list=doc.querySelectorAll(rule.selector)}catch{continue}
    list.forEach((el,i)=>configured.set(el,{...rule,name:rule.name&&(list.length>1?rule.name+' '+(i+1):rule.name)}))
  }
  return configured
}

// A button around one plain line of text is a single thing. With anything else inside it is a container:
// you can drag a marquee in it and pick its parts.
function settleButtons(entries,nodes){
  for(const [rec,node] of [...entries]){
    if(node.type!=='text'||node.children.length||boxPainted(rec))continue
    const button=node.parent
    if(button?.type!=='button'||button.children.length!==1||button.value!==node.value)continue
    button.children=[]
    entries.delete(rec)
    nodes.delete(node.el)
  }
  for(const node of nodes.values())if(node.type==='button'&&node.children.length)node.leaf=false
}

function pruneShells(entries,nodes,roots){
  for(const [rec,node] of [...entries]){
    if(node.type!=='box'||node.configured||paintVisible(rec))continue
    if(node.el.matches('a[href],button,input,textarea,select,summary,iframe,[role]'))continue
    const children=node.children
    if(rec.tag==='article'&&!rec.parent&&children.length){
      const padded=['Top','Right','Bottom','Left'].some(side=>parseFloat(rec.style['padding'+side])>0)
      if(padded)continue
    }
    if(node.el.matches('ul,ol')){
      if(children.length>1)continue
    }else if(node.el.matches('table,thead,tbody,tfoot,tr,td,th')){
      if(node.painted)continue
    }
    if(visibleTextNodes(rec).length)continue
    const siblings=node.parent?.children||roots
    const at=siblings.indexOf(node)
    if(at<0)continue
    for(const child of children)child.parent=node.parent
    siblings.splice(at,1,...children)
    entries.delete(rec)
    nodes.delete(node.el)
  }
}

function sameSpot(a,b){
  const left=Math.max(a.left,b.left),top=Math.max(a.top,b.top)
  const right=Math.min(a.right,b.right),bottom=Math.min(a.bottom,b.bottom)
  const overlap=Math.max(0,right-left)*Math.max(0,bottom-top)
  const area=r=>Math.max(0,r.right-r.left)*Math.max(0,r.bottom-r.top)
  const union=area(a)+area(b)-overlap
  return union>0&&overlap/union>.8
}

const interactive=n=>n.type==='button'||n.el.matches('a[href],button,input,textarea,select,summary,[role=button],[role=tab]')

// A wrapper and its only recognized child can describe the same visible text.
// Keep the interactive or painted shell, otherwise keep the more specific child.
function dedupeShells(entries,nodes,roots){
  const recOf=new Map([...entries].map(([rec,node])=>[node,rec]))
  const remove=node=>{
    const siblings=node.parent?node.parent.children:roots
    const at=siblings.indexOf(node)
    if(at<0)return false
    siblings.splice(at,1)
    for(const child of node.children)child.parent=node.parent
    siblings.splice(at,0,...node.children)
    entries.delete(recOf.get(node))
    nodes.delete(node.el)
    return true
  }
  for(let pass=0;pass<4;pass++){
    let changed=false
    for(const node of [...nodes.values()]){
      if(!nodes.has(node.el)||node.children.length!==1)continue
      const child=node.children[0]
      if(!nodes.has(child.el)||!node.search||node.search!==child.search)continue
      if(node.painted||child.painted)continue
      if(!sameSpot(node.el.getBoundingClientRect(),child.el.getBoundingClientRect()))continue
      let keepParent
      if(interactive(node)&&!interactive(child))keepParent=true
      else if(interactive(child)&&!interactive(node))keepParent=false
      else keepParent=node.painted&&!child.painted
      const survivor=keepParent?node:child
      const removed=keepParent?child:node
      if(keepParent){
        survivor.painted=survivor.painted||removed.painted
        if(!survivor.asset)survivor.asset=removed.asset
        if(removed.textElements?.length)survivor.textElements=removed.textElements
        if(removed.fragments?.length)survivor.fragments=removed.fragments
      }
      if(remove(removed))changed=true
    }
    if(!changed)break
  }
}
function decorative(rec,type,entries){
  if(type!=='image'||!rec.parent||rec.el.childElementCount||rec.style.backgroundImage==='none')return false
  const parent=entries.get(rec.parent)
  if(parent?.type!=='image'||parent.el===rec.el)return false
  if(rec.box.width*rec.box.height<rec.parent.box.width*rec.parent.box.height*.75)return false
  if(rec.el.textContent.trim()||rec.el.getAttribute('aria-label')||rec.el.title)return false
  return !rec.children.some(c=>c.el.textContent.trim())
}

const hasPainted=rec=>rec.children.some(child=>paintDeclared(child)||hasPainted(child))

function opaqueSibling(rec){
  const cs=rec.style
  if(parseFloat(cs.opacity)<1)return false
  if(cs.backgroundImage!=='none'||['img','video','canvas','picture'].includes(rec.tag))return true
  const color=cs.backgroundColor
  if(isTransparent(color))return false
  const slash=color.match(/\/\s*([\d.]+)%?\s*\)/)
  if(slash)return parseFloat(slash[1])>=1
  if(color.startsWith('rgba(')){
    const parts=color.slice(color.indexOf('(')+1,-1).split(',')
    if(parts.length===4&&parseFloat(parts[3])<1)return false
  }
  return true
}

function paintsAbove(cover,candidate){
  const z=el=>{
    const value=parseFloat(el.ownerDocument.defaultView.getComputedStyle(el).zIndex)
    return Number.isFinite(value)?value:0
  }
  const dz=z(cover.el)-z(candidate.el)
  let above
  if(dz)above=dz>0
  else above=!!(cover.el.compareDocumentPosition(candidate.el)&2)
  if(!above)return false
  for(const el of [cover.el,...cover.el.querySelectorAll('*')]){
    const cs=el.ownerDocument.defaultView.getComputedStyle(el)
    if(!opaqueSibling({el,style:cs,tag:el.localName}))continue
    if(sameSpot(el.getBoundingClientRect(),candidate.box))return true
  }
  return false
}

function hides(cover,candidate){
  const r=candidate.box
  const points=[[(r.left+r.right)/2,(r.top+r.bottom)/2],
    [r.left+1,r.top+1],[r.right-1,r.top+1],[r.left+1,r.bottom-1],[r.right-1,r.bottom-1]]
  let seen=false,offscreen=false
  for(const [x,y] of points){
    let stack=[]
    try{stack=cover.doc.elementsFromPoint?cover.doc.elementsFromPoint(x,y):[]}catch{}
    const ai=stack.findIndex(el=>el===candidate.el||candidate.el.contains(el))
    if(ai<0){offscreen=true;continue}
    seen=true
    let hidden=false
    for(const el of stack){
      if(el===candidate.el||candidate.el.contains(el))break
      if(el!==cover.el&&!cover.el.contains(el))continue
      const cs=el.ownerDocument.defaultView.getComputedStyle(el)
      if(opaqueSibling({el,style:cs,tag:el.localName})){hidden=true;break}
    }
    if(!hidden)return false
  }
  return seen||offscreen&&paintsAbove(cover,candidate)
}

// Carousel slides share one slot. If an opaque sibling covers every probe point
// of another same-size sibling, the covered slide and its text are not visible.
function coveredSiblings(observation){
  const covered=new Set()
  const groups=new Map()
  for(const rec of observation.records){
    const key=rec.parent||null
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(rec)
  }
  const mark=rec=>{
    covered.add(rec)
    for(const child of rec.children)mark(child)
  }
  for(const list of groups.values()){
    if(list.length<2)continue
    const buckets=new Map()
    const key=(x,y)=>Math.round(x/32)+','+Math.round(y/32)
    for(const rec of list){
      if(!boxVisible(rec))continue
      const k=key(rec.box.left,rec.box.top)
      if(!buckets.has(k))buckets.set(k,[])
      buckets.get(k).push(rec)
    }
    const crowded=new Set()
    for(const [k,bucket] of buckets){
      if(bucket.length<2)continue
      const [x,y]=k.split(',').map(Number)
      for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)
        for(const rec of buckets.get((x+dx)+','+(y+dy))||[])crowded.add(rec)
    }
    if(!crowded.size)continue
    for(const candidate of crowded){
      if(covered.has(candidate)||!boxVisible(candidate))continue
      const cx=Math.round(candidate.box.left/32),cy=Math.round(candidate.box.top/32)
      let found=false
      for(let dx=-1;dx<=1&&!found;dx++)for(let dy=-1;dy<=1&&!found;dy++){
        for(const cover of buckets.get((cx+dx)+','+(cy+dy))||[]){
          if(cover===candidate||covered.has(cover))continue
          if(!sameSpot(candidate.box,cover.box))continue
          if(hides(cover,candidate)){mark(candidate);found=true;break}
        }
      }
    }
  }
  return covered
}

function imageLabels(rec,byElement){
  const labels=[]
  for(const child of rec.children){
    const art=graphic(child,byElement)
    if(art?.kind==='image'){
      if(art.label)labels.push(art.label)
      continue
    }
    const nested=imageLabels(child,byElement)
    if(nested)labels.push(nested)
  }
  return compact(labels.join(' '))
}

function flatTextList(doc,config){
  if(config.hide?.length||config.targets?.length||config.layers?.length)return null
  const body=doc.body
  if(!body||body.children.length<60)return null
  const skip='script,style,template,link,br,option,datalist,noscript,wysiwai-paper,wysiwai-ink'
  const elements=[...body.children].filter(el=>!el.matches(skip))
  if(elements.length<60)return null
  const win=doc.defaultView
  for(const root of [doc.documentElement,body]){
    const cs=win.getComputedStyle(root)
    if(cs.overflowX!=='visible'||cs.overflowY!=='visible')return null
    if(!isTransparent(cs.backgroundColor)||cs.backgroundImage!=='none'||Number(cs.opacity)===0)return null
  }
  const nodes=new Map(),roots=[]
  for(const el of elements){
    if(el.childElementCount||el.hidden||el.matches('a[href],button,input,textarea,select,summary,label,[role]')||el.hasAttribute('onclick'))return null
    const cs=win.getComputedStyle(el)
    if(cs.display==='none'||(cs.visibility!=='visible'&&cs.visibility!=='collapse')||Number(cs.opacity)===0)return null
    if(cs.display==='contents'||parseFloat(cs.fontSize)<1||parseFloat(cs.textIndent)!==0)return null
    if(isTransparent(cs.color)||!isTransparent(cs.backgroundColor)||cs.backgroundImage!=='none'||cs.boxShadow!=='none'||cs.borderImageSource!=='none')return null
    if(['Top','Right','Bottom','Left'].some(side=>parseFloat(cs['border'+side+'Width'])>0&&cs['border'+side+'Style']!=='none'))return null
    if((cs.maskImage&&cs.maskImage!=='none')||(cs.webkitMaskImage&&cs.webkitMaskImage!=='none'))return null
    for(const pseudo of ['::before','::after']){
      const content=win.getComputedStyle(el,pseudo).content
      if(content&&content!=='none'&&content!=='normal')return null
    }
    const rect=el.getBoundingClientRect()
    if(rect.width<=1||rect.height<=1||rect.right<0)return null
    const text=compact(el.textContent)
    if(!text||!/[\p{L}\p{N}]/u.test(text))return null
    const value=text
    const search=compact([value,el.getAttribute('aria-label'),el.getAttribute('alt')].filter(Boolean).join(' '))
    const firstText=[...el.childNodes].find(n=>n.nodeType===3&&n.data.trim())||el.firstChild
    const node={el,search,name:value,value,type:'text',parent:null,children:[],asset:null,text:true,
      leaf:true,configured:false,painted:false,textElements:[el],fragments:[[{el},firstText]],label:''}
    nodes.set(el,node)
    roots.push(node)
  }
  nodes.recognition='next'
  return {nodes,roots}
}

export function build(doc,config={}){
  const flat=flatTextList(doc,config)
  if(flat)return flat
  const observation=observe(doc,config)
  const text=textPlan(observation)
  const textRoots=new Map(text.map(t=>[t.root,t]))
  const configured=configuredRules(doc,config)
  const entries=new Map(),nodes=new Map(),roots=[]
  const typeNames=names()
  const artTargets=new Set(),claimed=new Set()
  const claim=rec=>{
    for(const child of rec.children){
      if(paintDeclared(child)||hasPainted(child))continue
      claimed.add(child)
      claim(child)
    }
  }
  const covered=coveredSiblings(observation)
  const findParent=rec=>{
    for(let p=rec.parent;p;p=p.parent){const found=entries.get(p);if(found)return found}
    return null
  }
  for(const rec of observation.records){
    if(artTargets.has(rec.el)||claimed.has(rec)||covered.has(rec))continue
    const rule=configured.get(rec.el)
    const plainText=textRoots.has(rec)&&!paintDeclared(rec)&&
      !rec.el.matches('img,svg,video,canvas,picture,button,input,textarea,select,summary,label,a[href],[role]')&&
      !rec.el.hasAttribute('onclick')&&rec.style.cursor!=='pointer'
    let kind=plainText?{type:'text'}:classify(rec,observation,textRoots,rule)
    if(!kind)continue
    if(kind.type==='button'&&rec.tag==='label')claim(rec)
    if(kind.type==='overlay'){
      const parent=findParent(rec)
      if(parent){parent.href=rec.el.href;parent.overlay=rec.el}
      continue
    }
    if(rule?.skip)continue
    if(plainText){
      const info=textRoots.get(rec)
      const parent=findParent(rec)
      const value=info.text
      const search=compact([value,rec.el.getAttribute('aria-label'),rec.el.getAttribute('alt')].filter(Boolean).join(' '))
      const node={el:rec.el,search,name:value,value,type:'text',parent,children:[],asset:null,text:true,
        leaf:true,configured:!!rule,painted:false,textElements:info.textElements||[],fragments:info.fragments||[],label:''}
      entries.set(rec,node);nodes.set(rec.el,node)
      ;(parent?.children||roots).push(node)
      continue
    }
    if(decorative(rec,kind.type,entries))continue
    const info=textRoots.get(rec)
    const parent=findParent(rec)
    const visible=!plainText&&boxVisible(rec)
    const type=kind.type
    let value=info?.text||visibleString(rec,observation.byElement)
    let label=''
    if(type==='image')label=kind.label||labelOf(rec,observation.byElement)
    if(type==='button'){
      if(rec.tag==='input'||rec.tag==='textarea'||rec.tag==='select')value=rec.el.getAttribute('aria-label')||rec.el.placeholder||rec.el.value||''
      else {
        const content=visibleStringExcept(rec,observation.byElement,child=>graphic(child,observation.byElement)?.kind==='image')
        if(content)value=content
        else {
          const fallback=rec.el.getAttribute('aria-label')||rec.el.getAttribute('alt')||rec.el.title||imageLabels(rec,observation.byElement)
          if(fallback)value=fallback
        }
      }
      label=rec.el.getAttribute('aria-label')||rec.el.getAttribute('alt')||rec.el.title||''
      if(!value)value=label
      if(rec.tag==='label'&&!value)value=words(rec.el)
    }
    if(type==='box'&&rec.tag==='iframe')value=rec.el.title||labelOf(rec,observation.byElement)
    const search=compact([value,label,rec.el.getAttribute?.('aria-label'),rec.el.getAttribute?.('alt')].filter(Boolean).join(' '))
    const caption=short(value||label)
    const typeName=typeNames[type]||typeNames.box
    const isList=rec.tag==='ul'||rec.tag==='ol'||rec.el.getAttribute('role')==='list'
    const isItem=rec.tag==='li'||rec.el.getAttribute('role')==='listitem'
    const listName=isList?trText('layersListAlt')+rec.el.children.length+trText('arrangeItems'):''
    const kindName=isList?trText('layersList'):isItem?trText('layersListItem'):typeName
    const name=rule?.name||listName||(type==='text'?(value||label):type==='image'?(kindName+(caption?' · '+caption:'')+
      (label&&!caption.includes(label)?' · '+label:'')):kindName+(caption?' · '+caption:''))
    const art=!plainText&&(type==='image'||type==='box'||rec.style.backgroundImage!=='none'||rec.style.borderImageSource!=='none'||
      (rec.style.maskImage&&rec.style.maskImage!=='none')||(rec.style.webkitMaskImage&&rec.style.webkitMaskImage!=='none')||
      type==='button'&&rec.style.backgroundImage!=='none')
    const asset=!plainText&&visible&&art?material(rec.el,config,rec.style):null
    if(asset&&asset.target!==rec.el)artTargets.add(asset.target)
    const node={el:rec.el,search,name,value,type,parent,children:[],asset,text:type==='text'||type==='button',
      leaf:['text','button','image'].includes(type),configured:!!rule,painted:plainText?false:paintVisible(rec)||paintDeclared(rec),
      textElements:info?.textElements||[],fragments:info?.fragments||[],label}
    entries.set(rec,node);nodes.set(rec.el,node)
    ;(parent?.children||roots).push(node)
  }
  pruneShells(entries,nodes,roots)
  dedupeShells(entries,nodes,roots)
  exposeFrameRects(observation,doc)
  settleButtons(entries,nodes)
  const grouped=groupTree(roots,observation)
  roots.splice(0,roots.length,...grouped)
  nodes.recognition='next'
  return {nodes,roots}
}

function stack(doc,x,y){
  let list=[]
  try{list=doc.elementsFromPoint?doc.elementsFromPoint(x,y):[doc.elementFromPoint(x,y)].filter(Boolean)}catch{}
  const result=[]
  function expand(el,seen,px,py){
    if(!el||seen.has(el))return
    seen.add(el)
    if(el.shadowRoot){
      let inner=[]
      try{inner=el.shadowRoot.elementsFromPoint?.(px,py)||[]}catch{}
      for(const child of inner)expand(child,seen,px,py)
    }
    if(el.localName==='iframe'){
      let frameDoc
      try{frameDoc=el.contentDocument}catch{}
      if(frameDoc?.documentElement){
        const r=rawRect(el)
        const left=r.left+el.clientLeft,top=r.top+el.clientTop
        let inner=[]
        try{inner=frameDoc.elementsFromPoint?frameDoc.elementsFromPoint(px-left,py-top):[]}catch{}
        for(const child of inner)expand(child,seen,px-left,py-top)
      }
    }
    result.push(el)
  }
  for(const el of list)expand(el,new Set(),x,y)
  return result
}

function nearestText(doc,nodes,x,y){
  const frame=doc.defaultView?.frameElement
  const scale=frame?.getBoundingClientRect().width/doc.defaultView.innerWidth||1
  let best,distance=3.1/scale
  for(const node of nodes.values()){
    if(!node.text||!node.leaf)continue
    const r=node.el.getBoundingClientRect()
    const d=Math.hypot(Math.max(0,r.left-x,x-r.right),Math.max(0,r.top-y,y-r.bottom))
    if(d<distance){distance=d;best=node}
  }
  return best
}

export function hitNext(doc,nodes,x,y,whole){
  const stackEls=stack(doc,x,y)
  let first,result
  for(const el of stackEls){
    const node=nodes.get(el)
    if(!node)continue
    first ||= node
    if(!whole){result=node;break}
    if(node.configured){result=node;break}
  }
  if(!result&&first&&whole){
    for(let n=first.parent;n;n=n.parent)if(n.configured){result=n;break}
  }
  result ||= first
  if(!whole&&(!result||!result.leaf))return nearestText(doc,nodes,x,y)||result
  return result
}

export function enclosedNext(nodes,box){
  const found=[]
  for(const n of nodes.values()){
    if(n.virtual)continue
    const r=n.el.getBoundingClientRect()
    if(r.left<box.left-1||r.top<box.top-1||r.right>box.right+1||r.bottom>box.bottom+1)continue
    if(found.some(other=>other!==n&&ancestors(n).includes(other)))continue
    found.push(n)
  }
  return found.map(n=>n.el)
}

function ancestors(node){const path=[];for(let n=node;n;n=n.parent)path.unshift(n);return path}