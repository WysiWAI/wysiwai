import {trText} from '../locales/index.js'
import {material} from '../materials.js'

const control='button,a,summary,[role=button],[role=tab]'
const skip='script,style,template,link,br,option,datalist,wysiwai-paper,wysiwai-ink'
const names=()=>({text:trText('groupsText'),image:trText('navigatorImage'),button:trText('layersButton'),box:trText('layersCard')})
const compact=s=>s?.replace(/\s+/g,' ').trim() || ''
const ownText=el=>compact([...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' '))
const short=s=>s.length>16?s.slice(0,16)+'…':s
const maskOf=cs=>[cs.maskImage,cs.webkitMaskImage].some(v=>v&&v!=='none')
function shownBox(el,win){
  const r=el.getBoundingClientRect()
  if(el.hidden||r.width<=1||r.height<=1)return false
  const cs=win.getComputedStyle(el)
  return cs.display!=='none' && cs.visibility==='visible' && cs.opacity!=='0'
}

function drawn(el,win){
  if(!shownBox(el,win))return false
  if(el.matches('img,svg,video,canvas,picture'))return true
  const cs=win.getComputedStyle(el)
  return maskOf(cs) || cs.backgroundImage!=='none' || cs.backgroundColor!=='rgba(0, 0, 0, 0)' || cs.borderImageSource!=='none'
}

function label(el){
  const own=el.title || el.getAttribute('aria-label') || el.getAttribute('alt')
  if(own)return short(compact(own))
  for(const sib of [el.nextElementSibling,el.previousElementSibling]){
    const t=compact(sib?.innerText)
    if(t)return short(t)
  }
  const owner=el.parentElement
  const t=compact(owner?.getAttribute('aria-label') || owner?.title || owner?.innerText)
  return t?short(t):''
}

export function selector(el){
  const path=[]
  for(let cur=el;cur;cur=cur.parentElement){
    if(cur.id && cur.ownerDocument.querySelectorAll('#'+CSS.escape(cur.id)).length===1){
      path.unshift('#'+CSS.escape(cur.id))
      break
    }
    for(const attr of ['data-st','data-key','data-id']){
      if(!cur.hasAttribute(attr))continue
      const key=cur.localName+'['+attr+'="'+CSS.escape(cur.getAttribute(attr))+'"]'
      if(cur.ownerDocument.querySelectorAll(key).length===1)return [key,...path].join(' > ')
    }
    const tag=cur.localName
    let n=1
    for(let prev=cur.previousElementSibling;prev;prev=prev.previousElementSibling){
      if(prev.localName===tag)n++
    }
    path.unshift(tag+':nth-of-type('+n+')')
    if(tag==='body')break
  }
  return path.join(' > ')
}

export function tree(doc,config){
  const nodes=new Map()
  const configured=new Map()
  for(const rule of [...config.targets,...config.layers]){
    let list
    try {list=doc.querySelectorAll(rule.selector)} catch {continue}
    list.forEach((el,i)=>configured.set(el,{
      ...rule,name:rule.name && rule.name+(list.length>1?' '+(i+1):'')
    }))
  }
  const roots=[]
  const seenArt=new Set()
  function visit(el,parent){
    if(config.hide.some(s=>{try{return el.matches(s)}catch{return false}}) || el.matches(skip) || seenArt.has(el))return
    const cs=doc.defaultView.getComputedStyle(el)
    if(cs.display==='none' || cs.opacity==='0')return
    const rule=configured.get(el)
    const r=el.getBoundingClientRect()
    const visible=r.width>1 && r.height>1 && cs.visibility==='visible'
    const win=doc.defaultView
    const isButton=el.matches(control)
    const icon=maskOf(cs) && !el.childElementCount
    const media=el.matches('img,svg,video,canvas,picture,input,textarea,select,iframe') || icon
    const own=ownText(el)

    const text=compact(isButton?el.innerText:el.textContent)
    const parts=isButton && [...el.children].some(c=>drawn(c,win))
    const single=isButton && !parts && (!text || text===own || [...el.children].some(c=>!c.childElementCount && compact(c.textContent)===text))
    const asset=visible?material(el,config,cs):null
    if(asset && asset.target!==el)seenArt.add(asset.target)
    const ink=!!own && /[\p{L}\p{N}\p{S}]/u.test(own)

    const picture=!!asset && asset.target===el && !asset.pseudo && /url\(/.test(cs.backgroundImage) && !el.childElementCount && text.length<=2
    const paint=cs.backgroundColor!=='rgba(0, 0, 0, 0)' || cs.boxShadow!=='none' ||
      parseFloat(cs.borderTopWidth)>0 || parseFloat(cs.borderLeftWidth)>0
    const meaningful=rule || el.matches('ul,ol') && el.children.length>1 || ink || media || single || asset || paint || el.matches('section,article,nav,header,aside,footer,[role=group],.card')
    if(visible && meaningful && !rule?.skip){
      const type=media && !el.matches('input,textarea,select,iframe') || picture?'image':isButton?'button':media || (asset && !text)?'image':ink?'text':'box'
      const labelled=doc.getElementById(el.getAttribute('aria-labelledby'))?.textContent
      const words=parts?compact([...el.children].filter(c=>shownBox(c,win)&&!drawn(c,win)).map(c=>c.innerText).join(' ')):''
      const fallback=ink&&!picture?own:el.getAttribute('aria-label') || el.alt || labelled || el.placeholder || words || text
      const caption=compact(fallback)
      const typeName=el.matches('ol,ul')?trText('layersList'):el.matches('li')?trText('layersListItem'):names()[type]
      const round=parseFloat(cs.borderTopLeftRadius)>=r.width*.3
      const drawnName=icon||picture?(icon?trText('layersIcon'):round?trText('layersAvatar'):trText('navigatorImage'))+(label(el)?' · '+label(el):''):''
      const role=!drawnName&&ink&&caption.length===1&&/^[A-Za-z]$/.test(caption)
        ?(el.title||el.getAttribute('aria-label')||el.parentElement?.title||parent?.name||trText('layersMember'))+' · '+caption:''
      const name=rule?.name || drawnName || role || (el.matches('ul,ol')?trText('layersListAlt')+el.children.length+trText('arrangeItems'):
        /[一-龥]/.test(caption)?short(caption):typeName+(caption?' · '+short(caption):''))
      const node={el,search:compact(fallback),name,type,parent,children:[],asset,text:!picture && (ink || single && !!text),
        leaf:single || media || picture || (ink && !el.children.length) || (!text && !!asset),configured:!!rule}
      nodes.set(el,node)
      ;(parent?.children || roots).push(node)
      parent=node
    }
    if(media || (single && visible))return
    for(const child of el.children)visit(child,parent)
  }
  for(const child of doc.body.children)visit(child,null)
  return {nodes,roots}
}

export function ancestors(node){
  const path=[]
  for(let n=node;n;n=n.parent)path.unshift(n)
  return path
}

export function hit(doc,nodes,x,y,whole){

  let el=doc.elementFromPoint(x,y)
  if(!el)return
  if(!whole){
    const caret=doc.caretPositionFromPoint?.(x,y)
    if(caret?.offsetNode.nodeType===3 && el.contains(caret.offsetNode)){
      const r=doc.createRange()
      r.selectNodeContents(caret.offsetNode)
      if([...r.getClientRects()].some(b=>b.left<=x&&x<=b.right&&b.top<=y&&y<=b.bottom))el=caret.offsetNode.parentElement
    }
    const top=el
    for(const sub of top.querySelectorAll('*')){
      if(!nodes.has(sub) || !el.contains(sub))continue
      const r=sub.getBoundingClientRect()
      if(x>=r.left && y>=r.top && x<=r.right && y<=r.bottom)el=sub
    }
  }
  if(!whole&&el&&!nodes.get(el)?.leaf){
    const win=doc.defaultView
    const scale=win.frameElement?.getBoundingClientRect().width/win.innerWidth||1
    if(scale<1){
      let nearest=3.1/scale,found
      for(const sub of el.querySelectorAll('*')){
        const n=nodes.get(sub)
        if(!n?.text||!n.leaf)continue
        const r=sub.getBoundingClientRect()
        if(r.height*scale>12)continue
        const distance=Math.hypot(Math.max(0,x-r.right,r.left-x),Math.max(0,y-r.bottom,r.top-y))
        if(distance<nearest){nearest=distance;found=n}
      }
      if(found)return found
    }
  }
  let candidate
  for(;el;el=el.parentElement){
    const n=nodes.get(el)
    if(!n)continue
    candidate ||= n
    if(!whole || n.configured)return n
  }
  return candidate
}

export function enclosed(nodes,box){
  const found=[]
  for(const n of nodes.values()){
    if(found.some(a=>a.contains(n.el)))continue
    const r=n.el.getBoundingClientRect()
    if(r.left>=box.left-1 && r.top>=box.top-1 && r.right<=box.right+1 && r.bottom<=box.bottom+1)found.push(n.el)
  }
  return found
}
