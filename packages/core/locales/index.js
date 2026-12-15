import zh from './zh-CN.js'
import en from './en.js'
const packs={'zh-CN':zh,en}
let locale=globalThis.navigator?.language?.startsWith('zh')?'zh-CN':'en'
try{locale=localStorage.getItem('wysiwai.language')||locale}catch{}
if(!Object.hasOwn(packs,locale))locale='en'
export const language=()=>locale
export const trText=key=>packs[locale][key]??key
export function setLanguage(next){
  if(!Object.hasOwn(packs,next))return
  locale=next
  try{localStorage.setItem('wysiwai.language',locale)}catch{}
}
const labelsByText=new Map()
for(const k of Object.keys(zh))for(const text of [zh[k],en[k]])if(!labelsByText.has(text))labelsByText.set(text,k)
export function labelId(value){
  return labelsByText.get(value)
}
export function translateShell(ui,next){
  const current=packs[locale]
  setLanguage(next)
  const labels=new Map(Object.keys(current).map(k=>[current[k],trText(k)]))
  for(const el of ui.root.querySelectorAll('header *, .minimap *, main, .reopen, .intro *, iframe')){
    if(el.closest('[data-user], [data-language]'))continue
    for(const name of ['title','aria-label','placeholder']){
      const key=el.getAttribute(name)
      if(labels.has(key))el.setAttribute(name,labels.get(key))
    }
    for(const n of el.childNodes)if(n.nodeType===3&&labels.has(n.data))n.data=labels.get(n.data)
  }
  ui.app.lang=locale
}
