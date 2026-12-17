import * as fs from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const shop=fileURLToPath(new URL('../../examples/gosling',import.meta.url))
export const photo=join(shop,'img/goose.webp')
// Every visit gets its own copy of the shop, so nothing anyone saves can spoil the next one.
export function sample(home,lang){
  const shelf=join(home,'samples')
  fs.mkdirSync(shelf,{recursive:true,mode:0o700})
  let n=1
  while(fs.existsSync(join(shelf,'gosling-'+n)))n++
  const copy=join(shelf,'gosling-'+n)
  fs.cpSync(shop,copy,{recursive:true,errorOnExist:true,force:false})
  if(lang==='zh')fs.renameSync(join(copy,'zh.html'),join(copy,'index.html'))
  else fs.rmSync(join(copy,'zh.html'))
  return copy
}
export const beside=dir=>dirname(dir)
