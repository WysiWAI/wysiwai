import {place} from './place.mjs'
import {fontList} from './font.mjs'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {stylesheet,ranges} from './stylesheet.mjs'
import {resolveFile} from './policy.mjs'
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const numeric=/^-?(?:\d+|\d*\.\d+)(?:px|em|rem|%)?$/
const varName=/^--[a-zA-Z][\w-]*$/
const varRef=/^var\(\s*(--[a-zA-Z][\w-]*)\s*\)$/
const colorValue=/^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|rgba?\([\d.,% /]+\)|transparent)$/i
const simple=/^(?:width|height|font-size|font-weight|line-height|letter-spacing|border-radius|border-(?:top|bottom)-(?:left|right)-radius|opacity|order|z-index|(?:row-|column-)?gap|(?:padding|margin)(?:-(?:top|right|bottom|left))?|border(?:-(?:top|right|bottom|left))?-width)$/
const validVariableValue=v=>typeof v==='string'&&!!v&&v.length<=2048&&!/[;{}]|\/\*|\\/.test(v)&&(colorValue.test(v)||numeric.test(v)||fontList(v))
function balancedParens(s){
  let depth=0
  for(const ch of s){
    if(ch==='(')depth++
    else if(ch===')'&&--depth<0)return false
  }
  return depth===0
}
function valid(name,value,rejectedVars){
  if(typeof value!=='string'||!value||value.length>2048)return false
  const ref=varRef.exec(value)
  if(ref&&rejectedVars?.has(ref[1]))return false
  if(name==='font-family')return fontList(value)||!!ref
  if(simple.test(name))return numeric.test(value)||!!ref
  if(/^(?:(?:background|border(?:-(?:top|right|bottom|left))?)-)?color$/.test(name))return colorValue.test(value)||!!ref
  const sizing={'max-width':'none','min-width':'0px','max-height':'none','min-height':'0px',
    'flex-grow':'0','flex-shrink':'0','flex-basis':'auto',
    'white-space':'normal','overflow-wrap':'anywhere'}
  if(Object.hasOwn(sizing,name))return value===sizing[name]
  if(name==='position')return value==='relative'
  if(name==='display')return value==='inline-block'
  if(name==='box-sizing')return value==='border-box'
  if(name==='border-style')return /^(none|solid|dotted|dashed|double)$/.test(value)
  return /^(translate|box-shadow|text-shadow|filter|backdrop-filter)$/.test(name)&&
    /^[\w \t.,%()+#-]+$/.test(value)&&balancedParens(value)&&!/(url|expression|var|attr)\s*\(/i.test(value)
}
const sizeHelpers=new Set(['box-sizing','display','max-width','min-width','max-height','min-height','flex-grow','flex-shrink','flex-basis','white-space','overflow-wrap'])
const effectProps=new Set(['box-shadow','text-shadow','filter','backdrop-filter'])
function familyOf(prop){
  if(prop==='padding'||prop.startsWith('padding-'))return 'padding'
  if(prop==='margin'||prop.startsWith('margin-'))return 'margin'
  if(prop.startsWith('border-')&&prop.endsWith('-width'))return 'border-width'
  if(prop.startsWith('border-')&&prop.endsWith('-color'))return 'border-color'
  return prop
}
function planMatchesRow(row,entries){
  const prop=row.property
  if(prop==='x'||prop==='y')return entries.every(([k])=>k==='translate'||k==='display')
  if(prop==='width'||prop==='height')return entries.every(([k])=>k===prop||sizeHelpers.has(k))
  if(prop.startsWith('filter.'))return entries.length===1&&entries[0][0]==='filter'
  if(prop==='effects')return entries.every(([k])=>effectProps.has(k))
  return entries.length===1&&entries[0][0]===prop&&entries[0][1]===row.to
}
const compact=s=>s.replace(/\s/g,'')
// Preserve the original bytes outside a single, unambiguous declaration.
function declaration(css,rule,key){
  const hits=[]
  const mask=css.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,x=>' '.repeat(x.length))
  const stack=[]
  let start=0
  for(const m of mask.matchAll(/[{};]/g)){
    const body=mask.slice(start,m.index),end=m.index
    if(m[0]==='{')stack.push(body.trim())
    else{
      if(stack.at(-1)===rule.selector&&stack.length===(rule.media?2:1)&&(!rule.media||compact(stack[0])==='@media'+compact(rule.media))){
        const colon=body.indexOf(':'),name=body.slice(0,colon).trim(),v=body.slice(colon+1).trim()
        if(colon>0&&(name===key||key==='background-color'&&name==='background'&&/^#[a-f\d]{3,8}$/i.test(v))&&v&&!v.includes('!')){
          const offset=start+body.indexOf(v,colon+1)
          if(css.slice(offset,offset+v.length)===v)hits.push({start:offset,end:offset+v.length})
        }
      }
      if(m[0]==='}')stack.pop()
    }
    start=end+1
  }
  return hits.length===1&&hits[0]
}
export function styles(options){
  const {root,file,page,attribute,originals,edits,files,escape,points}=options
  const blocks=new Map(),inlines=new Map(),targets=new Map(),rejectedVars=new Map()
  const responsive=stylesheet(options),media=ranges(points)
  function original(rule,key,viewport){
    if(key==='font-family')return
    if(!rule?.unique||!/^[-.#\w]+$/.test(rule.selector))return
    if(viewport==='wide'?rule.media:compact(rule.media||'')!==compact(media[viewport]))return
    if(rule.file){
      if(!originals?.has(rule.file)||!rule.file.endsWith('.css')||files.some(f=>f.file===rule.file))return
      if(!blocks.has(rule.file)){
        const before=readFileSync(resolveFile(root,rule.file))
        if(originals.get(rule.file)&&hash(before)!==originals.get(rule.file))throw Error('CSS changed')
        if(!before.equals(Buffer.from(before.toString())))return
        blocks.set(rule.file,{before,edits:[]})
      }
      const block=blocks.get(rule.file),hit=declaration(block.before.toString(),rule,key)
      if(hit)return {...hit,list:block.edits,file:rule.file}
    }else{
      const hits=page.styles.flatMap(({start,css})=>{
        const h=declaration(css,rule,key)
        return h?[{start:h.start+start,end:h.end+start,list:edits,file}]:[]
      })
      if(hits.length===1)return hits[0]
    }
  }
  function inline(node,css){
    const old=attribute(node,'style')
    if(old?/[{}]/.test(old.value):/\sstyle\s*=/i.test(node.raw))return false
    if(!inlines.has(node))inlines.set(node,new Map())
    for(const [k,v] of css)inlines.get(node).set(k,v)
    return true
  }
  function add(row){
    const {viewport}=row
    const id=/^#([a-z_][\w-]*)$/i.exec(row.selector)?.[1]
    const node=place(page,row,options)
    const {tag,rules,values}=row.plan,entries=Object.entries(values)
    if(node?.tag!==tag||!entries.length)return 'target'
    if(viewport!=='wide'&&!Object.hasOwn(media,viewport))return 'view'
    if(!planMatchesRow(row,entries))return 'format'
    const actions=[],local=[]
    let hasResponsive=false
    for(const [key,value] of entries){
      const ref=varRef.exec(value)
      if(ref&&rejectedVars.has(ref[1]))return rejectedVars.get(ref[1])
      if(!valid(key,value,rejectedVars))return 'format'
      const rule=rules?.[key]
      if(rule?.blocked)return rule.blocked
      if(rule?.responsive)hasResponsive=true
      const hit=original(rule,key,viewport)
      if(hit)actions.push({...hit,value})
      else local.push([key,value])
    }
    if(local.length){
      const sharedWidth=options.rows.some(r=>r.viewport!=='wide'&&r.selector===row.selector&&
        local.some(([key])=>Object.keys(r.plan?.values||{}).some(other=>familyOf(other)===familyOf(key))))
      if(viewport==='wide'&&!sharedWidth&&!hasResponsive&&!responsive.owns(node,id)){
        if(!inline(node,local))return 'format'
        targets.set(row,file)
      }else{
        const problem=responsive.add(node,id,viewport,media[viewport]||"all",local)
        if(problem)return problem
        targets.set(row,responsive.file)
      }
    }
    for(const a of actions){
      if(!a.list.some(e=>e.start===a.start&&e.end===a.end))a.list.push({start:a.start,end:a.end,value:a.value})
      if(!targets.has(row))targets.set(row,a.file)
    }
  }
  function addVariable(row){
    if(row.selector!==':root'||!varName.test(row.variable||''))return 'target'
    if(row.viewport&&row.viewport!=='wide')return 'view'
    if(!row.created&&!responsive.ownsRoot(row.variable))return 'other'
    if(!validVariableValue(row.to)){rejectedVars.set(row.variable,'format');return 'format'}
    const problem=responsive.addRoot(row.variable,row.to)
    if(problem){rejectedVars.set(row.variable,problem);return problem}
    targets.set(row,responsive.file)
  }
  function flush(){
    const text=map=>[...map].map(([k,v])=>k+': '+v).join('; ')
    for(const [node,map] of inlines){
      const old=attribute(node,'style'),at=node.start+node.raw.replace(/\/?>$/,'').length
      if(old)edits.push({start:old.end,end:old.end,value:'; '+escape(text(map))})
      else edits.push({start:at,end:at,value:' style="'+escape(text(map))+'"'})
    }
    for(const [file,{before,edits:list}] of blocks){
      if(!list.length)continue
      const existing=files.find(f=>f.file===file)
      if(existing)for(const {offset,from,to} of existing.edits)list.push({start:offset,end:offset+from.length,value:to})
      let after=before.toString(),limit=after.length
      for(const {start,end,value} of list.sort((a,b)=>b.start-a.start)){
        if(end>limit)throw Error('Overlapping edits')
        after=after.slice(0,start)+value+after.slice(end)
        limit=start
      }
      if(existing)existing.after=Buffer.from(after)
      else files.push({file,before,after:Buffer.from(after)})
    }
    responsive.flush()
  }
  return {add,addVariable,inline,targets,flush}
}
