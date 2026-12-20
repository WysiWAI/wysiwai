import {settings} from './settings.mjs'
import {ask} from './ask.mjs'

export function wowoRoutes(queue,dir){
  const store=settings(dir)
  let active
  return async function route(path,value,res){
    try{
      if(path==='/wowo/status')return store.status()
      if(path==='/wowo/save'||path==='/wowo/clear'){
        if(active)return {error:'busy'}
        if(process.env.WOWO_API_KEY)return {error:'environment'}
        if(path==='/wowo/save')store.save(value)
        else store.clear()
        return store.status()
      }
      if(path!=='/wowo/ask')return {error:'request'}
      if(active)return {error:'busy'}
      const config=store.read()
      const controller=new AbortController()
      active=controller
      const abort=()=>controller.abort()
      res.once('close',abort)
      try{return await ask(queue,config,value,controller.signal)}
      finally{res.off('close',abort);active=null}
    }catch{return {error:'settings'}}
  }
}
