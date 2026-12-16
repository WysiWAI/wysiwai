const compact=value=>String(value??'').replace(/\s+/g,' ').trim()
const area=r=>Math.max(0,r.right-r.left)*Math.max(0,r.bottom-r.top)
const intersect=(a,b)=>({left:Math.max(a.left,b.left),top:Math.max(a.top,b.top),right:Math.min(a.right,b.right),bottom:Math.min(a.bottom,b.bottom)})
const alphaZero=value=>{
  if(!value||value==='transparent')return true
  const slash=value.match(/\/\s*([\d.]+)%?\s*\)/)
  if(slash)return parseFloat(slash[1])===0
  if(!/^rgba?\(/i.test(value))return false
  const parts=value.slice(value.indexOf('(')+1,-1).split(',')
  return parts.length===4&&parseFloat(parts[3])===0
}

function splitPaint(value){
  const parts=[]
  let depth=0,start=0
  for(let i=0;i<value.length;i++){
    if(value[i]==='(')depth++
    else if(value[i]===')')depth--
    else if(value[i]===','&&!depth){parts.push(value.slice(start,i));start=i+1}
  }
  parts.push(value.slice(start))
  return parts.map(part=>part.trim()).filter(Boolean)
}

function colorsIn(value){
  return value.match(/(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)|transparent/gi)||[]
}

function shadowPainted(value){
  if(!value||value==='none')return false
  return splitPaint(value).some(part=>{
    const colors=colorsIn(part)
    return colors.length?colors.some(color=>!alphaZero(color)):true
  })
}

function gradientPainted(value){
  if(!value||value==='none')return false
  return splitPaint(value).some(layer=>{
    if(!/gradient\(/i.test(layer))return true
    const colors=colorsIn(layer)
    return colors.length?colors.some(color=>!alphaZero(color)):true
  })
}

function borderPainted(cs){
  return ['Top','Right','Bottom','Left'].some(side=>parseFloat(cs['border'+side+'Width'])>0&&
    cs['border'+side+'Style']!=='none'&&!alphaZero(cs['border'+side+'Color']))
}

function outlinePainted(cs){
  return cs.outlineStyle!=='none'&&parseFloat(cs.outlineWidth)>0&&!alphaZero(cs.outlineColor)
}

function frameElement(el){
  try{return el.ownerDocument?.defaultView?.frameElement||null}catch{return null}
}

function parentElement(el){
  if(el.parentElement)return el.parentElement
  const root=el.getRootNode?.()
  if(root?.host)return root.host
  return frameElement(el)
}

function verticalScroller(el){
  for(let p=el;p;p=parentElement(p)){
    const cs=p.ownerDocument.defaultView.getComputedStyle(p)
    if(['auto','scroll'].includes(cs.overflowY))return p
  }
  return null
}

function clipped(el){
  const r=el.getBoundingClientRect()
  let box={left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}
  const scroller=verticalScroller(el)
  let pastScroller=false
  for(let p=el;p;p=parentElement(p)){
    const cs=p.ownerDocument.defaultView.getComputedStyle(p)
    if(cs.display==='contents')continue
    const b=p.getBoundingClientRect()
    if(cs.overflowX!=='visible')box=intersect(box,{left:b.left,top:-Infinity,right:b.right,bottom:Infinity})
    if(!pastScroller&&['hidden','clip'].includes(cs.overflowY))box=intersect(box,{left:-Infinity,top:b.top,right:Infinity,bottom:b.bottom})
    if(p===scroller)pastScroller=true
  }
  const doc=el.ownerDocument
  const win=doc.defaultView
  for(const root of [doc.documentElement,doc.body]){
    if(!root)continue
    const cs=win.getComputedStyle(root)
    if(['hidden','clip'].includes(cs.overflowX))box=intersect(box,{left:0,top:-Infinity,right:win.innerWidth,bottom:Infinity})
    if(!scroller&&['hidden','clip'].includes(cs.overflowY))box=intersect(box,{left:-Infinity,top:0,right:Infinity,bottom:win.innerHeight})
  }
  return box
}

function sameRect(a,b){
  const overlap=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))
  const union=area(a)+area(b)-overlap
  return union>0&&overlap/union>.8
}

function opaque(el){
  const cs=el.ownerDocument.defaultView.getComputedStyle(el)
  if(parseFloat(cs.opacity)<1)return false
  if(cs.backgroundImage!=='none'&&gradientPainted(cs.backgroundImage))return true
  if(['img','video','canvas','picture'].includes(el.localName))return true
  return !alphaZero(cs.backgroundColor)
}

const occlusionCache=new WeakMap()
function occludedSibling(el){
  const parent=parentElement(el)
  if(!parent)return false
  const r=el.getBoundingClientRect()
  if(r.width<=1||r.height<=1)return false
  for(const sibling of parent.children){
    if(sibling===el||!opaque(sibling))continue
    const sr=sibling.getBoundingClientRect()
    if(!sameRect(r,sr))continue
    const z=node=>{
      const value=parseFloat(node.ownerDocument.defaultView.getComputedStyle(node).zIndex)
      return Number.isFinite(value)?value:0
    }
    const dz=z(sibling)-z(el)
    const above=dz?dz>0:!!(sibling.compareDocumentPosition(el)&2)
    let stacking=false
    if(above){
      for(const item of [sibling,...sibling.querySelectorAll('*')]){
        if(opaque(item)&&sameRect(item.getBoundingClientRect(),r)){stacking=true;break}
      }
    }
    const points=[[(r.left+r.right)/2,(r.top+r.bottom)/2],
      [r.left+1,r.top+1],[r.right-1,r.top+1],[r.left+1,r.bottom-1],[r.right-1,r.bottom-1]]
    let seen=false,offscreen=false,covered=true
    for(const [x,y] of points){
      let stack=[]
      try{stack=el.ownerDocument.elementsFromPoint?el.ownerDocument.elementsFromPoint(x,y):[]}catch{}
      const ci=stack.findIndex(item=>item===sibling||sibling.contains(item))
      const ai=stack.findIndex(item=>item===el||el.contains(item))
      if(ai<0){offscreen=true;if(!stacking){covered=false;break}continue}
      seen=true
      if(ci<0||ci>ai){covered=false;break}
    }
    if(covered&&(seen||offscreen&&stacking))return true
  }
  return false
}

function occluded(el){
  if(occlusionCache.has(el))return occlusionCache.get(el)
  let result=false
  for(let cur=el;cur;cur=parentElement(cur)){
    if(occludedSibling(cur)){result=true;break}
  }
  occlusionCache.set(el,result)
  return result
}

function visibleBox(el){
  if(!el?.getBoundingClientRect)return false
  const cs=el.ownerDocument.defaultView.getComputedStyle(el)
  if(cs.display==='none'||cs.visibility!=='visible'||parseFloat(cs.opacity)===0||el.hidden)return false
  const r=el.getBoundingClientRect()
  if(r.width<=1||r.height<=1||r.right<0)return false
  if(occluded(el))return false
  const visible=clipped(el)
  const width=Math.max(0,visible.right-visible.left),height=Math.max(0,visible.bottom-visible.top)
  if(r.width>=2&&width<2||r.height>=2&&height<2)return false
  return area(visible)>1
}

function visibleText(node){
  const el=node.parentElement
  if(!el||!visibleBox(el))return false
  const cs=el.ownerDocument.defaultView.getComputedStyle(el)
  if(parseFloat(cs.fontSize)<1||alphaZero(cs.color))return false
  for(let p=el;p;p=parentElement(p)){
    if(p.ownerDocument!==el.ownerDocument)break
    if(p.style?.backgroundImage!=='none')break
    const bg=p.ownerDocument.defaultView.getComputedStyle(p).backgroundColor
    if(!alphaZero(bg)){if(bg===cs.color)return false;break}
  }
  const range=el.ownerDocument.createRange()
  range.selectNodeContents(node)
  const clip=clipped(el)
  return [...range.getClientRects()].some(r=>r.width>.5&&r.height>.5&&area(intersect(r,clip))>.5)
}

function roots(doc){
  const result=[doc]
  for(const el of doc.querySelectorAll('*')){
    if(el.shadowRoot)result.push(el.shadowRoot)
    if(el.localName==='iframe'){
      try{if(el.contentDocument?.body)result.push(el.contentDocument)}catch{}
    }
  }
  return result
}

function textRecords(doc){
  const records=[]
  for(const root of roots(doc)){
    const walker=root.ownerDocument?.createTreeWalker?root.ownerDocument.createTreeWalker(root,4):document.createTreeWalker(root,4)
    for(let node=walker.nextNode();node;node=walker.nextNode()){
      if(!node.data.trim()||!/[\p{L}\p{N}]/u.test(node.data)||!visibleText(node))continue
      records.push({node,el:node.parentElement,text:compact(node.data)})
    }
  }
  return records
}

function backdrop(el){
  for(let p=parentElement(el);p;p=parentElement(p)){
    const cs=p.ownerDocument.defaultView.getComputedStyle(p)
    if(cs.backgroundImage!=='none')return 'image'
    if(!alphaZero(cs.backgroundColor))return cs.backgroundColor
  }
  const doc=el.ownerDocument
  for(const root of [doc.body,doc.documentElement]){
    if(!root)continue
    const cs=doc.defaultView.getComputedStyle(root)
    if(cs.backgroundImage!=='none')return 'image'
    if(!alphaZero(cs.backgroundColor))return cs.backgroundColor
  }
  return 'rgb(255, 255, 255)'
}

function paint(el){
  const cs=el.ownerDocument.defaultView.getComputedStyle(el)
  if(cs.backgroundImage!=='none'&&gradientPainted(cs.backgroundImage))return true
  if(cs.borderImageSource!=='none'||shadowPainted(cs.boxShadow))return true
  if(borderPainted(cs)||outlinePainted(cs))return true
  if((cs.maskImage&&cs.maskImage!=='none')||(cs.webkitMaskImage&&cs.webkitMaskImage!=='none'))return true
  return !alphaZero(cs.backgroundColor)&&cs.backgroundColor!==backdrop(el)
}

function pseudoPaint(el){
  const win=el.ownerDocument.defaultView
  return ['::before','::after'].some(pseudo=>{
    const cs=win.getComputedStyle(el,pseudo)
    if(!cs.content||cs.content==='none'||cs.content==='normal'||cs.display==='none')return false
    return cs.content!=='""'||cs.backgroundImage!=='none'&&gradientPainted(cs.backgroundImage)||borderPainted(cs)||shadowPainted(cs.boxShadow)||
      (cs.maskImage&&cs.maskImage!=='none')||(cs.webkitMaskImage&&cs.webkitMaskImage!=='none')
  })
}

function sameSpot(a,b){
  const x=intersect(a,b)
  const overlap=area(x)
  const union=area(a)+area(b)-overlap
  return union>0&&overlap/union>.8
}

export function audit(next,classic,doc){
  const texts=textRecords(doc)
  const nodes=[...next.nodes.values()].filter(n=>!n.virtual)
  const classicNodes=[...classic.nodes.values()].filter(n=>!n.virtual)
  const nodeEls=new Set(nodes.map(n=>n.el))
  const wanted=new Set([...nodeEls,...classicNodes.map(n=>n.el)])
  const textByEl=new Map()
  const ownByEl=new Map()
  const owners=new Map()
  const unowned=[]
  for(const record of texts){
    let nearest=null
    for(let el=record.el;el;el=parentElement(el)){
      if(nodeEls.has(el)){textByEl.set(el,compact((textByEl.get(el)||'')+' '+record.text));nearest ||= el}
      if(wanted.has(el)&&!nodeEls.has(el))textByEl.set(el,compact((textByEl.get(el)||'')+' '+record.text))
    }
    if(!nearest)unowned.push({text:record.text,selector:record.el.localName})
    else ownByEl.set(nearest,compact((ownByEl.get(nearest)||'')+' '+record.text))
    if(nearest)owners.set(nearest,(owners.get(nearest)||0)+1)
  }
  const textOf=el=>textByEl.get(el)||''
  const ownText=el=>ownByEl.get(el)||''
  const multi=[]
  const noVisual=[]
  for(const node of nodes){
    if((node.type==='text'||node.type==='button')&&textOf(node.el))continue
    const role=node.el.getAttribute?.('role')
    if((role==='listitem'||role==='list'||role==='listbox')&&textOf(node.el))continue
    if(ownText(node.el))continue
    if(node.el.matches('ul,ol')&&node.el.children.length>1)continue
    if(node.el.matches('img,svg,video,canvas,picture,input,textarea,select,iframe'))continue
    if(node.type==='button'||node.type==='image'){
      if(node.el.querySelector('img,svg,video,canvas,picture'))continue
      if([...node.el.querySelectorAll('*')].some(child=>visibleBox(child)&&(paint(child)||pseudoPaint(child))))continue
    }
    if(paint(node.el)||pseudoPaint(node.el))continue
    noVisual.push({type:node.type,name:compact(node.name),selector:node.el.localName})
  }
  const avatarImage=el=>{
    if(el.childElementCount)return false
    const text=compact(el.textContent)
    if(!text||text.length>2)return false
    const cs=el.ownerDocument.defaultView.getComputedStyle(el)
    const radius=Math.max(...['TopLeft','TopRight','BottomLeft','BottomRight'].map(corner=>parseFloat(cs['border'+corner+'Radius'])||0))
    const r=el.getBoundingClientRect()
    return radius>=Math.min(r.width,r.height)*.4&&paint(el)
  }
  const textAsImage=nodes.filter(n=>n.type==='image'&&!n.el.matches('img,svg,video,canvas,picture')&&n.el.getAttribute('role')!=='img'&&!avatarImage(n.el)&&textOf(n.el)).map(n=>({name:compact(n.name),text:textOf(n.el)}))
  const duplicates=[]
  const withText=nodes.map(node=>({node,text:ownText(node.el),rect:node.el.getBoundingClientRect()})).filter(x=>x.text)
  for(let i=0;i<withText.length;i++)for(let j=i+1;j<withText.length;j++){
    const a=withText[i],b=withText[j]
    if(a.text===b.text&&sameSpot(a.rect,b.rect))duplicates.push({text:a.text.slice(0,40),a:a.node.el.localName,b:b.node.el.localName})
  }
  const paintedMissing=[]
  for(const root of roots(doc)){
    const all=root.querySelectorAll?root.querySelectorAll('*'):[]
    for(const el of all){
      if(el===doc.documentElement||el===doc.body)continue
      if(!visibleBox(el)||(!paint(el)&&!pseudoPaint(el)))continue
      let selectable=false
      for(let p=el;p;p=parentElement(p))if(nodeEls.has(p)){selectable=true;break}
      if(!selectable)paintedMissing.push({selector:el.localName,text:compact(el.textContent).slice(0,30)})
    }
  }
  const lost=[]
  for(const node of classicNodes){
    const oldTextValue=textOf(node.el)
    if(node.type==='text'&&oldTextValue){
      const found=nodes.some(n=>n.el===node.el||n.el.contains(node.el)||node.el.contains(n.el))
      if(!found)lost.push({type:'text',text:oldTextValue.slice(0,40),selector:node.el.localName})
    }else if(node.type==='image'&&visibleBox(node.el)&&!node.el.closest('[aria-hidden="true"]')){
      const found=nodes.some(n=>n.el===node.el||n.el.contains(node.el))
      if(!found)lost.push({type:'image',text:compact(node.name),selector:node.el.localName})
    }
  }
  const counts={unownedText:unowned.length,multipleOwners:multi.length,noVisual:noVisual.length,
    textAsImage:textAsImage.length,duplicates:duplicates.length,paintedMissing:paintedMissing.length,oldLost:lost.length}
  const ok=Object.values(counts).every(n=>n===0)
  return {ok,counts,samples:{unowned:unowned.slice(0,12),multipleOwners:multi.slice(0,12),noVisual:noVisual.slice(0,12),
    textAsImage:textAsImage.slice(0,12),duplicates:duplicates.slice(0,12),paintedMissing:paintedMissing.slice(0,12),oldLost:lost.slice(0,12)}}
}