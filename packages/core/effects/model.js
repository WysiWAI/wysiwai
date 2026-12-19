import {trText as t} from '../locales/index.js'
import {material,split as paper} from '../materials.js'

export const types=['shadow','innerShadow','glow','innerGlow','blur','backdrop']
export function fresh(type){
  const light=type==='glow'||type==='innerGlow'
  return {type,on:true,x:0,y:light?0:3,soft:light?12:8,spread:0,color:light?'#888888':'#152142',alpha:light?60:24}
}
export const presets={
  none:[],
  lift:[{...fresh('shadow'),y:2,soft:6,alpha:15}],
  raised:[{...fresh('shadow'),y:7,soft:18,alpha:30}],
  soft:[{...fresh('glow'),soft:16,spread:4,alpha:82}],
  rim:[{...fresh('glow'),soft:3,spread:2,alpha:100}]
}
export function surface(el,config){
  const asset=material(el,config)
  const layer=asset?.target||el
  const pseudo=asset?.pseudo
  const cs=el.ownerDocument.defaultView.getComputedStyle(layer,pseudo)
  const masked=cs.maskImage&&cs.maskImage!=='none'||layer.querySelector(':scope > wysiwai-ink')
  const placement=pseudo||(masked||asset?.split||layer!==el?'artwork':'self')
  const image=!!pseudo||asset?.split||layer!==el||layer.matches('img,svg,canvas,video,picture')||
    masked||cs.clipPath!=='none'||cs.backgroundImage.includes('url(')&&!el.textContent.trim()
  const plain=!image&&el.textContent.trim()&&!el.matches('button,[role=button],input,textarea')&&
    cs.backgroundColor==='rgba(0, 0, 0, 0)'&&cs.boxShadow==='none'&&!parseFloat(cs.borderTopWidth)
  return {layer,pseudo,cs,placement,mode:image?'image':plain?'text':'box'}
}
export const property=mode=>mode==='text'?'text-shadow':mode==='box'?'box-shadow':'filter'
function split(value,separator){
  const out=[]
  let depth=0,piece=''
  for(const c of value){
    if(c==='(')depth++
    if(c===')')depth--
    if(c===separator&&!depth){
      if(piece.trim())out.push(piece.trim())
      piece=''
    }else piece+=c
  }
  if(piece.trim())out.push(piece.trim())
  return out
}
const number=/^-?[\d.]+px$/
function shadow(value){
  const color=value.match(/rgba?\(([\d.,\s]+)\)/)
  if(!color)return
  const [r,g,b,a=1]=color[1].split(',').map(Number)
  const inset=value.includes('inset')
  const lengths=value.replace(color[0],'').replace('inset','').trim().split(/\s+/)
  if(lengths.length<2||lengths.length>4||!lengths.every(v=>number.test(v)))return
  const [x,y,soft=0,spread=0]=lengths.map(parseFloat)
  return {type:inset?'innerShadow':'shadow',on:true,x,y,soft,spread,
    color:'#'+[r,g,b].map(v=>v.toString(16).padStart(2,'0')).join(''),alpha:a*100}
}
export function parse(cs,mode){
  const list=[]
  const raw=cs.getPropertyValue(property(mode))
  if(mode!=='image'&&raw!=='none'){
    for(const piece of split(raw,','))list.push(shadow(piece))
  }
  for(const [css,type] of [[cs.filter,'blur'],[cs.backdropFilter,'backdrop']]){
    for(const part of split(css||'',' ')){
      if(part.startsWith('blur(')){
        const length=part.slice(5,-1)
        list.push(number.test(length)?{...fresh(type),soft:parseFloat(length)}:null)
      }else if(mode==='image'&&type==='blur'&&part.startsWith('drop-shadow('))list.push(shadow(part.slice(12,-1)))
    }
  }
  if(list.some(x=>!x))return null
  return list
}
export function describe(data){
  if(!data)return t('none')
  let parsed
  try{parsed=JSON.parse(data)}catch{return t('none')}
  const {list=[],preset}=parsed||{}
  if(preset)return t(preset)
  return list.map(f=>t(f.type)+' '+f.soft+'px'+(f.on?'':' · '+t('off'))).join(' + ')||t('none')
}
export function declaration(f,mode){
  const rgb=f.color.slice(1).match(/../g).map(v=>parseInt(v,16))
  const lengths=[f.x,f.y,f.soft]
  if(mode==='box')lengths.push(f.spread)
  const text=lengths.map(v=>v+'px').join(' ')+' rgba('+rgb.join(', ')+', '+Number((f.alpha/100).toFixed(5))+')'
  if(mode==='image')return 'drop-shadow('+text+')'
  return (f.type.startsWith('inner')?'inset ':'')+text
}
export function rules(data,cs){
  const {mode,list}=data
  const values={},layers=list.filter(f=>f.on)
  const shade=f=>f.type!=='blur'&&f.type!=='backdrop'
  if(mode!=='image')values[property(mode)]=layers.filter(shade).map(f=>declaration(f,mode)).join(', ')||'none'
  for(const [name,key] of [['filter','blur'],['backdrop-filter','backdrop']]){
    const original=split(cs.getPropertyValue(name),' ').filter(x=>x!=='none')
    const keep=original.filter(x=>!x.startsWith('blur(')&&!(key==='blur'&&mode==='image'&&x.startsWith('drop-shadow(')))
    for(const f of layers){
      if(f.type===key)keep.push('blur('+f.soft+'px)')
      else if(key==='blur'&&mode==='image'&&shade(f))keep.push(declaration(f,mode))
    }
    if(keep.join(' ')!==original.join(' '))values[name]=keep.join(' ')||'none'
  }
  return values
}
export function applyEffects(el,path,data,config,set,undo){
  const asset=material(el,config)
  if(asset?.split)paper(asset.target,set,undo)
  const {layer,pseudo,cs}=surface(el,config)
  let parsed
  try{parsed=JSON.parse(data)}catch{return}
  const values=rules(parsed,cs)
  if(!pseudo){
    // Mask the ink before filtering. A mask on the filter itself would clip the halo.
    if(cs.maskImage&&cs.maskImage!=='none'&&!layer.childNodes.length&&layer.namespaceURI.endsWith('xhtml')&&!layer.matches('img,input,video,canvas')){
      const ink=layer.ownerDocument.createElement('wysiwai-ink')
      ink.style.cssText='all:initial;position:absolute;inset:0;display:block;pointer-events:none'
      ink.style.mask=cs.mask
      ink.style.background=cs.background
      if(cs.position==='static')set(layer,'position','relative')
      set(layer,'mask-image','none')
      set(layer,'background-color','transparent')
      set(layer,'background-image','none')
      layer.append(ink)
      undo.push(()=>ink.remove())
    }
    for(const [key,value] of Object.entries(values))set(layer,key,value)
  }else{
    const doc=el.ownerDocument
    const host=el.getRootNode?.()
    const mount=host&&host!==doc&&host.append?host:doc.head
    const token='efx-'+Math.random().toString(36).slice(2,10)
    const old=el.getAttribute('data-wysiwai-efx')
    el.setAttribute('data-wysiwai-efx',token)
    const sheet=doc.createElement('style')
    mount.append(sheet)
    try{
      sheet.sheet.insertRule('[data-wysiwai-efx="'+token+'"]'+pseudo+'{}')
      for(const [k,v] of Object.entries(values))sheet.sheet.cssRules[0].style.setProperty(k,v,'important')
    }catch{sheet.remove()}
    undo.push(()=>{
      sheet.remove()
      if(old==null)el.removeAttribute('data-wysiwai-efx')
      else el.setAttribute('data-wysiwai-efx',old)
    })
  }
}
