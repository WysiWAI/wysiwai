import {mountWowo} from './wowo.js'
import {words,label,readable} from './locales/review.js'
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
let saved=Promise.resolve(),unsent=[]
async function api(op,value=null,signal){
  const body=JSON.stringify(value)
  // Let a draft finish sending when the page reloads; browsers cap keepalive bodies near 64 KB.
  const r=await fetch('/'+op,{signal,method:'POST',headers:{'x-showflat':key},body,keepalive:op==='cache'&&body.length<60000})
  if(!r.ok)throw Error()
  return r.json()
}
const wowo=mountWowo(api)
let editorReady=false,timer
function notice(message,collapse=false){
  clearTimeout(timer)
  status.textContent=message
  $('header').hidden=!message
  $('#receipt').hidden=true
  if(collapse)timer=setTimeout(()=>{
    if($('header').contains(document.activeElement))return
    $('header').hidden=true
    $('#receipt').hidden=false
  },5000)
}
$('#receipt').onclick=()=>{notice(status.textContent);$('#undo').focus()}
function failure(){notice(text.error)}
function labels(){
  for(const id of ['undo','confirm','cancel','reload'])$('#'+id).textContent=text[id]
  $('#receipt').title=$('#receipt').ariaLabel=text.preview
  $('h2').textContent=text.preview
}
async function show(state){
  info=state
  appearance(state.cache?.store)
  labels()
  if(!info.page){
    $('main').hidden=false
    const input=$('#target')
    input.placeholder=input.ariaLabel=text.target
    $('form button').textContent=text.open
    $('#sample img').src='/sample.webp'
    $('#sample span').textContent=text.sample
    $('#sample').onclick=()=>api('sample',text===zh?'zh':'en').then(show).catch(failure)
    $('h3').textContent=text.recent
    $('h3').hidden=!info.recent.length
    const open=value=>api('open',value.trim()).then(show).catch(failure)
    $('form').onsubmit=e=>{e.preventDefault();open(input.value)}
    document.ondragover=e=>e.preventDefault()
    document.ondrop=e=>{
      e.preventDefault()
      const value=e.dataTransfer.getData('text/plain')||e.dataTransfer.getData('text/uri-list')
      let decoded=value.startsWith('file:')?decodeURIComponent(new URL(value).pathname):value
      if(/^\/[A-Za-z]:\//.test(decoded))decoded=decoded.slice(1)
      input.value=decoded
      if(!input.value)failure()
    }
    for(const path of info.recent){
      const button=document.createElement('button')
      button.textContent=path;button.onclick=()=>open(path);$('main').append(button)
    }
    return
  }
  $('main').hidden=true;frame.hidden=false
  notice('')
  wowo.reset()
  frame.src=info.page+'/__wai/editor'
  if(info.undo)info.result=(await api('status',{busy:dialog.open})).result
  update(info)
  setInterval(()=>api('status',{busy:dialog.open}).then(update).catch(failure),900)
}
let lastResult,reviewId
const wordsNow=()=>text===zh?words.zh:words.en
function update({changed,undo,epoch,result}){
  if(epoch!=null&&info.epoch!==epoch){
    info.epoch=epoch
    if(result)receipt(result)
    refresh()
  }
  if(undo&&!lastResult&&!result?.checking){
    if(result)receipt(result)
    else lastResult={manual:[]}
    clearTimeout(timer)
    $('header').hidden=true
    $('#receipt').hidden=false
  }
  if(changed){notice(text.changed);$('#reload').hidden=false}
  $('#undo').hidden=!undo||!!result?.checking
}
async function refresh(){
  info=await api('info')
  editorReady=false
  wowo.reset()
  frame.src=info.page+'/__wai/editor'
}
function receipt(result){
  if(result.checking){notice(text.waiting);$('#undo').hidden=true;return}
  lastResult=result
  notice(result.missed?wordsNow().failed(result.missed):wordsNow().saved(result.written,result.manual.length),!result.missed)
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
  if(action==='ready'){
    send('init',{path:info.path,kind:info.kind,cache:info.cache,epoch:info.epoch,viewport:info.viewport})
    editorReady=true
    if(info.checks?.length){
      const epoch=info.epoch
      query('verify',info.checks).catch(()=>({failed:info.checks.map((_,i)=>i)}))
        .then(async result=>{
          await saved
          const report=await api('verified',{...result,epoch})
          receipt(report)
          if(report.missed)await refresh()
        }).catch(failure)
    }
  }
  if(action==='review'&&editorReady&&!dialog.open)query('export').then(review).catch(failure)
  if(action==='reply')callbacks.get(id)?.(value)
  if(action==='cache'){
    info.cache=value
    appearance(value.store)
    labels()
    wowo.target(value.focusNames)
    // A draft leaves the queue only once the server has it, so the way out can keep one still in flight.
    unsent.push(value)
    // The editor keeps its own copy until this receipt; the shell now owns delivery.
    send('cached',{},id)
    saved=saved.then(()=>unsent.includes(value)&&api('cache',value)).then(result=>{
      if(result)unsent.splice(unsent.indexOf(value),1)
      if(result?.conflict)notice(text.conflict)
    }).catch(failure)
  }
})
// A reload can land while drafts still wait behind a slow save. Keep them as one in this tab,
// try to send them on the way out, and send them again when the page comes back.
addEventListener('pagehide',()=>{
  if(!unsent.length)return
  const changed=[...new Set(unsent.flatMap(v=>v.changed))],bases={}
  for(const v of unsent)for(const [k,b] of Object.entries(v.bases))if(!Object.hasOwn(bases,k))bases[k]=b
  const left={...unsent.at(-1),changed,bases}
  unsent.length=0
  try{sessionStorage.unsentDraft=JSON.stringify(left)}catch{}
  api('cache',left).catch(()=>{})
})
async function resend(){
  const left=sessionStorage.unsentDraft
  if(!left)return
  try{
    await api('cache',JSON.parse(left))
    delete sessionStorage.unsentDraft
  }catch{}
}
addEventListener('pageshow',e=>{if(e.persisted)resend()})
function download(doc){
  const a=document.createElement('a')
  a.download='changes.json';a.href=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),5000)
}
function present(doc,{files=[],written=[],manual,notes=[],created=[],diffs=[]},details=false){
  const w=wordsNow(),list=$('#review'),diffBox=$('#source-diff'),toggleDiff=$('#toggle-diff')
  list.replaceChildren()
  diffBox.replaceChildren()
  diffBox.hidden=true
  toggleDiff.setAttribute('aria-expanded','false')
  toggleDiff.textContent=text.diffShow
  function add(tag,value,parent=list){
    const el=document.createElement(tag)
    el.textContent=value
    parent.append(el)
    return el
  }
  function row(r){
    const line=add('div','')
    line.className='pair'
    const caption=label(w,r),name=r.name||r.selector
    add('span',caption===name?name:name+' · '+caption,line)
    for(const v of [r.from,r.to]){
      const value=r.property==='image'?doc.assets?.[v]?.name||v:v
      const cell=add('span',readable(value)??'—',line)
      if(CSS.supports('color',String(value))){
        const chip=document.createElement('i')
        chip.style.backgroundColor=value
        cell.prepend(chip)
      }
      if(line.children.length===2)add('span','→',line)
    }
  }
  for(const width of new Set(['wide','768','390',...[...manual,...written].map(r=>r.viewport)])){
    const accepted=written.filter(r=>r.viewport===width),pending=manual.filter(r=>r.viewport===width)
    if(!accepted.length&&!pending.length)continue
    add('h3',w.views[width]||width)
    if(!details&&accepted.length){
      add('b',w.yes)
      for(const file of new Set(accepted.map(r=>r.file))){
        add('strong',(created.includes(file)?w.new+' · ':'')+file)
        for(const r of accepted.filter(r=>r.file===file))row(r)
      }
    }
    if(pending.length){
      add('b',w.no)
      for(const r of pending){row(r);add('div',w.reasons[r.reason]||w.other)}
    }
  }
  const extra=files.filter(file=>!written.some(r=>r.file===file))
  for(const file of extra)add('strong',(created.includes(file)?w.new+' · ':'')+file)
  if(notes.length){
    add('h3',w.notes(notes.length))
    for(const n of notes)add('div',n.text)
  }
  if(!details&&diffs.length){
    for(const item of diffs){
      const wrap=document.createElement('div')
      wrap.className='diff-file'
      const title=document.createElement('strong')
      title.textContent=(item.created?w.new+' · ':'')+item.file
      wrap.append(title)
      const pre=document.createElement('pre')
      if(item.binary){
        const line=document.createElement('span')
        line.className='diff-line diff-ctx'
        line.textContent=`${text.diffBinary} · ${item.bytes} B`
        pre.append(line)
      }else{
        for(const {t,v} of item.lines){
          const line=document.createElement('span')
          line.className='diff-line '+(t==='+'?'diff-add':t==='-'?'diff-del':'diff-ctx')
          line.textContent=(t==='…'?'':t+' ')+v
          pre.append(line)
        }
        if(item.truncated){
          const more=document.createElement('span')
          more.className='diff-line diff-ctx'
          more.textContent=text.diffMore
          pre.append(more)
        }
      }
      wrap.append(pre)
      diffBox.append(wrap)
    }
  }
  toggleDiff.hidden=details||!diffs.length
  $('#confirm').disabled=!files.length
  $('#confirm').hidden=details
  $('#export-rest').hidden=!manual.length
  $('#export-rest').textContent=w.export
  dialog.showModal()
}
async function review(doc){
  if(info.kind==='devserver')return download(doc)
  await saved
  const preview=await api('preview',doc)
  reviewId=preview.reviewId
  present(doc,preview)
  return [...new Set([...preview.written,...preview.manual].map(r=>r.viewport))]
}
$('#details').onclick=()=>present({}, {manual:lastResult.manual},true)
$('#toggle-diff').onclick=()=>{
  const box=$('#source-diff'),btn=$('#toggle-diff')
  box.hidden=!box.hidden
  btn.setAttribute('aria-expanded',String(!box.hidden))
  btn.textContent=box.hidden?text.diffShow:text.diffHide
}
$('#export-rest').onclick=()=>query('export').then(download).catch(failure)
$('#cancel').onclick=()=>dialog.close()
$('#confirm').onclick=async e=>{
  if(!e.isTrusted)return
  dialog.close()
  try{
    const r=await api('confirm',reviewId)
    if(r.stale)return notice(text.stale)
    receipt({...r,written:r.written.length})
    await refresh()
  }
  catch{failure();update(await api('status'))}
}
$('#undo').onclick=e=>{if(e.isTrusted)query('sync').then(()=>saved).then(()=>api('undo')).then(()=>{lastResult=null;notice('');$('#undo').hidden=true;$('#details').hidden=true;return refresh()}).catch(failure)}
$('#reload').onclick=()=>api('reload').then(()=>location.reload()).catch(failure)
async function connect(){
  if(key?.startsWith('join-'))key=(await api('join')).key
  sessionStorage.keyValue=key
  await resend()
  await show(await api('info'))
}
connect().catch(failure)
async function poll(){
  if(!info?.page||!editorReady||dialog.open)return
  const {id,command}=await api('take')
  if(!id)return
  let value=null
  try{
    if(command.review){
      if(info.kind!=='folder')throw Error('static-only')
      const viewports=await review(await query('export'))
      value={pendingConfirmation:true,viewports}
    }
    else value=command.export?await query('export'):await query('command',command)
  }finally{await saved;await api('reply',{id,value})}
}
async function loop(){
  try{await poll()}catch{failure()}
  setTimeout(loop,250)
}
loop()
