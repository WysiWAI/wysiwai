import zh from './zh-CN.js'
import en from './en.js'
const packs={'zh-CN':zh,en}
let choice='auto'
try{choice=localStorage.getItem('wysiwai.language')||choice}catch{}
const resolve=value=>Object.hasOwn(packs,value)?value:globalThis.navigator?.language?.startsWith('zh')?'zh-CN':'en'
let locale=resolve(choice)
export const preference=()=>choice
export const language=()=>locale
export const trText=(key,count)=>packs[locale][count===1?key+'One':key]??packs[locale][key]??key
export function setLanguage(next){
  if(next!=='auto'&&!Object.hasOwn(packs,next))return
  choice=next
  locale=resolve(next)
  try{localStorage.setItem('wysiwai.language',choice)}catch{}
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
    if(el.closest('[data-user], .preferences'))continue
    for(const name of ['title','aria-label','placeholder']){
      const key=el.getAttribute(name)
      if(labels.has(key))el.setAttribute(name,labels.get(key))
    }
    for(const n of el.childNodes)if(n.nodeType===3&&labels.has(n.data))n.data=labels.get(n.data)
  }
  ui.app.lang=locale
}
