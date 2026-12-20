import {enableDrag} from './wowo-drag.js'
import {zh,en} from './locales/wowo.js'

export function mountWowo(api){
  const el=id=>document.getElementById('wow-'+id)
  const root=document.querySelector('#wow'),button=document.querySelector('#wowo')
  const panel=el('panel'),field=el('message'),reply=el('reply'),setup=el('setup')
  let text,configured=false,names=[],pending,version=0
  function labels(){
    text=document.documentElement.lang.startsWith('zh')?zh:en
    button.title=button.ariaLabel=text.title
    el('close').ariaLabel=text.close
    for(const id of ['title','save','clear','disclosure','cancel'])el(id).textContent=text[id]
    for(const id of ['url','model'])el(id+'-label').textContent=text[id]
    el('settings').textContent=setup.hidden?text.settings:text.back
    el('send').textContent=pending?text.thinking:text.send
    el('target').textContent=text.target+(names.length?names.join(' · '):text.whole)
    field.ariaLabel=field.placeholder=text.placeholder
  }
  function mode(edit){
    setup.hidden=!edit
    el('compose').hidden=edit
    el('settings').hidden=!configured
    el('clear').hidden=!configured
    el('key').value=''
    reply.textContent=''
    labels()
    if(!panel.hidden)(edit?el('url'):field).focus()
  }
  function busy(on){
    el('cancel').hidden=!on
    el('settings').disabled=el('send').disabled=field.readOnly=on
    root.classList.toggle('thinking',on)
    labels()
  }
  function cancel(){
    pending?.abort()
    pending=null
    busy(false)
    reply.textContent=text.cancelled
  }
  function close(){
    version++
    if(pending)cancel()
    el('key').value=''
    panel.hidden=true
    button.setAttribute('aria-expanded','false')
    button.focus()
  }
  async function settings(op,value){
    const token=++version
    el('save').disabled=el('clear').disabled=true
    try{
      const result=await api('wowo/'+op,value)
      if(token!==version)return
      if(result.error){
        reply.textContent=result.error==='settings'?text.settingsError:text[result.error]
        return
      }
      configured=result.configured
      if(op!=='status')el('url').value=el('model').value=''
      mode(!configured)
    }catch{if(version===token)reply.textContent=text.local}
    finally{el('save').disabled=el('clear').disabled=false}
  }
  async function send(){
    if(pending||panel.hidden||!setup.hidden)return
    const message=field.value.trim()
    if(!message){reply.textContent=text.empty;return}
    const controller=new AbortController()
    pending=controller
    busy(true)
    reply.textContent=''
    try{
      const result=await api('wowo/ask',{message,lang:text===zh?'zh':'en'},controller.signal)
      if(controller.signal.aborted)return
      if(result.error){
        reply.textContent=result.error==='settings'?text.settingsError:text[result.error]
        return
      }
      field.value=''
      const counts=[]
      if(result.queued)counts.push(text.queued+result.queued)
      if(result.skipped)counts.push(text.skipped+result.skipped)
      reply.textContent=[result.answer,counts.join(' · ')].filter(Boolean).join('\n')
    }catch{if(!controller.signal.aborted)reply.textContent=text.local}
    finally{
      if(pending===controller){
        pending=null
        busy(false)
        if(root.contains(document.activeElement))field.focus()
      }
    }
  }
  enableDrag(root,button,panel,el('title'))
  button.onclick=()=>{
    if(!panel.hidden)return close()
    button.setAttribute('aria-expanded','true')
    panel.hidden=false
    el('compose').hidden=setup.hidden=true
    el('settings').hidden=true
    reply.textContent=''
    settings('status')
  }
  el('save').onclick=()=>{
    const value={url:el('url').value.trim(),key:el('key').value.trim(),model:el('model').value.trim()}
    el('key').value=''
    settings('save',value)
  }
  el('clear').onclick=()=>settings('clear')
  el('settings').onclick=()=>mode(setup.hidden)
  el('close').onclick=close
  el('send').onclick=send
  el('cancel').onclick=()=>{cancel();field.focus()}
  root.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229)return
    if(e.key==='Escape')close()
    if(e.target===field&&e.key==='Enter'&&!e.shiftKey){
      e.preventDefault()
      send()
    }
  }
  labels()
  return {
    reset(){
      if(!panel.hidden)close()
      root.hidden=false
      names=[]
      labels()
    },
    target(value){
      names=Array.isArray(value)?value.filter(n=>typeof n==='string'&&n):[]
      labels()
    }
  }
}
