import {load} from '../assets/assets.js'
import {trText as t} from '../locales/index.js'

function url(value){
  const m=value?.match(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]+))\s*\)/)
  return m&&(m[1]??m[2]??m[3])
}
// currentSrc can still point at the just-revoked preview during undo.
const revoked=new WeakMap()
export function target(el){
  const win=el.ownerDocument.defaultView
  if(el.matches('picture'))el=el.querySelector('img')
  if(!el)return
  if(el.matches('img')){
    const src=el.currentSrc
    return {el,kind:'img',src:src&&src!==revoked.get(el)?src:el.src}
  }
  if(el.matches('svg'))return {el,kind:'svg',src:''}
  const ink=el.querySelector(':scope > wysiwai-ink')
  if(ink)return {el,kind:'maskImage',src:url(win.getComputedStyle(ink).maskImage)}
  const cs=win.getComputedStyle(el)
  for(const k of ['maskImage','borderImageSource','backgroundImage']){
    const src=url(cs[k])
    if(src)return {el,kind:k,src}
  }
  for(const pseudo of ['::before','::after']){
    const style=win.getComputedStyle(el,pseudo)
    const src=url(style.backgroundImage)||url(style.content)
    if(src)return {el,kind:pseudo,src,content:!!url(style.content)}
  }
}

function attr(el,key,value,undo){
  const old=el.getAttribute(key)
  undo.push(()=>old==null?el.removeAttribute(key):el.setAttribute(key,old))
  if(value===null)el.removeAttribute(key)
  else el.setAttribute(key,value)
}
let counter=0
export function paintImage(node,props,set,undo,config){
  const info=target(node)||{el:node,kind:'box'}
  if(!info)return
  const {el,kind,src,content}=info
  const doc=el.ownerDocument
  let crop={}
  try{crop=JSON.parse(props.crop||'{}')||{}}catch{}
  const {x=50,y=50,zoom=1,fit='cover'}=crop
  const position=x+'% '+y+'%'
  const size=zoom===1?fit:(zoom*100)+'% auto'
  const id=props.image
  let valid=true,objectURL
  undo.push(()=>{
    valid=false
    if(!objectURL)return
    if(kind==='img'&&el.currentSrc===objectURL)revoked.set(el,objectURL)
    URL.revokeObjectURL(objectURL)
  })
  const token=String(++counter)
  function style(pseudo){
    const sheet=doc.createElement('style')
    const host=el.getRootNode?.()
    ;(host&&host!==doc&&host.append?host:doc.head).append(sheet)
    undo.push(()=>sheet.remove())
    attr(el,'data-wysiwai-art',token,undo)
    sheet.sheet.insertRule('[data-wysiwai-art="'+token+'"]'+pseudo+'{}')
    return sheet.sheet.cssRules[0].style
  }
  function apply(path){
    if(!valid||!el.isConnected)return
    const image='url("'+path+'")'
    if(kind==='img'){
      // The resolved CSS dimensions already use the correct box model and local scale.
      const {width,height}=doc.defaultView.getComputedStyle(el)
      if(id){
        for(const source of el.closest('picture')?.querySelectorAll('source')||[])attr(source,'srcset',null,undo)
        attr(el,'srcset',null,undo)
        attr(el,'src',path,undo)
      }
      if(parseFloat(width)&&parseFloat(height)){
        set(el,'width',width)
        set(el,'height',height)
      }
      set(el,'object-fit',fit)
      set(el,'object-position',position)
      if(zoom!==1){
        if(typeof CSS!=='undefined'&&CSS.supports?.('object-view-box','inset(0%)')){
          set(el,'object-view-box','inset('+[(100-100/zoom)*y/100,(100-100/zoom)*(100-x)/100,
            (100-100/zoom)*(100-y)/100,(100-100/zoom)*x/100].join('% ')+'%)')
        }else{
          set(el,'clip-path','inset(0)')
          set(el,'transform-origin',position)
          set(el,'transform','scale('+zoom+')')
        }
      }
    }else if(kind==='borderImageSource'){
      set(el.querySelector(':scope > wysiwai-paper')||el,'border-image-source',image)
    }else if(kind==='maskImage'||kind==='svg'){
      if(kind==='svg'){
        for(const child of el.children)set(child,'visibility','hidden')
        set(el,'background-color','currentColor')
      }
      const masked=el.querySelector(':scope > wysiwai-ink')||el
      set(masked,'mask-image',image)
      set(masked,'mask-position',position)
      set(masked,'mask-repeat','no-repeat')
      set(masked,'mask-size',size)
    }else{
      const rule=kind.startsWith(':')?style(kind):null
      const paper=el.querySelector(':scope > wysiwai-paper')
      const write=(k,v)=>rule?rule.setProperty(k,v,'important'):set(paper||el,k,v)
      if(content)write('content','""')
      write('background-image',image)
      write('background-position',position)
      write('background-size',size)
      write('background-repeat','no-repeat')
    }
  }
  if(!id){if(src)apply(src);return}
  load(id).then(asset=>{
    if(!valid)return
    if(!asset)throw Error()
    objectURL=URL.createObjectURL(asset.web)
    apply(objectURL)
  }).catch(()=>config.notify?.(t('missingImage')))
}
