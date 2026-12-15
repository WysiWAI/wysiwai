export function source(kind,location){
  if(!['folder','devserver','url'].includes(kind)||typeof location!=='string'||!location)throw Error('Invalid source')
  return {kind,location,write:kind==='folder'?'static':'manual'}
}

export function upgrade(doc){
  if(![2,3].includes(doc?.schemaVersion))throw Error('Unsupported change format')
  for(const rows of [doc.elements,doc.variables]){
    if(!Array.isArray(rows)||rows.some(r=>!r?.selector||!r.property||typeof r.to!=='string'))throw Error('Invalid change')
  }
  const revision=doc.revision??0
  if(!Number.isSafeInteger(revision)||revision<0)throw Error('Invalid revision')
  return {annotation:[],proposal:[],baseRevision:null,contentOrigin:'page',...doc,revision,schemaVersion:3}
}
