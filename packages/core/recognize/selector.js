const attrs=['id','data-key','data-id','data-st']
const rootDocs=new WeakMap()
export const setRoot=(el,doc)=>rootDocs.set(el,doc)
const unique=(root,selector)=>{try{return root.querySelectorAll(selector).length===1}catch{return false}}

function localSelector(el,root){
  const path=[]
  for(let cur=el;cur;cur=cur.parentElement){
    if(cur.id){
      const id='#'+CSS.escape(cur.id)
      if(unique(root,id)){path.unshift(id);break}
    }
    for(const attr of attrs.slice(1)){
      if(!cur.hasAttribute(attr))continue
      const key=cur.localName+'['+attr+'="'+CSS.escape(cur.getAttribute(attr))+'"\]'
      if(unique(root,key)){path.unshift(key);return path.join(' > ')}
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

export function selector(el,root=rootDocs.get(el)||el?.ownerDocument){
  if(!el?.localName||!root)return ''
  const rootNode=el.getRootNode?.()||el.ownerDocument
  const local=localSelector(el,el.isConnected?rootNode:el.ownerDocument)
  if(rootNode?.host)return selector(rootNode.host,root)+' >>> '+local
  if(el.ownerDocument!==root){
    const frame=el.ownerDocument?.defaultView?.frameElement
    if(frame)return selector(frame,root)+' >>> '+local
  }
  return local
}

export function resolve(root,path){
  if(!root||!path)return null
  let current=root,value=null
  const parts=path.split(' >>> ')
  for(let i=0;i<parts.length;i++){
    const part=parts[i]
    try{
      if(current.host&&!part.startsWith('#')&&!part.includes('['))value=current.querySelector(':scope > '+part)||current.querySelector(part)
      else value=current.querySelector(part)
    }catch{
      try{value=current.querySelector(part)}catch{return null}
    }
    if(!value)return null
    if(i===parts.length-1)return value
    current=value.shadowRoot||value.contentDocument
    if(!current)return null
  }
  return value
}