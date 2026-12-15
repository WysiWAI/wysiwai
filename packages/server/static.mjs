import {readFileSync,realpathSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {transact,recover} from './journal.mjs'

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;')
const decode=s=>s.replace(/&(amp|lt|gt|quot|#39|apos);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",'#39':"'"})[k])
const voidTag=/^(img|br|hr|input|source|meta|link|area|base|col|embed|param|track|wbr)$/
function parse(html){
  const nodes=[],text=[],stack=[]
  const re=/<!--[\s\S]*?-->|<(script|style|textarea|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?[\w!-]+(?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+/gi
  let at=0
  for(const m of html.matchAll(re)){
    const [raw,skip]=m
    if(m.index!==at)return
    at+=raw.length
    if(skip||raw.startsWith('<!'))continue
    if(!raw.startsWith('<')){
      text.push({raw,parent:stack.at(-1),start:m.index,end:at})
      continue
    }
    const tag=raw.match(/^<\/?([\w-]+)/)?.[1].toLowerCase()
    if(raw.startsWith('</')){
      const node=stack.pop()
      if(node?.tag!==tag)return
      node.end=at
      continue
    }
    const node={tag,start:m.index,end:at,raw,parent:stack.at(-1)}
    nodes.push(node)
    if(!voidTag.test(tag)&&!raw.endsWith('/>'))stack.push(node)
  }
  if(stack.length||at!==html.length)return
  return {nodes,text}
}
function attribute(node,name){
  const attrs=[...node.raw.matchAll(/\s+([:\w.-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)].filter(m=>m[1]===name)
  if(attrs.length!==1)return
  const m=attrs[0]
  const end=node.start+m.index+m[0].length-1
  return {start:end-m[2].length+2,end,value:decode(m[3]??m[4])}
}
const unique=list=>list.length===1?list[0]:null
function locate(page,row){
  if(!page||row.review)return
  const {selector,property,from,to}=row
  const id=/^#([\w-]+)$/.exec(selector)?.[1]
  const target=id&&unique(page.nodes.filter(n=>attribute(n,'id')?.value===id))
  if(id&&(!target||row.tag&&target.tag!==row.tag))return
  if(property.startsWith('text.')){
    const hit=unique(page.text.filter(n=>decode(n.raw)===from))
    if(hit?.parent&&(!id||hit.parent===target)&&(!row.tag||hit.parent.tag===row.tag)&&!/[{}]/.test(from)){
      return {start:hit.start,end:hit.end,value:escape(to)}
    }
  }
  if(!target)return
  if(['alt','placeholder'].includes(property)){
    const attr=attribute(target,property)
    if(attr&&attr.value===from)return {...attr,value:escape(to)}
  }
}
export function applyStatic(root,file,doc,{digest,mode='folder',dry=false}={}){
  root=realpathSync(root)
  recover(root)
  if(!/^(?:[\w-]+\/)*[\w.-]+\.html?$/.test(file))throw Error('Expected project HTML')
  const path=join(root,file)
  if(realpathSync(path)!==path)throw Error('Invalid path')
  const before=readFileSync(path)
  const html=before.toString()
  if(!before.equals(Buffer.from(html))||!digest||hash(before)!==digest)throw Error('HTML changed')
  const page=mode==='folder'?parse(html):null
  const manual=[],edits=[],files=[]
  for(const row of doc.elements){
    const change=locate(doc.otherViews?.length||doc.versionName?null:page,row)
    if(change)edits.push(change)
    else manual.push(row)
  }
  let after=html,limit=html.length
  for(const {start,end,value} of edits.sort((a,b)=>b.start-a.start)){
    if(end>limit)throw Error('Overlapping edits')
    after=after.slice(0,start)+value+after.slice(end)
    limit=start
  }
  if(after!==html)files.push({file,before,after})
  return {manual,preview:after,id:!dry&&files.length?transact(root,files):null}
}
