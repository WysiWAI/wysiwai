import {randomUUID} from 'node:crypto'

// Go requires a routing id. It is independent of workspace and user credentials.
const routingId=randomUUID()
export function routingHeaders(endpoint){
  const url=new URL(endpoint)
  return url.origin==='https://opencode.ai'&&url.pathname.startsWith('/zen/go/')
    ?{'x-opencode-session':routingId}:{}
}
export async function complete({url,key,model},messages,signal,timeout){
  const timer=AbortSignal.timeout(timeout)
  const endpoint=url.endsWith('/chat/completions')?url:url+'/chat/completions'
  let response
  try{
    response=await fetch(endpoint,{
      method:'POST',redirect:'manual',signal:AbortSignal.any([signal,timer]),
      headers:{...routingHeaders(endpoint),'Content-Type':'application/json',Authorization:'Bearer '+key},
      body:JSON.stringify({model,messages,stream:false})
    })
    if(!response.ok){
      await response.body?.cancel()
      const code=response.status
      if(code>=300&&code<400)return {error:'redirect'}
      if(code===401||code===403)return {error:'auth'}
      if(code===429)return {error:'rate'}
      return {error:code>=500?'server':'request'}
    }
    let size=0
    const chunks=[]
    for await(const chunk of response.body){
      if((size+=chunk.length)>1024*1024)return {error:'invalid'}
      chunks.push(chunk)
    }
    const text=JSON.parse(Buffer.concat(chunks).toString()).choices?.[0]?.message?.content
    if(typeof text!=='string')return {error:'invalid'}
    const data=JSON.parse(text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i,'$1'))
    if(JSON.stringify(data).includes(key))return {error:'invalid'}
    return {data}
  }catch{
    if(signal.aborted)return {error:'cancelled'}
    if(timer.aborted)return {error:'timeout'}
    return {error:response?'invalid':'network'}
  }
}
