import {rawRect} from './geometry.js'
import {setRoot} from './selector.js'

const skip='script,style,template,link,br,option,datalist,noscript,wysiwai-paper,wysiwai-ink'
const stock='defs,symbol,style,title,desc,metadata'
// An icon sprite holds shapes for other places to use and draws nothing itself.
const sprite=el=>el.localName==='svg'&&el.childElementCount>0&&[...el.children].every(c=>c.matches(stock))
const opaque='img,svg,video,canvas,picture,input,textarea,select'

export function observe(doc,config={}){
  const records=[],byElement=new Map(),roots=[]
  const rootClips=new Map()
  const hidden=config.hide||[]
  function ignored(el){
    if(el.matches(skip)||sprite(el))return true
    return hidden.some(s=>{try{return el.matches(s)}catch{return false}})
  }
  function rootClip(doc,win){
    if(rootClips.has(doc))return rootClips.get(doc)
    const clip={left:-Infinity,top:-Infinity,right:Infinity,bottom:Infinity}
    for(const el of [doc.documentElement,doc.body]){
      if(!el)continue
      const cs=win.getComputedStyle(el)
      if(['hidden','clip'].includes(cs.overflowX)){clip.left=0;clip.right=win.innerWidth}
      if(['hidden','clip'].includes(cs.overflowY)){clip.top=0;clip.bottom=win.innerHeight}
    }
    rootClips.set(doc,clip)
    return clip
  }
  function visit(el,parent,bucket,embedded){
    if(ignored(el))return
    const win=el.ownerDocument.defaultView
    const style=win.getComputedStyle(el)
    if(style.display==='none')return
    const r=rawRect(el)
    const rec={el,doc:el.ownerDocument,win,parent,children:[],embedded,
      root:el.getRootNode?.(),box:{left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height},
      style,display:style.display,tag:el.localName,rootClip:rootClip(el.ownerDocument,win)}
    records.push(rec);byElement.set(el,rec);bucket.push(rec)
    setRoot(el,doc)
    if(el.matches(opaque))return
    if(el.localName==='iframe'){
      let frameDoc
      try{frameDoc=el.contentDocument}catch{}
      if(frameDoc?.body)visitChildren(frameDoc.body,rec,rec.children,true)
      return
    }
    const shadow=el.shadowRoot
    if(shadow){
      visitChildren(shadow,rec,rec.children,embedded)
      visitChildren(el,rec,rec.children,embedded)
    }else visitChildren(el,rec,rec.children,embedded)
  }
  function visitChildren(parent,rec,bucket,embedded){
    for(const child of parent.children)visit(child,rec,bucket,embedded)
  }
  if(doc.body)visitChildren(doc.body,null,roots,false)
  return {records,byElement,roots,doc}
}
