import {prepare} from './sanitize.js'
import {trText as t} from '../locales/index.js'
let connection
export function request(mode,fn){
  connection??=new Promise((resolve,reject)=>{
    const open=indexedDB.open('wysiwai',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('assets')
    open.onsuccess=()=>resolve(open.result)
    open.onerror=()=>{connection=null;reject(open.error)}
  })
  return connection.then(db=>new Promise((resolve,reject)=>{
    const tx=db.transaction('assets',mode)
    const req=fn(tx.objectStore('assets'))
    tx.oncomplete=()=>resolve(req.result)
    tx.onabort=()=>reject(tx.error)
  }))
}
export const load=id=>request('readonly',store=>store.get(id))
export async function save(file,compress){
  const result=await prepare(file,compress)
  const id=crypto.randomUUID?.()||Date.now()+'-'+Math.random()
  const name=(file.name||'image').replace(/\.[^.]+$/,'').replace(/[^\w-]+/g,'-')+'.'+result.web.type.split('/')[1].split('+')[0]
  try{await request('readwrite',store=>store.add({...result,name},id))}
  catch{throw Error(t('storageFull'))}
  return {id,original:result.original.size,web:result.web.size}
}
export function dataUrl(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(reader.error)
    reader.readAsDataURL(file)
  })
}
export async function bundle(rows){
  const assets={}
  for(const row of rows){
    if(row.property!=='image'||assets[row.to])continue
    const item=await load(row.to)
    if(!item)throw Error(t('missingImage'))
    assets[row.to]={name:item.name,data:await dataUrl(item.web)}
  }
  return assets
}
export async function release(ctx,removed){
  const candidates=new Set(removed.filter(r=>r.property==='image').map(r=>r.to))
  if(!candidates.size)return
  function used(){
    const history=[ctx.draft.rows,...ctx.draft.past,...ctx.draft.future]
    const prefix=(ctx.config?.storagePrefix||'wysiwai')+':'
    const records=Object.keys(ctx.storage).filter(k=>k.startsWith(prefix)).map(k=>ctx.storage[k])
    return [...candidates].filter(id=>!history.some(rows=>rows.some(r=>r.to===id))&&!records.some(data=>data.includes(id)))
  }
  if(used().length&&confirm(t('collect')))for(const id of used())await request('readwrite',s=>s.delete(id))
}
