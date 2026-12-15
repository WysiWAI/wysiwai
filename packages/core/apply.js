import {selector} from './recognize/layers.js'
import {material,applyFilters} from './materials.js'

export const css=el=>el.ownerDocument.defaultView.getComputedStyle(el)
export const round=n=>Number(n.toFixed(2))
export function fingerprint(el){
  return [el.localName,el.getAttribute('aria-label')||el.getAttribute('alt')||'',
    el.textContent.trim().replace(/\s+/g,' ').slice(0,80)].join('|')
}
export function elementRow(node,property,label,from,to){
  return {selector:selector(node.el),fingerprint:fingerprint(node.el),name:node.name,property,label,from:String(from),to}
}
export function geometry(el,rows){
  const key=selector(el)
  const offset=k=>parseFloat(rows.find(r=>r.selector===key && r.property===k)?.to)||0
  const r=el.getBoundingClientRect()
  return {x:offset('x'),y:offset('y'),width:round(r.width),height:round(r.height)}
}
export const captions={x:'横移',y:'纵移',width:'宽度',height:'高度'}
export function layoutRows(node,start,changes){
  return Object.entries(changes).map(([k,v])=>elementRow(node,k,captions[k],
    (k==='x'||k==='y'?0:start[k])+'px',round(v)+'px'))
}

export function painter(doc,config){
  const undo=[]
  const missing=new Set()
  const restore=()=>{
    while(undo.length)undo.pop()()
  }
  function set(el,prop,value){
    const old=el.getAttribute('style')
    undo.push(()=>old==null?el.removeAttribute('style'):el.setAttribute('style',old))
    el.style.setProperty(prop,value,'important')
  }
  function render(rows){
    restore()
    missing.clear()
    const groups=new Map()
    for(const r of rows){
      if(r.group)continue
      if(r.variable){
        for(const el of doc.querySelectorAll(r.selector))set(el,r.variable,r.to)
        continue
      }
      if(!groups.has(r.selector)){
        let el
        try{el=doc.querySelector(r.selector)}catch{}
        if(!el||r.fingerprint&&fingerprint(el)!==r.fingerprint){
          missing.add(r.selector)
          continue
        }
        groups.set(r.selector,{})
      }
      groups.get(r.selector)[r.property]=r.to
    }
    for(const [path,props] of groups){
      const el=doc.querySelector(path)
      if(!el)continue
      const cs=css(el)
      const {x,y,width,height,...styles}=props
      if(x || y || width || height){
        if(cs.display==='inline')set(el,'display','inline-block')
        if(x || y){
          const [tx='0px',ty='0px']=cs.translate==='none'?[]:cs.translate.split(' ')
          set(el,'translate','calc('+tx+' + '+(x || '0px')+') calc('+ty+' + '+(y || '0px')+')')
        }
        if(width || height)set(el,'box-sizing','border-box')
        if(width)set(el,'width',width)
        if(height)set(el,'height',height)
      }
      const fx={}
      for(const [key,value] of Object.entries(styles)){
        if(key.startsWith('filter.'))fx[key.slice(7)]=value
        else set(el,key,value)
      }
      if(Object.keys(fx).length)applyFilters(material(el,config),fx,set,undo,path)
    }
  }
  return {render,restore,missing}
}
