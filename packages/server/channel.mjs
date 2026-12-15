import {randomUUID} from 'node:crypto'
// Only the workspace process and the trusted shell can access this queue.
export function channel(write,allowWrite){
  const pending=new Map()
  function request(command){
    return new Promise((resolve,reject)=>{
      const id=randomUUID()
      const timer=setTimeout(()=>{pending.delete(id);reject(Error())},12000)
      pending.set(id,{id,command,finish(value){
        pending.delete(id);clearTimeout(timer)
        if(value)resolve(value);else reject(Error())
      }})
    })
  }
  return {
    take(){
      const job=[...pending.values()].find(j=>!j.sent)
      if(!job)return {}
      job.sent=true
      return {id:job.id,command:job.command}
    },
    reply({id,value}){pending.get(id)?.finish(value);return {}},
    async run({tool,args,allow}){
      if(tool==='ping')return {active:true}
      if(tool!=='writeback')return request({tool,args})
      if(!(allowWrite&&allow))return request({review:true})
      const doc=await request({export:true})
      const result=write(doc,false)
      return {written:!!result.id,files:result.files,manualCount:result.manual.length}
    },
    close(){for(const j of pending.values())j.finish(null)}
  }
}
