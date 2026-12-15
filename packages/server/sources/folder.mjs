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
  const path=resolve(target),dir=fs.lstatSync(path).isDirectory()
  const root=fs.realpathSync(dir?path:dirname(path)),file=dir?'index.html':basename(path)
  if(!/\.html?$/i.test(file)||fs.lstatSync(path).isSymbolicLink())throw Error('HTML required')
  const identity=resolveFile(root,file)
  const fingerprint=()=>hash(fs.readFileSync(resolveFile(root,file)))
  let digest=fingerprint()
  return {kind:'folder',identity,path:'/'+encodeURIComponent(file),
    handle(req,res){
      const url=req.url.split('?')[0].slice(1)
      if(/%2f/i.test(url))throw Error('Invalid path')
      serve(resolveFile(root,decodeURIComponent(url)+(url===''||url.endsWith('/')?'index.html':'')),res)
    },
    changed(){try{return fingerprint()!==digest}catch{return true}},
    write(doc,dry){
      const result=applyStatic(root,file,doc,{digest,dry})
      if(!dry)digest=fingerprint()
      return result
    },
    undo(id){undo(root,id);digest=fingerprint()}
  }
}
