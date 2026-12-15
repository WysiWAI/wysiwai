import {words,label} from './locales/review.js'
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
let key=location.hash.slice(1)||sessionStorage.keyValue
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
let lastResult
const wordsNow=()=>text===zh?words.zh:words.en
function update({changed,undo,epoch,result}){
  if(epoch!=null&&info.epoch!==epoch){
    info.epoch=epoch
    if(result)receipt(result)
    refresh()
  }
  if(changed){status.textContent=text.changed;$('#reload').hidden=false}
  $('#undo').hidden=!undo
}
async function refresh(){
  info=await api('info')
  $('#write').hidden=true
  frame.src=info.page+'/__wai/editor'
}
function receipt(result){
  lastResult=result
  status.textContent=wordsNow().saved(result.written,result.manual.length)
  $('#details').textContent=wordsNow().details
  $('#details').hidden=!result.manual.length
  $('#undo').hidden=false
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
  if(action==='ready'){send('init',{path:info.path,cache:info.cache,epoch:info.epoch,viewport:info.viewport});$('#write').hidden=false}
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
  const caption=label(wordsNow(),row)
  return [name,caption===name?'':'· '+caption,value(row.from),'→',value(row.to)].filter(Boolean).join(' ')
}
function download(doc){
  const a=document.createElement('a')
  a.download='changes.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function present(doc,{files=[],written=[],manual,notes=[],created=[]},details=false){
  const w=wordsNow(),lines=[w.yes]
  for(const file of files){
    lines.push((created.includes(file)?w.new+' · ':'')+file)
    for(const row of written.filter(r=>r.file===file))lines.push(describe(doc,row))
  }
  if(details)lines.length=0
  else if(!files.length)lines.push('—')
  lines.push('',w.no)
  if(!manual.length)lines.push('—')
  for(const r of manual)lines.push(describe(doc,r),w[r.reason]||w.other)
  if(notes.length)lines.push('',w.notes(notes.length),...notes.map(n=>n.text))
  $('pre').textContent=lines.join('\n')
  $('#confirm').disabled=!files.length
  $('#confirm').hidden=details
  $('#export-rest').hidden=!manual.length
  $('#export-rest').textContent=w.export
  dialog.showModal()
}
async function review(doc){
  if(info.kind==='devserver')return download(doc)
  await saved
  present(doc,await api('preview',doc))
}
$('#details').onclick=()=>present({}, {manual:lastResult.manual},true)
$('#export-rest').onclick=()=>query('export').then(download).catch(failure)
$('#write').onclick=()=>query('export').then(review).catch(failure)
$('#cancel').onclick=()=>dialog.close()
$('#confirm').onclick=async e=>{
  if(!e.isTrusted)return
  dialog.close()
  try{const r=await api('confirm');receipt({...r,written:r.written.length});await refresh()}
  catch{failure();update(await api('status'))}
}
$('#undo').onclick=e=>{if(e.isTrusted)api('undo').then(()=>{status.textContent='';$('#undo').hidden=true;$('#details').hidden=true;return refresh()}).catch(failure)}
$('#reload').onclick=()=>api('reload').then(()=>location.reload()).catch(failure)
async function connect(){
  if(key?.startsWith('join-'))key=(await api('join')).key
  sessionStorage.keyValue=key
  show(await api('info'))
}
connect().catch(failure)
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
