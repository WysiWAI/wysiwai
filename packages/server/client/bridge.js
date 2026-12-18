const origin=document.querySelector('[data-shell]').dataset.shell
const send=(action,value,id)=>parent.postMessage({action,value,id},origin)
let initializing,flush,handle,last='',ctx,selected=[],assets={}
async function init({cache={},path,viewport,epoch,kind}){
  const saved=k=>k.startsWith('wysiwai:')||['wysiwai.language','wysiwai.theme','wysiwai.intro'].includes(k)
  for(const k of Object.keys(localStorage))if(saved(k))localStorage.removeItem(k)
  for(const [k,v] of Object.entries(cache.store||{}))if(saved(k))localStorage.setItem(k,v)
  // Edits made just before a reload may not have reached the shell; they wait in this tab and go out again now.
  const left=JSON.parse(sessionStorage.getItem('wysiwai-unsent')||'null')
  sessionStorage.removeItem('wysiwai-unsent')
  if(left?.epoch===epoch)for(const [k,v] of Object.entries(left.store))if(saved(k))v===null?localStorage.removeItem(k):localStorage.setItem(k,v)
  const {request,bundle}=await import('./core/assets/assets.js')
  const {key}=await import('./core/groups.js')
  assets=cache.assets||{}
  for(const [id,{name,data}] of Object.entries(assets)){
    if(!data.startsWith('data:image/'))continue
    const web=await (await fetch(data)).blob()
    await request('readwrite',s=>s.put({name,web,original:web},id))
  }
  selected=cache.selected||[]
  const {mountWysiWAI}=await import('./core/index.js')
  handle=await mountWysiWAI({canvasURL:path,page:path,collaborative:true,kind,onDraftSaved:()=>queueMicrotask(sync),onReview:()=>send('review')})
  if(viewport&&viewport!=='wide')handle.setViewport(viewport)
  let previous=cache.store||{},pending
  function sync(){
    if(pending)return pending.then(sync)
    pending=publish().finally(()=>{pending=null})
    return pending
  }
  async function publish(){
    const s=handle.session
    if(!s||!s.doc.defaultView)return
    if(s!==ctx){
      ctx=s
      if(!s.units.length)s.select(selected.map(k=>s.byId.get(k)).filter(Boolean))
    }
    selected=s.units.map(key)
    const store=Object.fromEntries(Object.keys(localStorage).filter(saved).map(k=>[k,localStorage.getItem(k)]))
    const signature=JSON.stringify([store,selected])
    if(signature===last)return
    const changed=[...new Set([...Object.keys(previous),...Object.keys(store)])]
      .filter(k=>previous[k]!==store[k])
    const missing=s.draft.rows.filter(r=>r.property==='image'&&!assets[r.to])
    if(missing.length)Object.assign(assets,await bundle(missing))
    const bases=Object.fromEntries(changed.filter(k=>k.endsWith(']')).map(k=>[k,previous[k]??null]))
    send('cache',{store,selected,assets,epoch,changed,bases})
    previous=store
    last=signature
  }
  addEventListener('pagehide',()=>{
    const store=Object.fromEntries(Object.keys(localStorage).filter(saved).map(k=>[k,localStorage.getItem(k)]))
    const diff=[...new Set([...Object.keys(previous),...Object.keys(store)])].filter(k=>previous[k]!==store[k])
    if(diff.length)try{sessionStorage.setItem('wysiwai-unsent',JSON.stringify({epoch,store:Object.fromEntries(diff.map(k=>[k,store[k]??null]))}))}catch{}
  })
  flush=sync
  await sync();setInterval(sync,160)
}
addEventListener('message',async e=>{
  if(e.origin!==origin||e.source!==parent)return
  const {action,value,id}=e.data
  try{
    if(action==='init')return await (initializing=init(value))
    await initializing
    if(action==='sync'){await flush();return send('reply',{},id)}
    if(action==='verify'){
      const {verify}=await import('./plan.js')
      return send('reply',verify(handle.session,value),id)
    }
    if(action==='command'){
      const result=await (await import('./canvas.js')).execute(handle,value)
      await flush()
      return send('reply',result,id)
    }
    if(action==='export'){
      const doc=JSON.parse((await handle.exportChanges()).json)
      await flush()
      const {annotate}=await import('./plan.js')
      return send('reply',annotate(handle.session,doc),id)
    }
  }catch{send('reply',null,id)}
})
send('ready')
