const key=(path,v)=>'wysiwai:'+JSON.stringify([path,v.viewport+'@'+v.variant])
const same=(a,b)=>a.property===b.property&&a.selector===b.selector
const rows=(store,k)=>JSON.parse(store[k]||'[]')
function save(store,k,list){
  if(list.length)store[k]=JSON.stringify(list)
  else delete store[k]
  store[k+':revision']=String(Number(store[k+':revision']||0)+1)
}
export function check(state,path,doc){
  for(const v of [doc,...doc.otherViews||[]]){
    const k=key(path,v)
    if(Number(state.cache?.store[k+':revision']||0)!==v.revision)throw Error('Draft changed')
  }
}
export function complete(state,path,doc,{written,manual,id}){
  state.cache??={store:{},assets:{}}
  const store=state.cache.store??={}
  state.removed=[]
  for(const v of [doc,...doc.otherViews||[]]){
    const k=key(path,v)
    const left=rows(store,k).filter(r=>{
      const found=written.find(w=>key(path,w)===k&&same(w,r)&&w.to===r.to)
      if(found)state.removed.push({k,row:r})
      return !found
    })
    save(store,k,left)
  }
  state.undo=id
  state.viewport=doc.viewport
  state.epoch=(state.epoch||0)+1
  state.checks=written.filter(w=>w.plan).map(w=>({...w,expected:w.plan.expected}))
  state.result={manual,written:written.length,checking:state.checks.length>0}
}
export function restore(state,items=state.removed||[]){
  state.cache??={store:{},assets:{}}
  const store=state.cache.store??={}
  for(const {k,row} of items){
    const list=rows(store,k)
    const newer=list.find(r=>same(r,row))
    if(newer){
      newer.from=row.from
      if(row.identity)newer.identity=row.identity
      if(row.fingerprint)newer.fingerprint=row.fingerprint
    }else list.push(row)
    save(store,k,list)
  }
}
export function verified(state,path,{failed,epoch}){
  if(epoch!==state.epoch||!state.result?.checking)throw Error()
  const missed=state.checks.filter((_,i)=>failed.includes(i))
  if(missed.length){
    restore(state,state.removed.filter(({k,row})=>missed.some(w=>key(path,w)===k&&same(w,row))))
    state.epoch++
    state.result.written-=missed.length
    state.result.missed=missed.length
    state.result.manual.push(...missed.map(w=>({...w,reason:'missed'})))
  }
  state.result.checking=false
  delete state.checks
}
