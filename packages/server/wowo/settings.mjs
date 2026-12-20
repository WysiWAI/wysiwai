import {readFileSync,writeFileSync,mkdirSync,renameSync,rmSync,lstatSync} from 'node:fs'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'

function validate({url,key,model}){
  if(typeof url!=='string'||url.length>2048||!/^https?:\/\//i.test(url))throw Error()
  const address=new URL(url)
  const local=['localhost','127.0.0.1'].includes(address.hostname)
  if(address.protocol!=='https:'&&!local)throw Error()
  if(address.username||address.password||address.search||address.hash)throw Error()
  if(typeof model!=='string'||!model.trim()||model.length>256)throw Error()
  if(typeof key!=='string'||!/^\S{1,8192}$/.test(key))throw Error()
  return {url:address.href.replace(/\/+$/,''),model:model.trim(),key}
}
export function settings(dir,env=process.env){
  const file=join(dir,'.wowo.json')
  function read(){
    if(env.WOWO_API_KEY)return validate({url:env.WOWO_BASE_URL,key:env.WOWO_API_KEY,model:env.WOWO_MODEL})
    if(!lstatSync(file).isFile())throw Error()
    return validate(JSON.parse(readFileSync(file,'utf8')))
  }
  function status(){
    try{read();return {configured:true}}catch{return {configured:false}}
  }
  function save(input){
    const data=validate(input)
    mkdirSync(dir,{recursive:true,mode:0o700})
    const temp=join(dir,'.wowo-'+randomUUID())
    try{
      writeFileSync(temp,JSON.stringify(data),{mode:0o600,flag:'wx'})
      renameSync(temp,file)
    }finally{rmSync(temp,{force:true})}
  }
  return {read,status,save,clear:()=>rmSync(file,{force:true})}
}
