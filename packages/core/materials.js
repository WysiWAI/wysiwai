import {trText} from './locales/index.js'
export const filters=()=>[
  ['brightness',trText('materialsBrightness'),1],['contrast',trText('materialsContrast'),1],
  ['saturate',trText('materialsSaturation'),1],['hue',trText('materialsHue'),0]
]
const hasArt=cs=>cs.backgroundImage!=='none' || cs.borderImageSource!=='none'
const computed=(el,pseudo)=>el.ownerDocument.defaultView.getComputedStyle(el,pseudo)

export function material(el,config,cs=computed(el)){
  const paper=el.querySelector(':scope > wysiwai-paper')
  if(paper)return {target:paper}
  const spec=config.assets.find(a=>{try{return el.matches(a.selector)}catch{return false}})
  if(spec){
    const target=spec.layer?.startsWith('::')?el:spec.layer?el.querySelector(spec.layer):el
    if(!target)return
    const pseudo=spec.layer?.startsWith('::')?spec.layer:null
    const vars=spec.prefix?Object.fromEntries(filters().map(([k])=>[k,spec.prefix+k])):spec.vars
    return {target,pseudo,vars,split:!pseudo && hasArt(computed(target)) && !!target.textContent.trim()}
  }
  if(el.localName==='picture')return {target:el.querySelector('img')||el}
  if(el.querySelector(':scope > wysiwai-ink')||el.matches('img,svg')||cs.maskImage&&cs.maskImage!=='none')return {target:el}
  if(hasArt(cs)&&cs.backgroundClip.includes('text'))return {target:el,reason:trText('materialsTextAndBackgroundShare')}
  if(hasArt(cs))return {target:el,split:!!el.textContent.trim()||!!el.childElementCount}
  for(const pseudo of ['::before','::after']){
    const c=computed(el,pseudo)
    if(c.content==='""' && hasArt(c))return {target:el,pseudo}
  }
}

export function readFilters(asset){
  const cs=computed(asset.target,asset.pseudo)
  return Object.fromEntries(filters().map(([key,,initial])=>{
    const prop=asset.vars?.[key]
    const fn=key==='hue'?'hue-rotate':key
    const part=cs.filter.split(fn+'(')[1]
    const number=parseFloat(prop?cs.getPropertyValue(prop):part)
    return [key,Number.isFinite(number)?number:initial]
  }))
}

export function split(el,set,undo){
  const cs=computed(el)
  const paper=el.ownerDocument.createElement('wysiwai-paper')
  paper.style.cssText='all:initial;position:absolute;display:block;pointer-events:none;z-index:-1;box-sizing:border-box'
  for(const key of ['background-image','background-position','background-size','background-repeat',
    'background-origin','background-clip','background-attachment','background-blend-mode','border-radius',
    'border-image-source','border-image-width','border-image-slice','border-image-outset','border-image-repeat','padding']){
    paper.style.setProperty(key,cs.getPropertyValue(key))
  }
  for(const side of ['top','right','bottom','left']){
    const width=cs.getPropertyValue('border-'+side+'-width')
    paper.style[side]=-parseFloat(width)+'px'
    paper.style.setProperty('border-'+side,width+' solid transparent')
  }
  if(cs.position==='static')set(el,'position','relative')
  set(el,'isolation','isolate')
  set(el,'background-image','none')
  if(cs.borderImageSource!=='none'){
    set(el,'border-image-source','none')
    set(el,'border-color','transparent')
  }
  el.append(paper)
  undo.push(()=>paper.remove())
  return paper
}

export function applyFilters(asset,changes,set,undo,selector){
  if(!asset)return
  if(asset.vars && Object.keys(changes).every(k=>asset.vars[k])){
    for(const [key,value] of Object.entries(changes))set(asset.target,asset.vars[key],value)
    return
  }
  const {target,pseudo}=asset
  const layer=asset.split?split(target,set,undo):target
  const values={...readFilters({...asset,target:layer}),...changes}
  const before=computed(layer,pseudo).filter
  let filter=before==='none'?'':before
  for(const key of Object.keys(changes)){
    const num=Number(values[key])
    if(!Number.isFinite(num))continue
    const name=key==='hue'?'hue-rotate':key
    const value=name+'('+num+(key==='hue'?'deg':'')+')'
    const pattern=new RegExp(String.raw`\b${name}\([^)]*\)`)
    filter=pattern.test(filter)?filter.replace(pattern,value):(filter+' '+value).trim()
  }
  if(pseudo){
    const doc=target.ownerDocument
    const host=target.getRootNode?.()
    const mount=host&&host!==doc&&host.append?host:doc.head
    const token='fx-'+Math.random().toString(36).slice(2,10)
    const old=target.getAttribute('data-wysiwai-fx')
    target.setAttribute('data-wysiwai-fx',token)
    const style=doc.createElement('style')
    mount.append(style)
    try{
      style.sheet.insertRule('[data-wysiwai-fx="'+token+'"]'+pseudo+'{}')
      style.sheet.cssRules[0].style.setProperty('filter',filter,'important')
    }catch{style.remove()}
    undo.push(()=>{
      style.remove()
      if(old==null)target.removeAttribute('data-wysiwai-fx')
      else target.setAttribute('data-wysiwai-fx',old)
    })
  }else set(layer,'filter',filter)
}
