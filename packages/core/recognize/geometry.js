const originals=new WeakMap()

const plain=r=>({left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,x:r.left,y:r.top})

export function rawRect(el){
  const read=originals.get(el)||el.getBoundingClientRect.bind(el)
  return read()
}

function toRoot(doc,rect,root){
  if(doc===root)return plain(rect)
  const win=doc.defaultView
  const frame=win?.frameElement
  if(!frame)return plain(rect)
  const outer=rawRect(frame)
  const sx=outer.width/(win.innerWidth||outer.width||1)
  const sy=outer.height/(win.innerHeight||outer.height||1)
  return toRoot(frame.ownerDocument,{left:outer.left+rect.left*sx,top:outer.top+rect.top*sy,
    right:outer.left+rect.right*sx,bottom:outer.top+rect.bottom*sy,
    width:rect.width*sx,height:rect.height*sy},root)
}

// Geometry inside a frame is local. Editor overlays and the public tree use the
// root document's coordinates, so expose the translated rect on recognized nodes.
export function exposeFrameRects(observation,root){
  for(const rec of observation.records){
    const el=rec.el
    if(el.ownerDocument===root||originals.has(el))continue
    originals.set(el,el.getBoundingClientRect.bind(el))
    el.getBoundingClientRect=()=>toRoot(el.ownerDocument,originals.get(el)(),root)
  }
}