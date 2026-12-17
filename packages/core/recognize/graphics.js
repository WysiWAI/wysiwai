import {paintVisible,paintDeclared,visiblePseudo,visibleTextNodes} from './visibility.js'
import {words} from './text.js'

const short=(s,n=24)=>s.length>n?s.slice(0,n)+'…':s
const compact=s=>String(s??'').replace(/\s+/g,' ').trim()
const symbolOnly=s=>!!s&&!/[\p{L}\p{N}]/u.test(s)
const graphicCache=new WeakMap()

export function labelOf(rec,byElement){
  const el=rec.el
  const ownText=words(el)
  const own=el.getAttribute('aria-label')||el.getAttribute('alt')
  if(own)return short(compact(own))
  const labelled=el.getAttribute('aria-labelledby')
  if(labelled){
    const target=el.ownerDocument.getElementById(labelled)
    const text=words(target)
    if(text)return short(text)
  }
  const parent=byElement?.get(el.parentElement)
  const inherited=parent?.el.getAttribute('aria-label')||parent?.el.getAttribute('alt')
  if(inherited)return short(compact(inherited))
  for(const sib of [el.nextElementSibling,el.previousElementSibling]){
    const text=words(sib)
    if(text)return short(text)
  }
  if(ownText&&!/^[\p{S}\s]+$/u.test(ownText))return short(ownText)
  const title=el.getAttribute('title')
  if(title)return short(compact(title))
  return ''
}

function iconFont(rec){
  if(rec.el.getAttribute('role')==='img')return true
  const family=rec.style.fontFamily.toLowerCase()
  const own=compact(rec.el.textContent)
  if(own.length<=4&&symbolOnly(own)&&/icon|symbol|fontawesome|material|glyph/.test(family))return true
  return false
}

export function graphic(rec,byElement){
  if(graphicCache.has(rec))return graphicCache.get(rec)
  const result=readGraphic(rec,byElement)
  graphicCache.set(rec,result)
  return result
}

function isAvatar(rec){
  if(!paintDeclared(rec))return false
  const text=compact(rec.el.textContent)
  if(text.length>2)return false
  if(!visibleTextNodes(rec).length&&!paintVisible(rec))return false
  // A long pill with rounded ends is a control or a tag, not someone's picture.
  const {width,height}=rec.box
  if(Math.max(width,height)>Math.min(width,height)*1.5)return false
  const radius=Math.max(parseFloat(rec.style.borderTopLeftRadius)||0,parseFloat(rec.style.borderTopRightRadius)||0,
    parseFloat(rec.style.borderBottomLeftRadius)||0,parseFloat(rec.style.borderBottomRightRadius)||0)
  return radius>=Math.min(width,height)*.4
}

function hasTextDeep(rec){
  if(visibleTextNodes(rec).length)return true
  return rec.children.some(hasTextDeep)
}

function readGraphic(rec,byElement){
  const tag=rec.tag
  const own=compact(rec.el.textContent)
  if(['img','svg','video','canvas','picture'].includes(tag))return {kind:'image',label:labelOf(rec,byElement)}
  if(rec.el.getAttribute('role')==='img')return {kind:'image',label:labelOf(rec,byElement)}
  if((rec.style.maskImage&&rec.style.maskImage!=='none'||rec.style.webkitMaskImage&&rec.style.webkitMaskImage!=='none')&&!hasTextDeep(rec)){
    return {kind:'image',label:labelOf(rec,byElement)}
  }
  if(iconFont(rec)&&own)return {kind:'image',label:labelOf(rec,byElement)}
  if(isAvatar(rec))return {kind:'image',label:labelOf(rec,byElement)}
  if(hasTextDeep(rec))return null
  for(const pseudo of ['::before','::after']){
    const p=visiblePseudo(rec,pseudo,byElement)
    if(!p)continue
    if(/[\p{L}\p{N}]/u.test(p.content))return {kind:'text',text:p.content,label:labelOf(rec,byElement)}
    if(p.content||p.art)return {kind:'image',label:labelOf(rec,byElement)}
  }
  if(rec.style.backgroundImage!=='none'&&paintVisible(rec)){
    return {kind:'image',label:labelOf(rec,byElement)}
  }
  if(own&&symbolOnly(own)&&own.length<=2&&rec.el.getAttribute('role')==='img'){
    return {kind:'image',label:labelOf(rec,byElement)}
  }
  return null
}