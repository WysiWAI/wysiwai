import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {resolveFile} from './policy.mjs'
const numeric=/^-?(?:\d+|\d*\.\d+)(?:px|em|rem|%)?$/
const simple=/^(?:width|height|font-size|font-weight|line-height|letter-spacing|border-radius|opacity|order|z-index|gap|(?:padding|margin)(?:-(?:top|right|bottom|left))?|border(?:-(?:top|right|bottom|left))?-width)$/
function valid(name,value){
  if(typeof value!=='string'||!value||value.length>2048)return false
  if(simple.test(name))return numeric.test(value)
  if(/^(?:(?:background|border(?:-(?:top|right|bottom|left))?)-)?color$/.test(name))return /^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|rgba?\([\d.,% /]+\)|transparent)$/i.test(value)
  if(name==='position')return value==='relative'
  if(name==='display')return value==='inline-block'
  if(name==='box-sizing')return value==='border-box'
  if(name==='border-style')return /^(none|solid|dotted|dashed|double)$/.test(value)
  return /^(translate|box-shadow|text-shadow|filter|backdrop-filter)$/.test(name)&&
    /^[\w\s.,%()+#-]+$/.test(value)&&!/(url|expression|var|attr)\s*\(/i.test(value)
}
const ranges={'390':'(max-width: 600px)','768':'(min-width: 601px) and (max-width: 900px)'}
function appropriate(media,width){
  if(width==='wide')return !media
  const max=Number(media?.match(/max-width:\s*(\d+)px/i)?.[1])
  const min=Number(media?.match(/min-width:\s*(\d+)px/i)?.[1]||0)
  return min<=+width&&max>=+width&&max<=1024&&(width==='390'?max<768:min>390)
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
export function styles({root,file,html,page,attribute,originals,edits,files,escape,viewport}){
  const blocks=new Map(),inlines=new Map(),responsive=new Map(),targets=new Map()
  let extra='showflat.css'
  for(let i=1;existsSync(join(root,extra));i++)extra=`showflat-${i}.css`
  function original(rule,key){
    if(!rule?.unique||!appropriate(rule.media,viewport)||!/^[-.#\w]+$/.test(rule.selector))return
    if(rule.file){
      if(!originals?.has(rule.file)||!rule.file.endsWith('.css')||files.some(f=>f.file===rule.file))return
      if(!blocks.has(rule.file)){
        const before=readFileSync(resolveFile(root,rule.file))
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
  function structural(row){
    let parent
    for(const part of row.selector.split(' > ')){
      const match=/^([a-z][\w-]*):nth-of-type\((\d+)\)$/.exec(part)
      if(!match||(!parent&&match[1]!=='body'))return []
      parent=page.nodes.filter(n=>n.tag===match[1]&&(!parent||n.parent===parent))[Number(match[2])-1]
      if(!parent)return []
    }
    const text=page.text.filter(n=>n.start>parent.start&&n.end<=parent.end).map(n=>n.raw).join('').trim().replace(/\s+/g,' ').slice(0,80)
    return row.fingerprint===[parent.tag,attribute(parent,'aria-label')?.value||attribute(parent,'alt')?.value||'',text].join('|')?[parent]:[]
  }
  function add(row){
    const id=/^#([a-z_][\w-]*)$/i.exec(row.selector)?.[1]
    const nodes=id?page.nodes.filter(n=>attribute(n,'id')?.value===id):structural(row)
    const {tag,rules,values}=row.plan,entries=Object.entries(values)
    if(nodes?.length!==1||nodes[0].tag!==tag||!entries.length)return 'target'
    if(viewport!=='wide'&&!Object.hasOwn(ranges,viewport))return 'view'
    const actions=[],local=[]
    for(const [key,value] of entries){
      if(!valid(key,value))return 'format'
      const rule=rules[key]
      if(rule?.blocked)return rule.blocked
      const hit=original(rule,key)
      if(hit)actions.push({...hit,value})
      else local.push([key,value])
    }
    if(local.length){
      if(viewport==='wide'){
        if(!inline(nodes[0],local))return 'format'
        targets.set(row,file)
      }else{
        if(!id||!page.head||page.nodes.some(n=>n.tag==='base'))return 'head'
        if(!responsive.has(row.selector))responsive.set(row.selector,new Map())
        for(const [k,v] of local)responsive.get(row.selector).set(k,v)
        targets.set(row,extra)
      }
    }
    for(const a of actions){
      if(!a.list.some(e=>e.start===a.start&&e.end===a.end))a.list.push({start:a.start,end:a.end,value:a.value})
      if(!targets.has(row))targets.set(row,a.file)
    }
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
      let after=before.toString()
      for(const {start,end,value} of list.sort((a,b)=>b.start-a.start))after=after.slice(0,start)+value+after.slice(end)
      if(existing)existing.after=after
      else files.push({file,before,after})
    }
    if(responsive.size){
      const rules=[...responsive].map(([id,map])=>`  ${id} { ${text(map)}; }`)
      files.push({file:extra,before:null,after:`@media ${ranges[viewport]} {\n${rules.join('\n')}\n}\n`})
      edits.push({start:page.head,end:page.head,value:`<link rel="stylesheet" href="${extra}">\n`})
    }
  }
  return {add,inline,targets,flush}
}
