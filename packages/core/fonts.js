import {trText as t,language} from './locales/index.js'
import {options} from './ui.js'
import {textInk} from './ink.js'
const families=value=>value.match(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^, "'][^,]*/g)?.map(v=>v.trim())||[]
const display=v=>v.replace(/^["']|["']$/g,'').replace(/\\(["'])/g,'$1')
export function fonts(ctx,label,value,change){
  const current={name:t('propertiesCurrent')+display(families(value)[0]||value),value,font:value}
  const select=options(label,[current],value,change)
  select.style.fontFamily=value
  select.title=current.name
  let filled=false
  function populate(){
    if(filled)return
    filled=true
    const items=new Map()
    function add(value,name=display(value)){
      const key=display(value).toLowerCase()
      if(!items.has(key))items.set(key,{value,name,font:value})
    }
    for(const [v,k] of [['serif','propertiesSerif'],['sans-serif','propertiesSansSerif'],['monospace','monoFace'],['system-ui','systemFace']])add(v,t(k))
    if(language()==='zh-CN')for(const key of ['songFace','heiFace','kaiFace'])add(t(key+'Stack'),t(key))
    for(const f of ctx.config.fonts)add(f.value,f.name)
    for(const v of families(value))add(v)
    if(!ctx.pageFonts){
      const found=new Set()
      for(const el of ctx.doc.body.querySelectorAll('*')){
        if(!textInk(el)||!el.getClientRects().length)continue
        const cs=ctx.doc.defaultView.getComputedStyle(el)
        if(cs.visibility!=='visible'||cs.opacity==='0')continue
        for(const v of families(cs.fontFamily))found.add(v)
      }
      ctx.pageFonts=[...found]
    }
    for(const v of ctx.pageFonts)add(v)
    const list=[...items.values()]
    if(!list.some(f=>f.value===value))list.unshift(current)
    const menu=options(label,list,value,change)
    select.replaceChildren(...menu.children)
    select.value=value
    select.onfocus=select.onpointerdown=null
  }
  select.onfocus=select.onpointerdown=populate
  const idle=typeof globalThis.requestIdleCallback==='function'
    ?globalThis.requestIdleCallback.bind(globalThis)
    :fn=>setTimeout(fn,1)
  idle(()=>{if(select.isConnected)populate()})
  return select
}
