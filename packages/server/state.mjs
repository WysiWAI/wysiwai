import * as fs from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {hash,folder} from './sources/folder.mjs'
import {devserver} from './sources/devserver.mjs'
export function source(value){return /^\w+:\/\//.test(value)?devserver(value):folder(value)}
export const defaultData=()=>process.env.SHOWFLAT_DATA||join(homedir(),'.wysiwai','projects')
export function records(dir=defaultData()){
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  function get(name){
    const path=join(dir,name+'.json')
    if(!fs.existsSync(path))return {}
    const data=JSON.parse(fs.readFileSync(path,'utf8'))
    if(data.version!==1)throw Error('Unknown format')
    return data.value
  }
  function put(name,value){
    const temp=join(dir,randomUUID())
    try{
      fs.writeFileSync(temp,JSON.stringify({version:1,value}),{flag:'wx',mode:0o600,flush:true})
      fs.renameSync(temp,join(dir,name+'.json'))
    }finally{if(fs.existsSync(temp))try{fs.unlinkSync(temp)}catch{}}
  }
  return {get,put,project:s=>hash(s.identity)}
}
