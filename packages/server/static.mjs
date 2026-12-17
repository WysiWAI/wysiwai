import {styles} from './styles.mjs'
import {place} from './place.mjs'
import {resolveFile} from './policy.mjs'
import {prepare} from './apply.mjs'
import {tidy,joins} from '../core/text/lines.js'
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
  const nodes=[],text=[],stack=[],styles=[]
  let head
  const re=/<!--[\s\S]*?-->|<(script|style|textarea|template)\b[^>]*>[\s\S]*?<\/\1\s*>|<\/?[\w!-]+(?:[^"'<>]|"[^"]*"|'[^']*')*>|[^<]+/gi
  let at=0
  for(const m of html.matchAll(re)){
    const [raw,skip]=m
    if(m.index!==at)return
    at+=raw.length
    if(skip?.toLowerCase()==='style'){
      const offset=raw.indexOf('>')+1
      styles.push({start:m.index+offset,css:raw.slice(offset,raw.lastIndexOf('<'))})
    }
    if(skip||raw.startsWith('<!'))continue
    if(!raw.startsWith('<')){
      text.push({raw,parent:stack.at(-1),start:m.index,end:at})
      continue
    }
    const tag=raw.match(/^<\/?([\w-]+)/)?.[1].toLowerCase()
    if(raw.startsWith('</')){
      const node=stack.pop()
      if(node?.tag!==tag)return
      if(tag==='head')head=m.index
      node.end=at
      continue
    }
    const node={tag,start:m.index,end:at,raw,parent:stack.at(-1)}
    nodes.push(node)
    if(!voidTag.test(tag)&&!raw.endsWith('/>'))stack.push(node)
  }
  if(stack.length||at!==html.length)return
  return {nodes,text,styles,head}
}
function attribute(node,name){
  // Consume whole values so text inside another attribute cannot become a match.
  const attrs=[...node.raw.matchAll(/\s+([^\s=/>]+)\s*=\s*("[^"]*"|'[^']*'|[^\s"'=<>]+)/g)]
    .filter(m=>m[1].toLowerCase()===name)
  if(attrs.length!==1)return
  const m=attrs[0],quoted=/^["']/.test(m[2])
  const end=node.start+m.index+m[0].length
  if(!quoted){
    if(!['id','rel','href','data-wysiwai','src','srcset','alt','placeholder','aria-label'].includes(name))return
    return {start:end-m[2].length,end,value:decode(m[2]),bare:true}
  }
  return {start:end-m[2].length+1,end:end-1,value:decode(m[2].slice(1,-1))}
}
// A line typed into the editor is a line on the page, not a blank in the source.
const typed=s=>escape(s).replaceAll('\n','<br>')
// Rewrites words and breaks as one stretch. Breaks that stay keep their own tag.
function rewrite(page,node,{from,to}){
  const inner=page.nodes.filter(n=>n.start>node.start&&n.end<=node.end)
  if(inner.some(n=>n.tag!=='br'||n.parent!==node))return
  const list=[...page.text.filter(n=>n.parent===node),...inner].sort((a,b)=>a.start-b.start)
  if(!list.length||list.some((n,i)=>i&&n.start!==list[i-1].end))return
  const segments=[''],breaks=[]
  for(const n of list)n.tag?(breaks.push(n.raw),segments.push('')):segments[segments.length-1]+=n.raw
  if(/[{}]/.test(from)||tidy(segments.map(decode))!==from)return
  const lines=to.split('\n'),edge=/^(\s*)[\s\S]*?(\s*)$/
  while(lines.length<segments.length&&!segments.slice(lines.length).join('').trim())lines.push('')
  const same=lines.length===segments.length
  const value=lines.map((line,i)=>{
    const [,a,z]=edge.exec(segments[i]??'')
    return (i?breaks[i-1]??'<br>':'')+(same||!i?a:'')+escape(line)+(same?z:i===lines.length-1?edge.exec(segments.at(-1))[2]:'')
  }).join('')
  return {start:list[0].start,end:list.at(-1).end,value}
}
function loosen(page,node){
  const list=[...page.text,...page.nodes.filter(n=>n.tag==='br')].filter(n=>n.start>node.start&&n.end<=node.end).sort((a,b)=>a.start-b.start)
  const found=joins(list.map(n=>n.tag?{br:n}:{text:decode(n.raw)})),breaks=list.filter(n=>n.tag)
  const edits=breaks.flatMap((n,i)=>found[i]===null?[]:[{start:n.start,end:n.end,value:found[i]}])
  return edits.length?edits:undefined
}
const unique=list=>list.length===1?list[0]:null
function locate(page,row){
  if(!page||row.review)return
  const {selector,property,from,to}=row
  const id=/^#([\w-]+)$/.exec(selector)?.[1]
  const target=id&&unique(page.nodes.filter(n=>attribute(n,'id')?.value===id))
  if(id&&(!target||row.tag&&target.tag!==row.tag))return
  if(['text.lines','text.breaks'].includes(property)){
    const spot=place(page,row,{attribute,decode})
    if(!spot||row.tag&&spot.tag!==row.tag)return
    return property==='text.lines'?rewrite(page,spot,row):loosen(page,spot)
  }
  if(property.startsWith('text.')){
    const spot=place(page,row,{attribute,decode}),same=page.text.filter(n=>decode(n.raw)===from)
    let owner=spot
    if(/^text\.\d+\./.test(property)){
      // File offsets must describe the same sequence of child nodes as the DOM.
      for(const index of property.slice(5).split('.').slice(0,-1)){
        if(!owner)return
        const children=[...page.nodes,...page.text].filter(n=>n.parent===owner).sort((a,b)=>a.start-b.start)
        if(children.some((n,i)=>n.start!==(i?children[i-1].end:owner.start+owner.raw.length)))return
        owner=children[Number(index)]
        if(!/^(span|em|strong|b|i|u|s|small|mark|sub|sup|code)$/.test(owner?.tag))return
      }
    }
    const hit=owner&&unique(same.filter(n=>n.parent===owner))
    if(hit?.parent&&(!id||spot===target)&&(!row.tag||spot.tag===row.tag)&&!/[{}]/.test(from)){
      return {start:hit.start,end:hit.end,value:from.includes('\n')||hit.parent.tag==='pre'?escape(to):typed(to)}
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
    if(attr&&attr.value===from)return {...attr,value:attr.bare?'"'+escape(to)+'"':escape(to)}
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
export function applyStatic(root,file,doc,{digest,mode='folder',dry=false,originals}={}){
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
  const views=[doc,...doc.otherViews||[]]
  const written=[],notes=[],rows=[]
  for(const view of views){
    const stamp=row=>({...row,viewport:view.viewport,variant:view.variant})
    notes.push(...(view.annotation||[]).map(stamp))
    rows.push(...[...view.variables||[],...view.elements].map(stamp))
  }
  const plan=styles({root,file,html,page,attribute,decode,originals,edits,files,escape,points:doc.points,rows})
  const single={...doc,otherViews:[]}
  const installed=new Map()
  for(const row of rows){
    if(row.property==='annotation')continue
    if(row.viewport&&row.viewport!=='wide'&&!row.plan||row.variant&&row.variant!=='default'){
      manual.push({...row,reason:'view'})
      continue
    }
    if(page&&row.plan&&!row.variable&&!doc.versionName&&row.variant==='default'){
      const reason=plan.add(row)
      if(reason)manual.push({...row,reason})
      else written.push({...row,file:plan.targets.get(row)})
      continue
    }
    if(page&&row.source&&!row.review){
      const prepared=prepare(root,{...single,viewport:'wide',elements:row.variable?[]:[row],variables:row.variable?[row]:[],groups:[]})
      if(prepared.files.length){written.push({...row,file:row.source.file});continue}
    }
    if(row.variable){manual.push(row);continue}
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
      if(path&&row.kind==='box'&&node&&node.tag===row.tag&&!row.review&&!doc.versionName){
        const props=[['background-image',`url('${reference}')`],['background-position','center'],['background-repeat','no-repeat'],['background-size','cover']]
        if(row.hideText)props.push(['color','transparent'])
        if(plan.inline(node,props))written.push({...row,file})
        else manual.push(row)
      }else if(path&&node?.tag==='img'&&attr?.value===row.from&&!row.review&&!doc.versionName){
        written.push({...row,file})
        edits.push({...attr,value:reference})
        const sources=node.parent?.tag==='picture'?page.nodes.filter(n=>n.parent===node.parent&&n.tag==='source'):[]
        for(const element of [node,...sources]){
          const responsive=attribute(element,'srcset')
          if(responsive)edits.push({...responsive,value:reference})
        }
      }else manual.push({...row,newFile:path})
      continue
    }
    const change=locate(doc.versionName?null:page,row)
    if(change){edits.push(...[change].flat());written.push({...row,file})}
    else manual.push(row)
  }
  const sources=written.filter(r=>r.source&&!r.plan)
  if(sources.length)files.push(...prepare(root,{...single,viewport:'wide',elements:sources.filter(r=>!r.variable),variables:sources.filter(r=>r.variable)}).files)
  if(originals){
    for(const row of manual)if(row.newFile&&!written.some(w=>w.property==='image'&&w.to===row.to)){
      const i=files.findIndex(f=>f.file===row.newFile)
      if(i!==-1)files.splice(i,1)
      delete row.newFile
    }
  }
  plan.flush()
  let after=html,limit=html.length
  const removed=edits.filter(edit=>edit.remove)
  const effective=edits.filter(e=>!removed.some(r=>e!==r&&e.start>r.start&&e.end<=r.end))
  for(const {start,end,value} of effective.sort((a,b)=>b.start-a.start)){
    if(end>limit)throw Error('Overlapping edits')
    after=after.slice(0,start)+value+after.slice(end)
    limit=start
  }
  if(after!==html)files.push({file,before,after})
  return {manual,written,notes,created:files.filter(f=>f.before===null).map(f=>f.file),preview:after,files:files.map(f=>f.file),id:!dry&&files.length?transact(root,files):null}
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
