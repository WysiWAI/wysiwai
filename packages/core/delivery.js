import {trText} from './locales/index.js'
import {report} from './export.js'
import {bundle} from './assets/assets.js'
import {decodeRow} from './draft.js'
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
      const part=report(ctx.title,viewport,saved.map(decodeRow),ctx.model.rootPx)
      others.push({...part,variant})
    }catch{ctx.ui.tell(trText('deliveryAnotherViewportHasA'))}
  }
  const candidates=rows.filter(supported)
  let sources=[]
  if(candidates.length&&crypto.subtle){
    try{sources=await Promise.all(files(ctx,candidates).map(path=>read(path,ctx.doc)))}
    catch{ctx.ui.tell(trText('deliverySourceUnavailableReviewThe'))}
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
    if(ctx.paint.missing.has(row.selector)||version||others.length||ctx.viewport!=='wide'||ctx.variant!=='default')row.review=true
    const node=ctx.byId.get(row.selector)
    if(!version&&node&&row.property==='effects'&&row.layer==='self'&&row.styleValues){
      const style=ctx.doc.defaultView.getComputedStyle(node.el)
      for(const key of ['filter','backdrop-filter']){
        if(key in row.styleValues)row.styleValues={...row.styleValues,[key]:style.getPropertyValue(key)}
      }
    }
    if(row.variable){
      const t=ctx.model.tokens.get(row.selector===':root'?row.variable:row.selector+'|'+row.variable)
      if(t)row.references=[...t.uses].map(el=>ctx.nodes.get(el)?.name).filter(Boolean)
    }else if(row.property.startsWith('filter.')&&node?.asset){
      const a=node.asset
      row.layer=a.split?trText('deliveryTemporaryLayer'):a.pseudo||a.target.localName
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
    data.markdown=trText('deliveryVersion')+version.name+'\n\n'+data.markdown
  }
  json.revision=ctx.draft.revision
  json.variant=ctx.variant
  json.targets=targets
  json.width=ctx.doc.defaultView.innerWidth
  json.rootPx=ctx.model.rootPx
  json.coverage=trText('deliveryOnlyLoadedVisibleObjects')
  json.otherViews=others.map(part=>({...JSON.parse(part.json),variant:part.variant}))
  for(const part of others){
    data.markdown+='\n\n'+part.markdown+trText('deliveryNstate')+part.variant
    manual.push(JSON.parse(part.json).viewport+' · '+part.variant+trText('deliveryViewportChanges'))
  }
  json.assets=await bundle([...rows,...json.otherViews.flatMap(v=>v.elements)])
  json.manual=manual
  json.path=ctx.page
  if(manual.length)data.markdown+=trText('deliveryNManualReviewN')+manual.map(n=>'- '+n).join('\n')
  const written=rows.filter(r=>r.source).length
  data.markdown+=written
    ?trText('deliveryNNcandidatesForWriteback')+written+trText('deliveryCheckSharedUsesFirst')
    :trText('deliveryNoWritebackCandidates')
  return {...data,json:JSON.stringify(json,null,2)}
}
