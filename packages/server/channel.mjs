import {randomUUID} from 'node:crypto'
// Only the workspace process and the trusted shell can access this queue.
export function channel(write,allowWrite,isFolder=()=>true){
  let seen=0,busy=false
  const pending=new Map()
  function request(command){
    return new Promise((resolve,reject)=>{
      const id=randomUUID()
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout'))},12000)
      pending.set(id,{id,command,finish(value){
        pending.delete(id);clearTimeout(timer)
        if(value)resolve(value);else reject(Error('failed'))
      }})
    })
  }
  return {
    touch(isBusy=false){
      seen=Date.now()
      busy=!!isBusy
    },
    take(){
      seen=Date.now()
      busy=false
      const job=[...pending.values()].find(j=>!j.sent)
      if(!job)return {}
      job.sent=true
      return {id:job.id,command:job.command}
    },
    reply({id,value}){pending.get(id)?.finish(value);return {}},
    async run({tool,args,allow}){
      const fresh=()=>Date.now()-seen<15000
      // A slow machine may still be loading the page; give its first check-in a moment.
      for(const until=Date.now()+2500;tool!=='ping'&&!fresh()&&Date.now()<until;)await new Promise(r=>setTimeout(r,100))
      const browserConnected=fresh()
      if(tool==='ping'||!browserConnected)return {browserConnected}
      if(busy)return {browserConnected:true,busy:true}
      if(tool!=='writeback')return request({tool,args})
      if(!isFolder())throw Error('static-only')
      if(!(allowWrite&&allow))return request({review:true})
      const doc=await request({export:true})
      const result=write(doc,false)
      const viewports=[...new Set([...result.written,...result.manual].map(r=>r.viewport))]
      return {written:!!result.id&&!result.checking,verificationPending:!!result.checking,
        viewports,files:result.files,manualCount:result.manual.length}
    },
    close(){for(const j of pending.values())j.finish(null)}
  }
}
