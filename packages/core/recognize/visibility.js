export function isTransparent(value){
  if(!value||value==='transparent')return true
  const slash=value.match(/\/\s*([\d.]+)%?\s*\)/)
  if(slash)return parseFloat(slash[1])===0
  if(!/^rgba?\(/i.test(value))return false
  const parts=value.slice(value.indexOf('(')+1,-1).split(',')
  return parts.length===4&&parseFloat(parts[3])===0
}
const transparent=isTransparent
const number=value=>parseFloat(value)||0
const area=r=>Math.max(0,r.right-r.left)*Math.max(0,r.bottom-r.top)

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

function visiblePaintColor(value){
  const colors=colorsIn(value)
  if(colors.length)return colors.some(color=>!isTransparent(color))
  return !isTransparent(value)
}

function shadowPainted(value){
  if(!value||value==='none')return false
  return splitPaint(value).some(part=>{
    const colors=colorsIn(part)
    return colors.length?colors.some(color=>!isTransparent(color)):true
  })
}

function gradientPainted(value){
  if(!value||value==='none')return false
  return splitPaint(value).some(layer=>{
    if(!/gradient\(/i.test(layer))return true
    const colors=colorsIn(layer)
    return colors.length?colors.some(color=>!isTransparent(color)):true
  })
}

function sidePainted(style,side){
  return number(style['border'+side+'Width'])>0&&style['border'+side+'Style']!=='none'&&
    !isTransparent(style['border'+side+'Color'])
}

function borderPainted(style){
  return ['Top','Right','Bottom','Left'].some(side=>sidePainted(style,side))
}

function outlinePainted(style){
  return style.outlineStyle!=='none'&&number(style.outlineWidth)>0&&!isTransparent(style.outlineColor)
}
const textCache=new WeakMap(),pseudoCache=new WeakMap(),backdropCache=new WeakMap(),textColorCache=new WeakMap()
const boxCache=new WeakMap(),paintCache=new WeakMap(),clipCache=new WeakMap(),pseudoPaintCache=new WeakMap(),declaredCache=new WeakMap(),opacityCache=new WeakMap()
function intersection(a,b){
  return {left:Math.max(a.left,b.left),top:Math.max(a.top,b.top),
    right:Math.min(a.right,b.right),bottom:Math.min(a.bottom,b.bottom)}
}

function backdrop(rec){
  for(let cur=rec.parent;cur;cur=cur.parent){
    if(cur.doc!==rec.doc)break
    if(cur.style.backgroundImage!=='none')return 'image'
    if(!transparent(cur.style.backgroundColor))return cur.style.backgroundColor
  }
  let root=rec
  while(root.parent&&root.parent.doc===rec.doc)root=root.parent
  if(backdropCache.has(root))return backdropCache.get(root)
  let color='rgb(255, 255, 255)'
  for(const el of [rec.doc.body,rec.doc.documentElement]){
    if(!el)continue
    const cs=rec.win.getComputedStyle(el)
    if(cs.backgroundImage!=='none'){color='image';break}
    if(!transparent(cs.backgroundColor)){color=cs.backgroundColor;break}
  }
  backdropCache.set(root,color)
  return color
}

export function pseudoPaint(rec){
  if(pseudoPaintCache.has(rec))return pseudoPaintCache.get(rec)
  let result=false
  if(rec.parent?.children.length>60&&rec.el.textContent.trim()){
    pseudoPaintCache.set(rec,false)
    return false
  }
  for(const pseudo of ['::before','::after']){
    const cs=rec.win.getComputedStyle(rec.el,pseudo)
    if(!cs.content||cs.content==='none'||cs.content==='normal'||cs.display==='none'||cs.visibility!=='visible')continue
    const empty=cs.content==='""'||cs.content==="''"
    if(!empty||(cs.backgroundImage!=='none'&&gradientPainted(cs.backgroundImage))||cs.borderImageSource!=='none'||borderPainted(cs)||
      (cs.maskImage&&cs.maskImage!=='none')||(cs.webkitMaskImage&&cs.webkitMaskImage!=='none')){result=true;break}
  }
  pseudoPaintCache.set(rec,result)
  return result
}
// Paint on the element's own box, leaving out ::before and ::after.
export function boxPainted(rec){
  const s=rec.style
  return (s.backgroundImage!=='none'&&gradientPainted(s.backgroundImage))||s.borderImageSource!=='none'||shadowPainted(s.boxShadow)||borderPainted(s)||outlinePainted(s)||
    !transparent(s.backgroundColor)
}
export function paintDeclared(rec){
  if(declaredCache.has(rec))return declaredCache.get(rec)
  const result=boxPainted(rec)||pseudoPaint(rec)
  declaredCache.set(rec,result)
  return result
}
export function paintVisible(rec){
  if(paintCache.has(rec))return paintCache.get(rec)
  let result=false
  if(boxVisible(rec)&&rec.display!=='contents'){
    const s=rec.style
    if((s.backgroundImage!=='none'&&gradientPainted(s.backgroundImage))||s.borderImageSource!=='none'||shadowPainted(s.boxShadow)||borderPainted(s)||outlinePainted(s))result=true
    else if(pseudoPaint(rec))result=true
    else if(!transparent(s.backgroundColor))result=s.backgroundColor!==backdrop(rec)
  }
  paintCache.set(rec,result)
  return result
}

// Content below the fold of a vertical scroller is one scroll away and must stay
// selectable. Sideways scrollers are carousels: slides outside the frame are offstage.
function clipBox(rec){
  if(rec.display==='contents')return null
  const cut=v=>v==='hidden'||v==='clip'
  const x=rec.style.overflowX!=='visible',y=cut(rec.style.overflowY)
  if(!x&&!y)return null
  return {left:x?rec.box.left:-Infinity,right:x?rec.box.right:Infinity,top:y?rec.box.top:-Infinity,bottom:y?rec.box.bottom:Infinity}
}

function verticalScroller(rec){
  for(let cur=rec;cur;cur=cur.parent){
    if(cur.doc!==rec.doc)break
    if(['auto','scroll'].includes(cur.style.overflowY))return cur
  }
  return null
}

export function clippedBox(rec){
  if(clipCache.has(rec))return clipCache.get(rec)
  const scroller=verticalScroller(rec)
  let box={...rec.box},pastScroller=false
  const fixed=rec.style.position==='fixed'
  for(let cur=rec;cur;cur=cur.parent){
    if(cur.doc!==rec.doc)break
    if(fixed&&cur!==rec&&cur.style.transform==='none'&&cur.style.filter==='none'&&cur.style.perspective==='none'&&!(cur.style.contain||'').includes('paint')&&!(cur.style.contain||'').includes('layout'))continue
    const clip=clipBox(cur)
    if(clip){
      box=intersection(box,{left:clip.left,right:clip.right,
        top:pastScroller?-Infinity:clip.top,bottom:pastScroller?Infinity:clip.bottom})
    }
    if(cur===scroller)pastScroller=true
  }
  if(rec.embedded){
    box=intersection(box,{left:0,top:scroller?-Infinity:0,right:rec.win.innerWidth,bottom:scroller?Infinity:rec.win.innerHeight})
  }
  if(rec.rootClip){
    const clip=rec.rootClip
    box=intersection(box,scroller?{left:clip.left,right:clip.right,top:-Infinity,bottom:Infinity}:clip)
  }
  clipCache.set(rec,box)
  return box
}

function obscuredByOpacity(rec){
  if(number(rec.style.opacity)===0)return true
  const key=rec.parent||rec
  if(opacityCache.has(key))return opacityCache.get(key)
  let result=false
  for(let cur=rec.parent;cur;cur=cur.parent){
    if(cur.doc!==rec.doc)break
    if(number(cur.style.opacity)===0){result=true;break}
  }
  opacityCache.set(key,result)
  return result
}

function hasClip(rec){
  if(rec.embedded)return true
  for(let cur=rec;cur;cur=cur.parent){
    if(cur.doc!==rec.doc)break
    if(clipBox(cur))return true
  }
  const clip=rec.rootClip
  return !!clip&&(clip.left!==-Infinity||clip.right!==Infinity||clip.top!==-Infinity||clip.bottom!==Infinity)
}

export function boxVisible(rec){
  if(!rec)return false
  if(boxCache.has(rec))return boxCache.get(rec)
  let result=false
  if(rec&&rec.display!=='none'&&(rec.style.visibility==='visible'||rec.style.visibility==='collapse')&&
    !obscuredByOpacity(rec)&&!rec.el.hidden){
    if(rec.display==='contents')result=true
    else if(rec.box.width>1&&rec.box.height>1&&rec.box.right>=0){
      if(!hasClip(rec))result=true
      else{
        const visible=clippedBox(rec)
        const width=Math.max(0,visible.right-visible.left),height=Math.max(0,visible.bottom-visible.top)
        const sliverX=rec.box.width>=2&&width<2,sliverY=rec.box.height>=2&&height<2
        result=!sliverX&&!sliverY&&area(visible)>1
      }
    }
  }
  boxCache.set(rec,result)
  return result
}

export function textColorVisible(rec){
  const color=rec.style.color
  const cacheable=rec.style.backgroundImage==='none'&&transparent(rec.style.backgroundColor)
  const key=rec.parent||rec
  let map=cacheable?textColorCache.get(key):null
  if(map?.has(color))return map.get(color)
  let result=true
  if(transparent(color))result=false
  else{
    for(let cur=rec;cur;cur=cur.parent){
      if(cur.doc!==rec.doc)break
      if(cur.style.backgroundImage!=='none')break
      const bg=cur.style.backgroundColor
      if(!transparent(bg)){result=bg!==color;break}
    }
  }
  if(cacheable){
    if(!map)textColorCache.set(key,map=new Map())
    map.set(color,result)
  }
  return result
}

function textNodeRects(rec,node){
  const range=rec.doc.createRange()
  range.selectNodeContents(node)
  return [...range.getClientRects()].map(r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height}))
}

function simpleTextNodes(rec){
  if(rec.el.childElementCount||rec.embedded||rec.display==='contents')return null
  const s=rec.style
  if(s.display==='none'||(s.visibility!=='visible'&&s.visibility!=='collapse')||rec.el.hidden)return null
  if(rec.box.width<=1||rec.box.height<=1||rec.box.right<0)return null
  if(hasClip(rec)||obscuredByOpacity(rec))return null
  if(number(s.fontSize)<1||number(s.textIndent)!==0||!textColorVisible(rec))return null
  const found=[]
  for(const node of rec.el.childNodes){
    if(node.nodeType===3&&node.data.trim())found.push(node)
  }
  return found
}

export function visibleTextNodes(rec){
  if(textCache.has(rec))return textCache.get(rec)
  const simple=simpleTextNodes(rec)
  if(simple){textCache.set(rec,simple);return simple}
  const found=[]
  if(boxVisible(rec)&&textColorVisible(rec)){
    const simple=!hasClip(rec)&&number(rec.style.textIndent)===0
    const clip=simple?null:clippedBox(rec)
    if(number(rec.style.fontSize)>=1){
      for(const node of rec.el.childNodes){
        if(node.nodeType!==3||!node.data.trim())continue
        if(simple){found.push(node);continue}
        const hit=textNodeRects(rec,node).some(r=>r.width>.5&&r.height>.5&&area(intersection(r,clip))>.5)
        if(hit)found.push(node)
      }
    }
  }
  textCache.set(rec,found)
  return found
}

export function visiblePseudo(rec,pseudo,byElement){
  let cache=pseudoCache.get(rec)
  if(cache?.has(pseudo))return cache.get(pseudo)
  const result=readPseudo(rec,pseudo,byElement)
  if(!cache)pseudoCache.set(rec,cache=new Map())
  cache.set(pseudo,result)
  return result
}

function readPseudo(rec,pseudo,byElement){
  const cs=rec.win.getComputedStyle(rec.el,pseudo)
  const content=cs.content
  if(!content||content==='none'||content==='normal'||cs.display==='none'||cs.visibility!=='visible'||number(cs.opacity)===0)return null
  if(number(cs.fontSize)<1)return null
  if(!boxVisible(rec))return null
  if(transparent(cs.color))return null
  const raw=content.replace(/^"|"$/g,'').replace(/^'|'$/g,'')
  const art=cs.backgroundImage!=='none'||cs.borderImageSource!=='none'||number(cs.borderTopWidth)>0||
    (cs.maskImage&&cs.maskImage!=='none')||(cs.webkitMaskImage&&cs.webkitMaskImage!=='none')
  return {content:raw,art,style:cs,element:byElement?.get(rec.el)}}

export function visibleText(rec,byElement){
  return visibleTextNodes(rec).length>0||['::before','::after'].some(p=>{
    const pseudo=visiblePseudo(rec,p,byElement)
    return pseudo&&(pseudo.content||pseudo.art)
  })
}