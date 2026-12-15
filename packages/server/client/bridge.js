const origin=document.querySelector('[data-shell]').dataset.shell
const send=(action,value,id)=>parent.postMessage({action,value,id},origin)
let initializing,flush,handle,last='',ctx,selected=[],assets={}
async function init({cache={},path,viewport,epoch,kind}){
  const saved=k=>k.startsWith('wysiwai:')||['wysiwai.language','wysiwai.theme','wysiwai.intro'].includes(k)
  for(const k of Object.keys(localStorage))if(saved(k))localStorage.removeItem(k)
  for(const [k,v] of Object.entries(cache.store||{}))if(saved(k))localStorage.setItem(k,v)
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
  handle=await mountWysiWAI({canvasURL:path,page:path,collaborative:true,kind,onReview:()=>send('review')})
  if(viewport&&viewport!=='wide')handle.setViewport(viewport)
  let busy=false
  async function sync(){
    const s=handle.session
    if(!s||busy||!s.doc.defaultView)return
    busy=true
    try{
      if(s!==ctx){
        ctx=s
        if(!s.units.length)s.select(selected.map(k=>s.byId.get(k)).filter(Boolean))
      }
      selected=s.units.map(key)
      const store=Object.fromEntries(Object.keys(localStorage).filter(saved).map(k=>[k,localStorage.getItem(k)]))
      const signature=JSON.stringify([store,selected])
      if(signature===last)return
      Object.assign(assets,await bundle(s.draft.rows))
      send('cache',{store,selected,assets,epoch});last=signature
    }finally{busy=false}
  }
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
