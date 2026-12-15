import {report} from './export.js'
import {locate,supported,fileOK} from './source.js'

function files(ctx,rows){
  const files=new Set([...(ctx.config.sourceFiles||[]),...Object.values(ctx.config.sourceMap||{}).map(s=>s.file).filter(Boolean)])
  for(const link of ctx.doc.querySelectorAll('link[rel=stylesheet]')){
    const url=new URL(link.href)
    if(url.origin===location.origin&&url.href.startsWith(new URL('.',ctx.doc.URL).href))
      files.add(url.href.slice(new URL('.',ctx.doc.URL).href.length))
  }
  for(const el of ctx.doc.querySelectorAll('style')){
    const pieces=el.textContent.split(/\/\* ── ([\w./-]+\.css) ── \*\//)
    for(let i=1;i<pieces.length;i+=2){
      if(rows.some(r=>pieces[i+1].includes(r.variable||r.selector)))files.add('src/'+pieces[i])
    }
  }
  return [...files].filter(fileOK)
}

async function read(file,doc){
  const response=await fetch(new URL(file,doc.URL),{mode:'same-origin',cache:'no-store',redirect:'error'})
  if(!response.ok)throw Error(file)
  const bytes=await response.arrayBuffer()
  const hash=await crypto.subtle.digest('SHA-256',bytes)
  const sha256=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')
  return {file,sha256,css:new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes)}
}

export async function buildDelivery(ctx,version){
  const rows=(version?.rows||ctx.draft.rows).map(r=>({...r}))
  const others=[]
  for(const k of Object.keys(version?{}:ctx.storage||{})){
    if(!k.startsWith(ctx.startKey)||!k.endsWith(']')||k===ctx.draft.key)continue
    try{
      const [viewport,variant]=JSON.parse(k.slice(k.indexOf('[')))[1].split('@')
      const saved=JSON.parse(ctx.storage.getItem(k))
      if(!saved.length)continue
      const part=report(ctx.title,viewport,saved,ctx.model.rootPx)
      others.push({...part,variant})
    }catch{ctx.ui.tell('另一个视口的草稿已损坏，原稿保留')}
  }
  const candidates=rows.filter(supported)
  let sources=[]
  if(candidates.length&&crypto.subtle){
    try{sources=await Promise.all(files(ctx,candidates).map(path=>read(path,ctx.doc)))}
    catch{ctx.ui.tell('源文件读取失败，已保留改动单供工程核对')}
  }
  const manual=[]
  const targets={}
  for(const [id,n] of ctx.byId){
    if(n.virtual)continue
    if(rows.some(r=>r.selector===id||r.group&&JSON.parse(r.to).members?.includes(id))){
      targets[id]={name:n.name,selector:id}
    }
  }
  for(const row of rows){
    delete row.source
    const node=ctx.byId.get(row.selector)
    if(row.variable){
      const t=ctx.model.tokens.get(row.selector===':root'?row.variable:row.selector+'|'+row.variable)
      if(t)row.references=[...t.uses].map(el=>ctx.nodes.get(el)?.name).filter(Boolean)
    }else if(row.property.startsWith('filter.')&&node?.asset){
      const a=node.asset
      row.layer=a.split?'临时纸层':a.pseudo||a.target.localName
      if(a.pseudo||a.split||a.target!==node.el||a.vars){
        manual.push(row.name+' · '+row.label+' · '+row.layer)
        continue
      }
    }
    const matches=sources.flatMap(({file,sha256,css})=>locate(css,row).map(({offset})=>({file,sha256,offset})))
    if(!version&&matches.length===1&&!others.length&&!ctx.paint.missing.has(row.selector)&&ctx.viewport==='wide'&&ctx.variant==='default'){
      row.source=matches[0]
    }else manual.push(row.name+' · '+row.label)
  }
  const data=report(ctx.title,ctx.viewport,rows,ctx.model.rootPx)
  const json=JSON.parse(data.json)
  if(version){
    json.versionName=version.name
    data.markdown='版本 · '+version.name+'\n\n'+data.markdown
  }
  json.variant=ctx.variant
  json.targets=targets
  json.width=ctx.doc.defaultView.innerWidth
  json.rootPx=ctx.model.rootPx
  json.coverage='当前已加载的可见对象，隐藏状态与其他页面需另核对'
  json.otherViews=others.map(part=>({...JSON.parse(part.json),variant:part.variant}))
  for(const part of others){
    data.markdown+='\n\n'+part.markdown+'\n状态 · '+part.variant
    manual.push(JSON.parse(part.json).viewport+' · '+part.variant+' 视口改动')
  }
  json.manual=manual
  json.path=ctx.page
  if(manual.length)data.markdown+='\n## 需工程处理\n'+manual.map(n=>'- '+n).join('\n')
  data.markdown+='\n\n写回候选 '+rows.filter(r=>r.source).length+' 项。写回前请核对共享范围。\n'
  return {...data,json:JSON.stringify(json,null,2)}
}
