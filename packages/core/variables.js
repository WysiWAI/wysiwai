import {classify,OTHER_GROUP} from './config.js'
import {selector} from './recognize/layers.js'
import {px} from './export.js'

export const typography=['font-family','font-size','font-weight','line-height','letter-spacing','color']
export const padding=['padding-top','padding-right','padding-bottom','padding-left']
const fixed=[...padding,'border-radius','box-shadow','text-shadow','background-color','width','height']
const tracked=[...typography,...fixed]
const ref=v=>[...v.matchAll(/var\(\s*(--[\w-]+)/g)].map(m=>m[1]).join(' ')||'-'
const parts=v=>v.match(/(?:[^\s()]+\((?:[^()]|\([^()]*\))*\)|[^\s/]+|\/)/g) || []

function splitDecls(css){
  const out=[]
  let start=0,quote='',depth=0
  for(let i=0;i<css.length;i++){
    const ch=css[i]
    if(quote){if(ch==='\\')i++;else if(ch===quote)quote=''}
    else if(ch==='"'||ch==="'")quote=ch
    else if(ch==='(')depth++
    else if(ch===')'&&depth>0)depth--
    else if(ch===';'&&depth===0){out.push(css.slice(start,i));start=i+1}
  }
  out.push(css.slice(start))
  return out
}
export function sources(css){
  const out={}
  for(const decl of splitDecls(css)){
    const colon=decl.indexOf(':')
    if(colon<1)continue
    const key=decl.slice(0,colon).trim()
    const value=decl.slice(colon+1).replace(/!important/g,'').trim()
    if(/^(inherit|unset)$/.test(value) && typography.includes(key))continue
    if(tracked.includes(key))out[key]=ref(value)
    if(key==='background') out['background-color']=ref(value)
    if(key==='font' && value!=='inherit'){
      for(const prop of ['font-size','font-family','font-weight','line-height'])out[prop]='-'
      const words=parts(value.replace(/\)\//g,') / '))
      const size=words.findIndex(s=>/^(?:[.\d]+(?:px|rem|em|%)|(?:clamp|max|min|calc)\(|var\(--(?!.*(?:weight|fw-|style)))/i.test(s))
      if(size<0)continue
      const leading=words[size+1]==='/'
      out['font-size']=ref(words[size])
      out['font-family']=ref(words.slice(size+(leading?3:1)).join(' '))
      out['font-weight']=ref(words.slice(0,size).join(' '))
      if(leading)out['line-height']=ref(words[size+2] || '')
    }
    if(key==='padding'){
      const [t,r=t,b=t,l=r]=parts(value)
      if(t)padding.forEach((k,i)=>out[k]=ref([t,r,b,l][i]))
    }
    if(/^padding-(inline|block)(-start|-end)?$/.test(key)){
      const [a,b=a]=parts(value)
      const pair=key.includes('inline')?[3,1]:[0,2]
      if(a && !key.endsWith('-end'))out[padding[pair[0]]]=ref(a)
      if(b && !key.endsWith('-start'))out[padding[pair[1]]]=ref(b)
    }
  }
  return out
}

function readRules(doc,visit){
  const win=doc.defaultView
  function walk(list){
    for(const rule of list){
      if(rule.media && !win.matchMedia(rule.media.mediaText || 'all').matches)continue
      if(rule instanceof win.CSSSupportsRule && !win.CSS.supports(rule.conditionText))continue
      if(rule.styleSheet)read(rule.styleSheet)
      else if(rule.selectorText && rule.style){
        visit(rule)
        if(rule.cssRules?.length)walk(rule.cssRules)
      }
      else if(rule.cssRules)walk(rule.cssRules)
    }
  }
  function read(sheet){
    if(sheet.disabled || (sheet.media?.length && !win.matchMedia(sheet.media.mediaText).matches))return
    let rules
    try { rules=sheet.cssRules } catch { return }
    walk(rules)
  }
  for(const s of [...doc.styleSheets,...doc.adoptedStyleSheets])read(s)
}

export function model(doc,config){
  const root=doc.documentElement
  const style=doc.defaultView.getComputedStyle(root)
  const rootPx=parseFloat(style.fontSize)
  const raw=new Map()
  const notes=new Map()
  const accent=new Set(config.accents)
  const css=[':where(*){'+fixed.map(k=>'--dl-src-'+k+':-').join(';')+'}']
  for(const sheet of doc.querySelectorAll('style')){
    const text=sheet.textContent.replace(/url\("data:[^"]*"\)/g,'')
    for(const [,name,note] of text.matchAll(/(--[\w-]+)\s*:[^;{}]*;[ \t]*\/\*([^*]*)\*\//g)){
      if(note.includes('@accent'))accent.add(name)
      else notes.set(name,note.trim())
    }
  }
  const keys=new Map()
  const byToken=new Map()
  function collect(s,scope,el){
    for(const name of s){
      if(!name.startsWith('--'))continue
      const id=scope===':root'?name:scope+'|'+name
      raw.set(id,{name,scope,el,original:s.getPropertyValue(name).trim()})
      if(!keys.has(name))keys.set(name,new Set())
      keys.get(name).add(id)
    }
  }
  readRules(doc,r=>{
    if([...r.style].some(k=>k.startsWith('--'))){
      try{
        const el=doc.querySelector(r.selectorText)
        if(el)collect(r.style,el===root?':root':r.selectorText,el)
      }catch{}
    }
    if(![...r.style].some(k=>!k.startsWith('--')))return
    const values=sources(r.style.cssText)
    const markers=Object.entries(values).map(([k,v])=>{
      const important=r.style.getPropertyPriority(k)?' !important':''
      return '--dl-src-'+k+':'+v+important
    })
    if(markers.length)css.push(r.selectorText+'{'+markers.join(';')+'}')
  })
  for(const el of doc.querySelectorAll('[style]'))collect(el.style,el===root?':root':selector(el),el)
  const tokens=new Map()
  const color=v=>CSS.supports('color',v) && !/^(inherit|none|initial|currentcolor)$/i.test(v)
  const number=new Map()
  for(const [id,{name,scope,el,original}] of raw){
    const base=doc.defaultView.getComputedStyle(el).getPropertyValue(name).trim() || original
    const group=classify(name,base,config.groups,color)
    const note=notes.get(name) || ''
    const index=(number.get(group.id)||0)+1
    number.set(group.id,index)
    const label=config.labels[name] || (/[一-龥]/.test(note)?note.split(/[，。；（]/)[0].slice(0,14):'') || group.label+' '+index
    const token={id,name,scope,el,original,base,group,label,note,uses:new Set(),accent:accent.has(name)}
    tokens.set(id,token)
    byToken.set(id,token)
  }
  const baseIds=new Set(tokens.keys())
  function sync(rows=[]){
    for(const id of [...tokens.keys()]){
      if(baseIds.has(id))continue
      const t=tokens.get(id)
      tokens.delete(id)
      byToken.delete(id)
      const set=keys.get(t.name)
      if(set){set.delete(id);if(!set.size)keys.delete(t.name)}
    }
    for(const row of rows){
      if(!row?.variable||row.selector!==':root'||tokens.has(row.variable))continue
      const name=row.variable,base=row.to
      const group=classify(name,base,config.groups,color)
      const token={id:name,name,scope:':root',el:root,original:'',base,group,label:name,note:'',uses:new Set(),accent:accent.has(name),created:true}
      tokens.set(name,token)
      byToken.set(name,token)
      if(!keys.has(name))keys.set(name,new Set())
      keys.get(name).add(name)
    }
  }
  const sheet=doc.createElement('style')
  sheet.textContent=css.join('\n')
  doc.head.append(sheet)
  const value=t=>doc.defaultView.getComputedStyle(t.el).getPropertyValue(t.name).trim()||t.base
  function lookup(el,name){
    if(!keys.has(name))return
    let best,depth=Infinity
    for(const id of keys.get(name)){
      const t=byToken.get(id)
      const ancestor=el.closest(t.scope)
      if(!ancestor)continue
      let d=0
      for(let p=el;p&&p!==ancestor;p=p.parentElement)d++
      if(d<=depth){best=t;depth=d}
    }
    return best
  }
  function get(el,prop){
    const cs=doc.defaultView.getComputedStyle(el)
    const inline=sources(el.style.cssText)[prop]
    const name=cs.getPropertyValue('--dl-src-'+prop).trim()
    for(const candidate of (inline&&inline!=='-'?inline:name).split(' ')){
      if(cs.getPropertyValue(candidate).trim())return lookup(el,candidate)
    }
  }
  let indexed
  const verified=new Set()
  function verify(t,node,key){
    if(verified.has(t)||!indexed)return
    if(![...typography,'background-color','border-radius',...padding].includes(key))return
    const probes=key.includes('color')?['rgb(17, 21, 33)','rgb(23, 33, 11)']:
      key==='font-weight'?['300','700']:key==='font-family'?['serif','monospace']:['23.375px','19.125px']
    const candidates=[...indexed.values()].filter(n=>!typography.includes(key)||n.text)
    const read=n=>doc.defaultView.getComputedStyle(n.el).getPropertyValue(key)
    const base=candidates.map(read)
    const els=[...doc.querySelectorAll(t.scope)]
    const originals=els.map(el=>el.getAttribute('style'))
    const changed=new Set()
    try{
      for(const value of probes){
        els.forEach((el,i)=>el.setAttribute('style',(originals[i]||'')+';'+t.name+':'+value+'!important'))
        candidates.forEach((n,i)=>{if(read(n)!==base[i])changed.add(n.el)})
        if(changed.size&&changed.has(node.el))break
      }
    }finally{
      els.forEach((el,i)=>originals[i]==null?el.removeAttribute('style'):el.setAttribute('style',originals[i]))
    }
    if(changed.size){
      t.uses=changed
      verified.add(t)
    }
  }
  function add(t,el,seen=new Set()){
    if(!t || seen.has(t))return
    seen.add(t)
    t.uses.add(el)
    if(t.el.style.getPropertyValue(t.name))return
    for(const [,dep] of t.original.matchAll(/var\(\s*(--[\w-]+)/g)) add(lookup(t.el,dep),el,seen)
  }
  function index(nodes,rows=[]){
    verified.clear()
    sync(rows)
    indexed=nodes
    for(const t of tokens.values())t.uses.clear()
    for(const n of nodes.values()){
      const cs=doc.defaultView.getComputedStyle(n.el)
      const inline=n.el.style.cssText?sources(n.el.style.cssText):{}
      for(const key of tracked){
        if(typography.includes(key) && !n.text)continue
        const raw=inline[key]&&inline[key]!=='-'?inline[key]:cs.getPropertyValue('--dl-src-'+key).trim()
        for(const name of raw.split(' '))if(keys.has(name))add(lookup(n.el,name),n.el)
      }
      for(const name of Object.values(n.asset?.vars || {}))add(tokens.get(name),n.el)
    }
  }
  function counts(){
    const canvas=doc.createElement('canvas').getContext('2d')
    const sets={color:new Set(),accent:new Set(),fontSize:new Set(),space:new Set(),radius:new Set()}
    for(const t of tokens.values()){
      const id=t.group.id
      if(!sets[id])continue
      if(id==='color'){
        canvas.fillStyle=value(t)
        const rgb=canvas.fillStyle.match(/[\d.]+/g)
        const key=canvas.fillStyle.startsWith('rgb')?'#'+rgb.slice(0,3).map(x=>Number(x).toString(16).padStart(2,'0')).join(''):canvas.fillStyle
        if(!config.colorIgnore.includes(t.name))sets.color.add(key)
        if(t.accent)sets.accent.add(key)
      }else sets[id].add(px(value(t),rootPx))
    }
    return sets
  }
  return {tokens,sync,index,get,value,rootPx,counts,verify,groups:[...config.displayGroups,OTHER_GROUP],dispose:()=>sheet.remove()}
}

export function variableRow(t,to){
  return {selector:t.scope,affected:t.uses.size,property:t.name,variable:t.name,name:t.label,label:t.group.label,from:t.original,to,...(t.created?{created:true}:{})}
}
