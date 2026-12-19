import * as fs from 'node:fs'
import {resolve,dirname,basename,extname} from 'node:path'
import {createHash} from 'node:crypto'
import {resolveFile} from '../policy.mjs'
import {applyStatic} from '../static.mjs'
import {undo} from '../journal.mjs'
const mime={html:'text/html',htm:'text/html',js:'text/javascript',mjs:'text/javascript',json:'application/json',svg:'image/svg+xml',css:'text/css',woff:'font/woff',woff2:'font/woff2',ico:'image/x-icon',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',png:'image/png',avif:'image/avif',mp4:'video/mp4',webm:'video/webm'}
export function serve(path,res){
  const type=mime[extname(path).slice(1).toLowerCase()]||'application/octet-stream'
  res.setHeader('Content-Type',type+(type.startsWith('text/')?'; charset=utf-8':''))
  fs.createReadStream(path).on('error',()=>res.destroy()).pipe(res)
}
export const hash=data=>createHash('sha256').update(data).digest('hex')
export function folder(target){
  const path=resolve(target),stat=fs.lstatSync(path)
  if(stat.isSymbolicLink())throw Error('Link')
  const dir=stat.isDirectory()
  const root=fs.realpathSync(dir?path:dirname(path)),file=dir?'index.html':basename(path)
  if(!/\.html?$/i.test(file))throw Error('HTML required')
  const identity=resolveFile(root,file)
  const fingerprint=name=>hash(fs.readFileSync(resolveFile(root,name)))
  const originals=new Map([[file,fingerprint(file)]])
  function refresh(extra=[]){
    for(const name of extra)if(/\.css$/i.test(name)&&!originals.has(name))originals.set(name,'')
    for(const name of originals.keys()){
      if(!fs.existsSync(resolve(root,name)))originals.delete(name)
      else originals.set(name,fingerprint(name))
    }
  }
  return {kind:'folder',identity,path:'/'+encodeURIComponent(file),
    handle(req,res,_local,shell){
      const url=req.url.split('?')[0].slice(1)
      if(/%2f/i.test(url))throw Error('Invalid path')
      const name=decodeURIComponent(url)+(url===''||url.endsWith('/')?'index.html':'')
      const resource=resolveFile(root,name)
      if(/\.css$/i.test(name)&&!originals.has(name))originals.set(name,fingerprint(name))
      if(shell&&/\.html?$/i.test(name))res.setHeader('Content-Security-Policy',`frame-ancestors 'self' ${shell}`)
      serve(resource,res)
    },
    changed(){
      try{
        for(const [name,digest] of originals)if(fingerprint(name)!==digest)return true
        return false
      }catch{return true}
    },
    write(doc,dry){
      const result=applyStatic(root,file,doc,{digest:originals.get(file),dry,originals})
      if(!dry)refresh(result.files)
      return result
    },
    undo(id){undo(root,id);refresh()}
  }
}
