export function source(kind,location){
  if(!['folder','devserver','url'].includes(kind)||typeof location!=='string'||!location)throw Error('Invalid source')
  return {kind,location,write:kind==='folder'?'static':'manual'}
}

export function upgrade(doc){
  if(![2,3].includes(doc?.schemaVersion))throw Error('Unsupported change format')
  const validRows=rows=>Array.isArray(rows)&&rows.every(r=>typeof r?.selector==='string'&&r.selector&&typeof r.property==='string'&&r.property&&typeof r.to==='string')
  if(!validRows(doc.elements)||!validRows(doc.variables))throw Error('Invalid change')
  if(doc.annotation!==undefined&&!Array.isArray(doc.annotation))throw Error('Invalid annotation')
  if(doc.otherViews!==undefined){
    if(!Array.isArray(doc.otherViews)||doc.otherViews.some(v=>!v||typeof v!=='object'||!validRows(v.elements||[])||!validRows(v.variables||[])||(v.annotation!==undefined&&!Array.isArray(v.annotation))))throw Error('Invalid view')
  }
  const revision=doc.revision??0
  if(!Number.isSafeInteger(revision)||revision<0)throw Error('Invalid revision')
  return {annotation:[],proposal:[],baseRevision:null,contentOrigin:'page',...doc,revision,schemaVersion:3}
}
