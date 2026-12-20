import {words} from '../locales/wowo.mjs'
import {dialog,claimsCompletion} from './dialog.mjs'
import {complete} from './provider.mjs'

export const properties=['text','color','background-color','font-size','width','height','border-radius']
const string=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n
function shape(v,keys){
  return v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
}
function valid(edit,selectors){
  if(!shape(edit,['selector','property','value','reason']))return false
  const {selector,property,value,reason}=edit
  if(!selectors.has(selector)||!properties.includes(property)||!string(reason,400)||!string(value,4096))return false
  if(property==='text')return !/^\s*(?:javascript|data|vbscript)\s*:/i.test(value)
  if(property.endsWith('color'))return /^#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})$/i.test(value)
  return /^\d{1,4}(?:\.\d+)?px$/.test(value)
}
export async function ask(queue,config,input,signal,timeout=60000){
  if(!string(input?.message,4096))return {error:'request'}
  try{
    const snapshot=await queue.run({tool:'selection',args:{wowo:true,limit:50}})
    const {scope,revision}=snapshot
    if(!scope||!Number.isSafeInteger(revision))return {error:'busy'}
    const whole=!snapshot.items.length
    const page=whole?await queue.run({tool:'layers',args:{wowo:true,limit:50}}):snapshot
    if(scope!==page.scope||revision!==page.revision)return {error:'changed'}
    const items=page.items.map(({selector,name,type,text,style})=>({selector,name,type,text,style}))
    const selectors=new Set(items.map(i=>i.selector).filter(x=>string(x,4096)))
    if(signal.aborted)return {error:'cancelled'}
    const {answerOnly,messages}=dialog(input.message,input.lang,items,whole,properties)
    const {data,error}=await complete(config,messages,signal,timeout)
    if(error)return {error}
    if(!shape(data,['answer','edits'])||!string(data.answer,4096)||!Array.isArray(data.edits))return {error:'invalid'}
    const text=words(input.lang)
    const answer=claimsCompletion(data.answer)?text.noSuggestion:data.answer
    if(answerOnly)return {answer,queued:0,skipped:0}
    let queued=0,firstReason
    for(const edit of data.edits){
      if(queued===12)break
      if(!valid(edit,selectors))continue
      if(signal.aborted)return {error:'cancelled'}
      try{
        const reason=claimsCompletion(edit.reason)?text.preview:edit.reason
        const result=await queue.run({tool:'propose',args:{...edit,reason,baseRevision:revision,wowoScope:scope}})
        if(result.changed)return {error:'changed'}
        if(result.busy)return {error:'busy'}
        if(result.queued){
          firstReason??=reason
          queued++
        }
      }catch{ /* The editor may reject a duplicate or an unsupported layer. */ }
    }
    // The first queued reason belongs to a real suggestion. A model's summary
    // may instead claim completion or describe edits the editor rejected.
    return {answer:firstReason??answer,queued,skipped:data.edits.length-queued}
  }catch{return {error:'busy'}}
}
