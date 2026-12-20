import {wowoRoutes} from './wowo/routes.mjs'
import {dirname} from 'node:path'
import {check,complete,restore,verified} from './drafts.mjs'
import {channel} from './channel.mjs'
import http from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {records,source,defaultData} from './state.mjs'
import {sample,photo,beside} from './sample.mjs'
import {permit,worker,resolveFile} from './policy.mjs'
import {serve} from './sources/folder.mjs'
const base=fileURLToPath(new URL('../',import.meta.url))
export const secret=()=>randomBytes(32).toString('hex')
async function listen(fn){
  const sockets=new Set()
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    try{
      if(req.headers.host!==new URL(server.url).host||worker(req.headers)||!/^\/(?!\/)/.test(req.url))throw Error()
      await fn(req,res)
    }catch{if(!res.headersSent)res.writeHead(403);res.end()}
  })
  server.on('connection',s=>{sockets.add(s);s.on('close',()=>sockets.delete(s))})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  server.url='http://127.0.0.1:'+server.address().port
  server.stop=()=>new Promise(done=>{server.close(done);for(const s of sockets)s.destroy()})
  return server
}
async function body(req){
  let size=0
  const data=[]
  for await(const chunk of req){if((size+=chunk.length)>64*1024*1024)throw Error();data.push(chunk)}
  return JSON.parse(Buffer.concat(data).toString())
}
export async function host(target,{data,allowWrite=false,launch}={}){
  const db=records(data),key=secret(),machine=secret()
  let grace=0
  const tickets=new Map(),sessions=new Set([key])
  function invitation(){
    const token=secret()
    for(const [id,expires] of tickets)if(expires<Date.now())tickets.delete(id)
    tickets.set(token,Date.now()+300000)
    return shell.url+'/#join-'+token
  }
  const queue=channel(write,allowWrite,()=>active?.kind==='folder')
  const wowo=wowoRoutes(queue,data||dirname(defaultData()))
  const register=()=>db.put(name+'-active',{url:shell.url,key:machine})
  let active,state,name,page,shell,pending
  function open(target){
    const next=source(target)
    if(next.kind==='devserver'&&shell&&page&&[new URL(shell.url).host,new URL(page.url).host].includes(next.host))throw Error('Self proxy')
    const id=db.project(next)
    const stored=db.get(id)
    const previous=db.get('recent').items||[]
    db.put('recent',{items:[next.identity,...previous.filter(n=>n!==next.identity)].slice(0,8)})
    pending=null
    active=next;state=stored;name=id
    if(shell)register()
  }
  if(target)open(target)
  function info(){
    if(!active)return {recent:db.get('recent').items||[]}
    return {checks:state.checks,epoch:state.epoch||0,viewport:state.viewport,page:page.url,path:active.path,kind:active.kind,cache:state.cache,undo:!!state.undo,changed:active.changed?.()}
  }
  function write(doc,dry){
    if(active.kind!=='folder'||active.changed())throw Error()
    check(state,active.path,doc)
    const result=active.write(doc,dry)
    if(result.id){
      complete(state,active.path,doc,result)
      db.put(name,state)
    }
    const {files,manual,id,written,notes,created,diffs}=result
    return {files,manual,id,written,notes,created,diffs,checking:state.result?.checking}
  }
  function action(op,value){
    switch(op){
      case 'info':return info()
      case 'open':if(!active){open(value);return info()}break
      case 'sample':if(!active){open(sample(beside(data||defaultData()),value));return info()}break
      case 'cache':if(value.epoch!==(state.epoch||0))return {stale:true}
        {
          // A selection in another tab must not publish an old copy of every draft.
          const allowed=k=>typeof k==='string'&&(k.startsWith('wysiwai:')||['wysiwai.language','wysiwai.theme','wysiwai.intro'].includes(k))
          const store=Object.create(null)
          for(const [k,v] of Object.entries(state.cache?.store||{}))if(allowed(k))store[k]=v
          let conflict=false
          for(const k of value.changed||[]){
            if(!allowed(k))continue
            if(Object.hasOwn(value.bases||{},k)&&Object.hasOwn(store,k)&&store[k]&&store[k]!==value.bases[k]&&store[k]!==value.store?.[k]){
              store[k+':conflict:'+secret()]=store[k]
              conflict=true
            }
            if(Object.hasOwn(value.store||{},k))store[k]=value.store[k]
            else delete store[k]
          }
          const combined={...state.cache?.assets,...value.assets}
          const dump=JSON.stringify(store)
          const assets={}
          for(const [id,asset] of Object.entries(combined))if(dump.includes(id))assets[id]=asset
          state.cache={store:{...store},selected:value.selected,epoch:value.epoch,assets}
          db.put(name,state)
          return {conflict}
        }
      case 'take':return queue.take()
      case 'reply':return queue.reply(value)
      case 'status':queue.touch(!!value?.busy);return {epoch:state.epoch||0,result:state.result,changed:active.changed?.(),undo:!!state.undo}
      case 'reload':open(active.identity);return info()
      case 'preview':{
        const result=write(value,true)
        pending={doc:value,reviewId:secret(),epoch:state.epoch||0}
        return {...result,reviewId:pending.reviewId}
      }
      case 'confirm':{
        if(!pending||pending.reviewId!==value||pending.epoch!==(state.epoch||0))return {stale:true}
        const {doc}=pending
        pending=null
        return write(doc,false)
      }
      case 'verified':
        verified(state,active.path,value)
        db.put(name,state)
        return state.result
      case 'undo':
        active.undo(state.undo)
        restore(state)
        delete state.removed
        delete state.checks
        delete state.undo
        delete state.result
        state.epoch=(state.epoch||0)+1
        db.put(name,state)
        return info()
    }
    throw Error()
  }
  shell=await listen(async(req,res)=>{
    res.setHeader('Content-Security-Policy',`default-src 'self'; frame-ancestors 'none'; frame-src ${page.url}; style-src 'self' 'unsafe-inline'; base-uri 'none'`)
    if(req.method==='GET'){
      if(req.url==='/sample.webp')return serve(photo,res)
      if(!['/','/shell.js','/wowo.js','/wowo-drag.js','/wowo.css','/wowo.svg','/locales/wowo.js','/locales/index.js','/actions.js','/locales/review.js'].includes(req.url))throw Error()
      return serve(resolveFile(base,'server/client/'+(req.url==='/'?'index.html':req.url.slice(1))),res)
    }
    if(req.method!=='POST')throw Error()
    if(req.url==='/machine'&&permit(req.headers,shell.url,machine)){
      const result=await queue.run(await body(req))
      if(result.browserConnected===false){
        if(Date.now()<grace)result.opened=true
        else result.url=invitation()
      }
      res.setHeader('Content-Type','application/json')
      res.end(JSON.stringify(result))
      return
    }
    if(req.url==='/join'){
      const token=req.headers['x-showflat']?.slice(5)
      if(!permit(req.headers,shell.url,'join-'+token)||!(tickets.get(token)>Date.now()))throw Error()
      tickets.delete(token)
      const session=secret()
      sessions.add(session)
      res.setHeader('Content-Type','application/json')
      res.end(JSON.stringify({key:session}));return
    }
    const session=req.headers['x-showflat']
    if(!sessions.has(session)||!permit(req.headers,shell.url,session))throw Error()
    const value=await body(req)
    res.setHeader('Content-Type','application/json')
    if(req.url.startsWith('/wowo/')){
      if(!active)throw Error()
      return res.end(JSON.stringify(await wowo(req.url,value,res)))
    }
    res.end(JSON.stringify(await action(req.url.slice(1),value)))
  })
  try{
    page=await listen((req,res)=>{
      if(!active)throw Error()
      const route=req.url.split('?')[0]
      if(route==='/__wai/editor'){
        res.setHeader('Content-Type','text/html; charset=utf-8')
        res.setHeader('Content-Security-Policy',`frame-ancestors ${shell.url}`)
        return res.end(`<body style="margin:0"><script type="module" src="/__wai/bridge.js" data-shell="${shell.url}"></script>`)
      }
      if(['/__wai/bridge.js','/__wai/canvas.js','/__wai/plan.js'].includes(route))return serve(resolveFile(base,'server/client/'+route.slice(7)),res)
      if(route.startsWith('/__wai/core/'))return serve(resolveFile(base,route.slice(7)),res)
      if(req.headers['sec-fetch-site']==='cross-site'&&req.headers['sec-fetch-dest']==='iframe')throw Error()
      if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==page.url)throw Error()
      active.handle(req,res,page.url,shell.url)
    })
  }catch(e){await shell.stop();throw e}
  page.on('upgrade',(req,socket,head)=>{
    if(!active?.upgrade||!/^\/(?!\/)/.test(req.url)||req.headers.host!==new URL(page.url).host||req.headers.origin!==page.url)return socket.destroy()
    active.upgrade(req,socket,head,page.url)
  })
  const url=shell.url+'/#'+key
  try{
    if(launch){
      grace=Date.now()+15000
      try{if(!await launch(invitation()))grace=0}
      catch{grace=0}
    }
    if(active)register()
  }catch(e){
    await Promise.all([page.stop(),shell.stop()])
    throw e
  }
  return {url,close:async()=>{
    queue.close()
    try{if(active&&db.get(name+'-active').key===machine)db.put(name+'-active',{})}catch{}
    return Promise.all([page.stop(),shell.stop()])
  }}
}
