import {resolve} from './selector.js'

const originals=new WeakMap()
export function fingerprint(el){
  return [el.localName,el.getAttribute('aria-label')||el.getAttribute('alt')||'',
    el.textContent.trim().replace(/\s+/g,' ').slice(0,80)].join('|')
}
const stable=el=>el&&['id','data-key','data-id','data-st','data-source','name','href'].map(a=>el.getAttribute(a))
const nearby=el=>el&&[el.localName,...stable(el),el.textContent.trim().slice(0,32)]
export function remember(el){
  const value={fingerprint:fingerprint(el),attributes:stable(el),parent:stable(el.parentElement),
    previous:nearby(el.previousElementSibling),next:nearby(el.nextElementSibling)}
  originals.set(el,value)
  return value
}
export function identity(el){
  const base=originals.get(el)||remember(el)
  const {x,y,width,height}=el.getBoundingClientRect()
  return {...base,box:[x,y,width,height].map(Math.round)}
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
export function match(doc,row){
  let el
  try{
    const candidates=doc.querySelectorAll(row.selector)
    if(candidates.length!==1)return
    el=candidates[0]
  }catch{
    el=resolve(doc,row.selector)
  }
  if(!el)return
  const ref=row.identity
  if(!ref)return !row.fingerprint||fingerprint(el)===row.fingerprint?el:null
  if(fingerprint(el)!==ref.fingerprint||!same(stable(el),ref.attributes))return
  if(!same(stable(el.parentElement),ref.parent)&&!el.id)return
  if(row.selector.includes('nth-of-type(')&&!ref.attributes.some(Boolean)){
    const prev=same(nearby(el.previousElementSibling),ref.previous)
    const next=same(nearby(el.nextElementSibling),ref.next)
    if(!prev&&!next)return
    if(!prev||!next){
      const r=el.getBoundingClientRect()
      if(Math.abs(r.width-ref.box[2])+Math.abs(r.height-ref.box[3])>4)return
    }
  }
  return el
}
