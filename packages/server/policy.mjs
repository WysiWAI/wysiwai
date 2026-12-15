import * as fs from 'node:fs'
import {join} from 'node:path'
export const permit=(h,origin,key)=>h.host===new URL(origin).host&&h.origin===origin&&!!key&&h['x-showflat']===key
export const worker=h=>!!h['service-worker']||h['sec-fetch-dest']==='serviceworker'
export {pageAction} from './client/actions.js'
export function resolveFile(root,file){
  let path=root
  for(const part of file.split('/')){
    if(!part||part.startsWith('.')||/[\\:%\x00-\x1f]/.test(part)||!fs.readdirSync(path).includes(part))throw Error('Invalid path')
    path=join(path,part)
    if(fs.lstatSync(path).isSymbolicLink())throw Error('Link')
  }
  if(!fs.statSync(path).isFile())throw Error('File required')
  return path
}
export function developmentURL(value){
  const u=new URL(value)
  if(u.protocol!=='http:'||!['localhost','127.0.0.1'].includes(u.hostname)||u.username||u.password)throw Error('Local HTTP only')
  return u
}
