import {pageAction} from './actions.js'
import {en,zh} from './locales/index.js'
const $=s=>document.querySelector(s),frame=$('#editor'),dialog=$('dialog'),status=$('output')
let text=navigator.language.startsWith('zh')?zh:en,info,serial=0
function appearance(store={}){
  const lang=store['wysiwai.language']
  text=(!lang||lang==='auto'?navigator.language:lang).startsWith('zh')?zh:en
  document.documentElement.lang=text===zh?'zh-CN':'en'
  document.body.dataset.mode=store['wysiwai.theme']||'auto'
}
const key=location.hash.slice(1)||sessionStorage.keyValue
sessionStorage.keyValue=key
history.replaceState(null,'','/')
const callbacks=new Map()
let saved=Promise.resolve()
async function api(op,value=null){
  const r=await fetch('/'+op,{method:'POST',headers:{'x-showflat':key},body:JSON.stringify(value)})
  if(!r.ok)throw Error()
  return r.json()
}
function failure(){status.textContent=text.error}
function labels(){
  for(const id of ['undo','confirm','cancel','reload'])$('#'+id).textContent=text[id]
  $('#write').textContent=info.kind==='folder'?text.write:text.dev
  $('h2').textContent=text.preview
}
function show(state){
  info=state
  appearance(state.cache?.store)
  labels()
  if(!info.page){
    $('main').hidden=false
    const input=$('#target')
    input.placeholder=input.ariaLabel=text.target
    $('form button').textContent=text.open
    $('h3').textContent=text.recent
    const open=value=>api('open',value.trim()).then(show).catch(failure)
    $('form').onsubmit=e=>{e.preventDefault();open(input.value)}
    document.ondragover=e=>e.preventDefault()
    document.ondrop=e=>{
      e.preventDefault()
      const value=e.dataTransfer.getData('text/plain')||e.dataTransfer.getData('text/uri-list')
      input.value=value.startsWith('file:')?decodeURIComponent(new URL(value).pathname):value
      if(!input.value)failure()
    }
    for(const path of info.recent){
      const button=document.createElement('button')
      button.textContent=path;button.onclick=()=>open(path);$('main').append(button)
    }
    return
  }
  $('main').hidden=true;frame.hidden=false
  status.textContent=''
  frame.src=info.page+'/__wai/editor'
  update(info)
  setInterval(()=>api('status').then(update).catch(failure),900)
}
function update({changed,undo}){
  if(changed){status.textContent=text.changed;$('#reload').hidden=false}
  $('#undo').hidden=!undo
}
function send(action,value,id){frame.contentWindow.postMessage({action,value,id},info.page)}
function query(action,value){
  return new Promise((resolve,reject)=>{
    const id=++serial
    const timer=setTimeout(()=>{callbacks.delete(id);reject(Error())},8000)
    callbacks.set(id,r=>{clearTimeout(timer);callbacks.delete(id);if(r)resolve(r);else reject(Error())})
    send(action,value,id)
  })
}
addEventListener('message',e=>{
  if(e.origin!==info?.page||e.source!==frame.contentWindow)return
  const {action,value,id}=e.data||{}
  if(!pageAction(action))return
  if(action==='ready'){send('init',{path:info.path,cache:info.cache});$('#write').hidden=false}
  if(action==='reply')callbacks.get(id)?.(value)
  if(action==='cache'){
    info.cache=value
    appearance(value.store)
    labels()
    saved=saved.then(()=>api('cache',value)).catch(failure)
  }
})
function describe(doc,row){
  if(typeof row==='string')return row
  const value=id=>row.property==='image'?doc.assets?.[id]?.name||id:id
  const name=row.name||row.selector
  const label=row.label||row.property
  return [name,label===name?'':'· '+label,value(row.from),'→',value(row.to)].filter(Boolean).join(' ')
}
async function review(doc){
  if(info.kind==='devserver'){
    const a=document.createElement('a')
    a.download='changes.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);return
  }
  const {files,manual}=await api('preview',doc)
  const check=manual.map(row=>describe(doc,row))
  const changes=[...doc.elements,...doc.variables].map(row=>describe(doc,row)).filter(line=>!check.includes(line))
  $('pre').textContent=[...files,'',...changes,...(check.length?['',text.check,...check]:[])].join('\n')
  $('#confirm').disabled=!files.length
  dialog.showModal()
}
$('#write').onclick=()=>query('export').then(review).catch(failure)
$('#cancel').onclick=()=>dialog.close()
$('#confirm').onclick=async e=>{
  if(!e.isTrusted)return
  dialog.close()
  try{await api('confirm');status.textContent=text.saved;$('#undo').hidden=false}
  catch{failure();update(await api('status'))}
}
$('#undo').onclick=e=>{if(e.isTrusted)api('undo').then(()=>{status.textContent='';$('#undo').hidden=true}).catch(failure)}
$('#reload').onclick=()=>api('reload').then(()=>location.reload()).catch(failure)
api('info').then(show).catch(failure)
async function poll(){
  if(!info?.page||$('#write').hidden||dialog.open)return
  const {id,command}=await api('take')
  if(!id)return
  let value=null
  try{
    if(command.review){await review(await query('export'));value={pendingConfirmation:true}}
    else value=command.export?await query('export'):await query('command',command)
  }finally{await saved;await api('reply',{id,value})}
}
async function loop(){
  try{await poll()}catch{failure()}
  setTimeout(loop,250)
}
loop()
