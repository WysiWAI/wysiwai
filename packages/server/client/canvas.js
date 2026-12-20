import {key} from './core/groups.js'
import {keyOf,encodeRow} from './core/draft.js'
import {measure} from './core/swatches/measure.js'
import {design} from './core/swatches/design.js'
function describe(n){
  const el=n.el,cs=el&&getComputedStyle(el)
  return {selector:key(n),type:n.type,name:n.name,text:el?.textContent.trim().slice(0,400).replace(/[\uD800-\uDBFF]$/,''),
    source:{path:el?.ownerDocument.location.pathname,tag:el?.localName,selector:key(n)},
    parent:n.parent&&key(n.parent),children:n.children?.slice(0,12).map(key),
    style:cs&&{color:cs.color,background:cs.backgroundColor,font:cs.font,width:cs.width,height:cs.height,radius:cs.borderRadius}}
}
function compare(versions,{left,right}){
  const rows=id=>new Map(versions.find(v=>v.id===id).rows.map(r=>[keyOf(r),r]))
  const a=rows(left||versions[2]?.id||'original'),b=rows(right||'current')
  return [...new Set([...a.keys(),...b.keys()])].flatMap(k=>{
    const before=a.get(k),after=b.get(k)
    if(before?.to===after?.to)return []
    return [{...encodeRow(after||before),from:before?.to??after.from,to:after?.to??before.from}]
  })
}
function piece(text,offset,size=12000){
  const chunk=text.slice(offset,offset+size).replace(/[\uD800-\uDBFF]$/,'')
  const end=offset+chunk.length
  return {chunk,next:end<text.length?end:null}
}
// The editor can navigate or switch canvas while a provider is answering.
const scopes=new WeakMap()
function scope(session){
  if(!scopes.has(session))scopes.set(session,crypto.randomUUID())
  return scopes.get(session)
}
let exportCache=null
export async function execute(handle,{tool,args}){
  const s=handle.session
  const {offset=0,limit=20,query='',section='elements'}=args
  let rows,ownerNotes
  switch(tool){
    case 'propose':
      if(args.wowoScope && args.wowoScope!==scope(s))return {changed:true}
      return s.proposals.add(args)
    case 'design':{
      const groups=measure(s),notes=s.reasons.list()
      return {revision:s.draft.revision,...piece(design(groups,notes,s.reasons.attach(groups)),offset),
        ownerNotes:offset?undefined:notes.map(({target:{places,...target},why,avoid})=>({target,why,avoid}))}
    }
    case 'selection':{
      // A virtual group owns geometry but no DOM style. Offer its real members.
      const units=args.wowo?s.units.flatMap(n=>n.virtual?n.members.map(el=>s.nodes.get(el)).filter(Boolean):n):s.units
      rows=units.map(describe)
      break
    }
    case 'layers':
      rows=[...s.byId.values()].filter(n=>!args.wowo||!n.virtual)
        .filter(n=>!query||[n.name,n.type,n.el?.textContent].join(' ').toLowerCase().includes(query.toLowerCase()))
      break
    case 'versions':{
      if(args.action==='save'&&(!args.name?.trim()||!s.revisions.add(args.name.trim())))throw Error()
      const versions=s.revisions.choices()
      rows=args.action==='compare'?compare(versions,args):versions.map(({id,name,time})=>({id,name,time}));break
    }
    case 'export':case 'changes':{
      if(tool==='export'){
        if(!exportCache||exportCache.revision!==s.draft.revision||exportCache.page!==s.page||exportCache.viewport!==s.viewport||offset===0){
          const doc=JSON.parse((await handle.exportChanges()).json)
          exportCache={revision:doc.revision,page:s.page,viewport:s.viewport,text:JSON.stringify(doc)}
        }
        return {revision:exportCache.revision,...piece(exportCache.text,offset)}
      }
      const doc=JSON.parse((await handle.exportChanges()).json)
      const views=[doc,...doc.otherViews]
      const collect=field=>views.flatMap(v=>v[field].map(row=>({...row,viewport:v.viewport,variant:v.variant})))
      const allNotes=collect('annotation')
      ownerNotes=section==='annotation'?allNotes.slice(offset,offset+limit):allNotes
      rows=section==='otherViews'?doc.otherViews:collect(section).filter(r=>r.property!=='annotation')
      if(section==='otherViews')rows=rows.map(({annotation,elements,...view})=>({...view,elements:elements.filter(r=>r.property!=='annotation')}))
      break
    }
    default:throw Error()
  }
  const items=rows.slice(offset,offset+limit)
  return {...(args.wowo?{scope:scope(s)}:{}),ownerNotes,revision:s.draft.revision,total:rows.length,next:offset+limit<rows.length?offset+limit:null,items:section==='annotation'?[]:tool==='layers'?items.map(describe):items}
}
