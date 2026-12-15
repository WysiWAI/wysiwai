import {resolveFile} from './policy.mjs'
import {prepare} from './apply.mjs'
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
  if(property==='effects'&&row.layer==='self'&&row.tag===target.tag){
    const values=Object.entries(row.styleValues||{})
    if(!values.length||!values.every(([name,value])=>
      ['box-shadow','text-shadow','filter','backdrop-filter'].includes(name)&&
      /^[\w\s.,%()+-]+$/.test(value)&&!/(?:url|expression|var)\s*\(/i.test(value)))return
    const css=values.map(([name,value])=>name+': '+value).join('; ')
    const old=attribute(target,'style')
    if(old){
      if(/!important|[{}]/i.test(old.value))return
      return {...old,value:escape(old.value+'; '+css)}
    }
    if(/\sstyle\b/i.test(target.raw))return
    const at=target.start+target.raw.replace(/\/?>$/,'').length
    return {start:at,end:at,value:' style="'+css+'"'}
  }
  if(property==='display'&&row.status==='pending'&&to==='none'&&target){
    if(!row.tag||['body','head','html'].includes(row.tag))return
    const words=page.text.filter(n=>n.start>target.start&&n.end<=target.end).map(n=>decode(n.raw)).join('').trim().replace(/\s+/g,' ').slice(0,80)
    const label=attribute(target,'aria-label')?.value||attribute(target,'alt')?.value||''
    if(row.fingerprint!==[target.tag,label,words].join('|'))return
    return {start:target.start,end:target.end,value:'',remove:true}
  }
  if(['alt','placeholder'].includes(property)){
    const attr=attribute(target,property)
    if(attr&&attr.value===from)return {...attr,value:escape(to)}
  }
}
function install(root,row,assets,files){
  const item=assets?.[row.to]
  if(!item||!/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(item.data))return
  const [header,data]=item.data.split(',')
  const bytes=Buffer.from(data,'base64')
  const ext=header.split('/')[1].split(';')[0].split('+')[0]
  if(ext==='svg'){
    const svg=bytes.toString()
    if(!svg.startsWith('<svg')||/<(?!\/?(?:svg|g|path|rect|circle|ellipse|polygon|polyline|line|defs|linearGradient|radialGradient|stop|clipPath|mask|title|desc)\b)|\s(?:on\w+|href|style|[\w-]+:href)\s*=|url\((?!#)|&#|\\|<!/i.test(svg))throw Error('Invalid SVG')
  }
  const stem=item.name.replace(/\.[^.]+$/,'').replace(/[^a-z0-9_-]/gi,'-')||'image'
  let file
  for(let n=0;;n++){
    file='images/'+stem+(n?'-'+n:'')+'.'+ext
    if(!existsSync(join(root,file))&&!files.some(f=>f.file===file))break
  }
  files.push({file,before:null,after:bytes})
  return file
}
export function applyStatic(root,file,doc,{digest,mode='folder',dry=false}={}){
  root=realpathSync(root)
  if(!dry)recover(root)
  if(!/\.html?$/i.test(file))throw Error('Expected project HTML')
  const path=resolveFile(root,file)
  if(realpathSync(path)!==path)throw Error('Invalid path')
  const before=readFileSync(path)
  const html=before.toString()
  if(!before.equals(Buffer.from(html))||!digest||hash(before)!==digest)throw Error('HTML changed')
  const page=mode==='folder'?parse(html):null
  const manual=[],edits=[],files=[]
  const css=doc.elements.filter(r=>r.source&&!r.review)
  if(page&&(css.length||doc.variables?.length)){
    const prepared=prepare(root,{...doc,elements:css,variables:doc.variables||[]})
    files.push(...prepared.files)
    manual.push(...prepared.manual)
  }
  const installed=new Map()
  for(const row of doc.elements){
    if(page&&css.includes(row))continue
    if(row.property==='image'){
      let path=installed.get(row.to)
      if(!path){
        path=install(root,row,doc.assets,files)
        if(path)installed.set(row.to,path)
      }
      const reference='../'.repeat(file.split('/').length-1)+path
      const id=row.imageId||/^#([\w-]+)$/.exec(row.selector)?.[1]
      const node=id&&page&&unique(page.nodes.filter(n=>attribute(n,'id')?.value===id))
      const attr=node&&attribute(node,'src')
      if(path&&row.kind==='box'&&node&&node.tag===row.tag&&!row.review&&!doc.otherViews?.length&&!doc.versionName){
        const css=`background-image:url('${reference}');background-position:center;background-repeat:no-repeat;background-size:cover`+(row.hideText?';color:transparent':'')
        const old=attribute(node,'style')
        const at=node.start+node.raw.replace(/\/?>$/,'').length
        if(old&&!/!important|[{}]/i.test(old.value))edits.push({...old,value:escape(old.value+';'+css)})
        else if(!/\sstyle\b/i.test(node.raw))edits.push({start:at,end:at,value:' style="'+css+'"'})
        else manual.push(row)
      }else if(path&&node?.tag==='img'&&attr?.value===row.from&&!row.review&&!doc.otherViews?.length&&!doc.versionName){
        edits.push({...attr,value:reference})
        const sources=node.parent?.tag==='picture'?page.nodes.filter(n=>n.parent===node.parent&&n.tag==='source'):[]
        for(const element of [node,...sources]){
          const responsive=attribute(element,'srcset')
          if(responsive)edits.push({...responsive,value:reference})
        }
      }else manual.push({...row,newFile:path})
      continue
    }
    const change=locate(doc.otherViews?.length||doc.versionName?null:page,row)
    if(change)edits.push(change)
    else manual.push(row)
  }
  let after=html,limit=html.length
  const removed=edits.filter(edit=>edit.remove)
  const effective=edits.filter(e=>!removed.some(r=>e!==r&&e.start>r.start&&e.end<=r.end))
  for(const {start,end,value} of effective.sort((a,b)=>b.start-a.start)){
    if(end>limit)throw Error('Overlapping edits')
    after=after.slice(0,start)+value+after.slice(end)
    limit=start
  }
  if(after!==html)files.push({file,before,after})
  return {manual,preview:after,files:files.map(f=>f.file),id:!dry&&files.length?transact(root,files):null}
}

export function stageAssets(root,doc){
  root=realpathSync(root)
  recover(root)
  const files=[],installed=new Map()
  const manual=doc.elements.map(row=>{
    if(row.property!=='image')return row
    if(!installed.has(row.to))installed.set(row.to,install(root,row,doc.assets,files))
    return {...row,newFile:installed.get(row.to)}
  })
  return {manual,id:files.length?transact(root,files):null}
}
