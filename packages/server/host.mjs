import {channel} from './channel.mjs'
import http from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {records,source} from './state.mjs'
import {permit,worker,resolveFile} from './policy.mjs'
import {serve} from './sources/folder.mjs'
const base=fileURLToPath(new URL('../',import.meta.url))
export const secret=()=>randomBytes(32).toString('hex')
async function listen(fn){
  const sockets=new Set()
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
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
export async function host(target,{data,allowWrite=false}={}){
  const db=records(data),key=secret(),machine=secret()
  const queue=channel(write,allowWrite)
  const register=()=>db.put(name+'-active',{url:shell.url,key:machine})
  let active,state,name,page,shell,pending
  function open(target){
    const next=source(target),id=db.project(next)
    const stored=db.get(id)
    const previous=db.get('recent').items||[]
    db.put('recent',{items:[next.identity,...previous.filter(n=>n!==next.identity)].slice(0,8)})
    active=next;state=stored;name=id
    if(shell)register()
  }
  if(target)open(target)
  function info(){
    if(!active)return {recent:db.get('recent').items||[]}
    return {page:page.url,path:active.path,kind:active.kind,cache:state.cache,undo:!!state.undo,changed:active.changed?.()}
  }
  function write(doc,dry){
    if(active.kind!=='folder'||active.changed())throw Error()
    const {manual,files,id}=active.write(doc,dry)
    if(id){state.undo=id;db.put(name,state)}
    return {files,manual,id}
  }
  function action(op,value){
    switch(op){
      case 'info':return info()
      case 'open':if(!active){open(value);return info()}break
      case 'cache':state.cache=value;db.put(name,state);return {}
      case 'take':return queue.take()
      case 'reply':return queue.reply(value)
      case 'status':return {changed:active.changed?.(),undo:!!state.undo}
      case 'reload':open(active.identity);return info()
      case 'preview':pending=value;return write(value,true)
      case 'confirm':{
        const doc=pending;pending=null
        return write(doc,false)
      }
      case 'undo':active.undo(state.undo);delete state.undo;db.put(name,state);return info()
    }
    throw Error()
  }
  shell=await listen(async(req,res)=>{
    res.setHeader('Content-Security-Policy',`default-src 'self'; frame-ancestors 'none'; frame-src ${page.url}; style-src 'self' 'unsafe-inline'; base-uri 'none'`)
    if(req.method==='GET'){
      if(!['/','/shell.js','/locales/index.js','/actions.js'].includes(req.url))throw Error()
      return serve(resolveFile(base,'server/client/'+(req.url==='/'?'index.html':req.url.slice(1))),res)
    }
    if(req.method!=='POST')throw Error()
    if(req.url==='/machine'&&permit(req.headers,shell.url,machine)){
      res.end(JSON.stringify(await queue.run(await body(req))))
      return
    }
    if(!permit(req.headers,shell.url,key))throw Error()
    const value=await body(req)
    res.setHeader('Content-Type','application/json')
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
      if(['/__wai/bridge.js','/__wai/canvas.js'].includes(route))return serve(resolveFile(base,'server/client/'+route.slice(7)),res)
      if(route.startsWith('/__wai/core/'))return serve(resolveFile(base,route.slice(7)),res)
      if(!['GET','HEAD'].includes(req.method)&&req.headers.origin!==page.url)throw Error()
      active.handle(req,res,page.url,shell.url)
    })
  }catch(e){await shell.stop();throw e}
  page.on('upgrade',(req,socket,head)=>{
    if(!active?.upgrade||req.headers.host!==new URL(page.url).host||req.headers.origin!==page.url)return socket.destroy()
    active.upgrade(req,socket,head,page.url)
  })
  if(active)register()
  return {url:shell.url+'/#'+key,close:()=>{
    queue.close()
    if(active&&db.get(name+'-active').key===machine)db.put(name+'-active',{})
    return Promise.all([page.stop(),shell.stop()])
  }}
}
