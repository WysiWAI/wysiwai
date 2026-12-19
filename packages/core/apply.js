import {trText} from './locales/index.js'
import {applyEffects} from './effects/model.js'
import {paintImage} from './image/paint.js'
import {setFragment} from './text/text.js'
import {identity,match} from './recognize/identity.js'
import {selector,resolve} from './recognize/layers.js'
import {material,applyFilters} from './materials.js'

export const css=el=>el.ownerDocument.defaultView.getComputedStyle(el)
export const round=n=>Number(n.toFixed(2))
export {fingerprint} from './recognize/identity.js'
export function elementRow(node,property,label,from,to){
  const ref=identity(node.el)
  return {selector:selector(node.el),identity:ref,fingerprint:ref.fingerprint,name:node.name,property,label,from:String(from),to}
}
export function geometry(el,rows){
  const key=selector(el)
  const offset=k=>parseFloat(rows.find(r=>r.selector===key && r.property===k)?.to)||0
  const r=extent(el)
  return {x:offset('x'),y:offset('y'),width:round(r.width),height:round(r.height)}
}
export const captions=()=>({x:trText('applyOffsetX'),y:trText('applyOffsetY'),width:trText('applyWidth'),height:trText('applyHeight')})
export function layoutRows(node,start,changes){
  return Object.entries(changes).map(([k,v])=>elementRow(node,k,captions()[k],
    (k==='x'||k==='y'?0:start[k])+'px',round(v)+'px'))
}

// The inspector measures painted pixels. CSS translate uses parent coordinates,
// while width and height also include the element's own scale.
function scaleOf(el){
  let x=1,y=1,tilted=false
  for(let n=el;n;n=n.parentElement){
    const cs=css(n)
    if(cs.transform!=='none'){
      const matrix=new DOMMatrixReadOnly(cs.transform)
      if(matrix.is2D){
        x*=Math.hypot(matrix.a,matrix.b)||1
        y*=Math.hypot(matrix.c,matrix.d)||1
        tilted||=Math.abs(matrix.b)>.0001||Math.abs(matrix.c)>.0001
      }
    }
    if(cs.rotate&&!/^(none|0deg)$/.test(cs.rotate))tilted=true
    if(cs.scale&&cs.scale!=='none'){
      const [a,b=a]=cs.scale.split(' ').map(Number)
      if(a>0&&b>0){x*=a;y*=b}
    }
  }
  return {x,y,tilted}
}
// A box set at an angle covers more of the page than its own size. People mean its own size.
export function extent(el){
  const r=el.getBoundingClientRect(),scale=scaleOf(el)
  if(!scale.tilted||el.offsetWidth===undefined)return {width:r.width,height:r.height}
  const cs=css(el)
  const own=(key,sides,whole)=>Number.isFinite(parseFloat(cs[key]))?parseFloat(cs[key])+(cs.boxSizing==='border-box'?0:edges(cs,sides)):whole
  return {width:own('width',['Left','Right'],el.offsetWidth)*scale.x,height:own('height',['Top','Bottom'],el.offsetHeight)*scale.y}
}
const edges=(cs,sides)=>sides.reduce((sum,k)=>sum+parseFloat(cs['padding'+k])+parseFloat(cs['border'+k+'Width']),0)
function translation(el,cs,x,y){
  const parent=scaleOf(el.parentElement)
  const parts=cs.translate==='none'?[]:cs.translate.match(/calc\([^)]*\)|\S+/g)
  const [tx='0px',ty='0px',tz]=parts
  const add=(base,delta,factor)=>'calc('+base+' + '+((parseFloat(delta)||0)/factor)+'px)'
  return [add(tx,x,parent.x),add(ty,y,parent.y),tz].filter(Boolean).join(' ')
}

export function dimensions(el,key,value){
  const out={},cs=css(el),wide=key==='width'
  const scale=scaleOf(el)
  const sides=wide?['Left','Right']:['Top','Bottom']
  const extra=cs.boxSizing==='border-box'?0:edges(cs,sides)
  const size=Math.max(0,parseFloat(value)/(wide?scale.x:scale.y)-extra)
  const max=cs.getPropertyValue('max-'+key),min=cs.getPropertyValue('min-'+key)
  if(max!=='none'&&(!max.endsWith('px')||parseFloat(max)<size))out['max-'+key]='none'
  if(min!=='auto'&&(!min.endsWith('px')||parseFloat(min)>size))out['min-'+key]='0px'
  const outer=el.parentElement&&css(el.parentElement)
  if(/flex/.test(outer?.display)&&/^row/.test(outer.flexDirection)===wide){
    if(cs.flexGrow!=='0')out['flex-grow']='0'
    if(cs.flexShrink!=='0')out['flex-shrink']='0'
    if(cs.flexBasis!=='auto')out['flex-basis']='auto'
    if(min==='auto')out['min-'+key]='0px'
  }
  if(wide&&el.textContent.trim()){
    if(cs.whiteSpace==='nowrap'&&cs.textOverflow!=='ellipsis')out['white-space']='normal'
    if(cs.wordBreak==='keep-all'&&cs.overflowWrap==='normal')out['overflow-wrap']='anywhere'
  }
  out[key]=Number(size.toFixed(5))+'px'
  return out
}

export function painter(doc,config){
  const undo=[]
  let serial=0
  const missing=new Set()
  const restore=()=>{
    while(undo.length)undo.pop()()
  }
  function set(el,prop,value){
    const old=el.getAttribute('style')
    const tag='data-wysiwai-style-'+(++serial)
    el.setAttribute(tag,'')
    el.style.setProperty(prop,value,'important')
    const applied=el.getAttribute('style')
    undo.push(()=>{
      const targets=el.isConnected?[el]:[el,...doc.querySelectorAll('['+tag+']')]
      for(const target of targets){
        target.removeAttribute(tag)
        if(target!==el&&target.getAttribute('style')!==applied)continue
        if(old==null)target.removeAttribute('style')
        else target.setAttribute('style',old)
      }
    })
  }
  function render(rows){
    restore()
    missing.clear()
    const groups=new Map()
    for(const r of rows){
      if(r.group)continue
      if(r.property==='annotation'){
        if(!match(doc,r))missing.add(r.selector)
        continue
      }
      if(r.variable){
        let els=[]
        try{els=[...doc.querySelectorAll(r.selector)]}catch{const one=resolve(doc,r.selector);if(one)els=[one]}
        for(const el of els)set(el,r.variable,r.to)
        continue
      }
      if(!groups.has(r.selector)){
        const el=match(doc,r)
        if(!el){
          missing.add(r.selector)
          continue
        }
        groups.set(r.selector,{})
      }
      groups.get(r.selector)[r.property]=r.to
      if(r.property==='image'&&r.hideText)groups.get(r.selector).color='transparent'
    }
    for(const [path,props] of groups){
      const el=resolve(doc,path)
      if(!el)continue
      const cs=css(el)
      const {x,y,width,height,image,crop,effects,...styles}=props
      if(image||crop)paintImage(el,{image,crop},set,undo,config)
      if(x || y || width || height){
        if(cs.display==='inline')set(el,'display','inline-block')
        if(x||y)set(el,'translate',translation(el,cs,x,y))
        if(width||height){
          for(const k of Object.keys(styles))if(k.startsWith('padding')){
            set(el,k,styles[k])
            delete styles[k]
          }
          for(const [key,value] of Object.entries({width,height})){
            if(value)for(const [k,v] of Object.entries(dimensions(el,key,value)))set(el,k,v)
          }
        }
      }
      const fx={}
      for(const [key,value] of Object.entries(styles)){
        if(key.startsWith('text.')||key==='placeholder'||key==='alt'){
          if(!setFragment(el,key,value,undo,set))missing.add(path)
        }
        else if(key.startsWith('filter.'))fx[key.slice(7)]=value
        else set(el,key,value)
      }
      if(Object.keys(fx).length)applyFilters(material(el,config),fx,set,undo,path)
      if(effects)applyEffects(el,path,effects,config,set,undo)
    }
  }
  return {render,restore,missing}
}
