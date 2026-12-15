import {trText,language} from './locales/index.js'
import {encodeRow,decodeRow} from './draft.js'
import {btn,make,div,options} from './ui.js'
import {nameDialog,confirmAction} from './dialog.js'
import {release} from './assets/assets.js'
import {compare} from './compare.js'

const stamp=(tz,time=Date.now())=>{
  try{return new Date(time).toLocaleString(language(),{hour12:false,...(tz?{timeZone:tz}:{})})}
  catch{return new Date(time).toLocaleString(language(),{hour12:false})}
}
export function versions(ctx){
  const {ui,draft,storage}=ctx
  const now=()=>stamp(ctx.config.timeZone)
  const key=draft.key+':versions'
  let items=[],previous,blocked=false
  try{
    previous=storage.getItem(key)
    const list=JSON.parse(previous??'[]')
    if(!Array.isArray(list)||list.some(v=>!v?.name||!v.id||!Array.isArray(v.rows)||
      v.rows.some(r=>!r.selector||!r.property||typeof r.to!=='string'||r.group&&!JSON.parse(r.to))))throw Error()
    items=list.map(v=>({...v,rows:v.rows.map(decodeRow)}))
  }catch{
    blocked=true
    ui.tell(trText('versionsCannotReadVersionsOriginal'))
  }
  function write(next){
    try{
      if(blocked||previous!==storage.getItem(key)){
        ui.tell(trText('versionsVersionsChangedReloadTo'))
        return false
      }
      const data=JSON.stringify(next.map(v=>({...v,rows:v.rows.map(encodeRow)})))
      storage.setItem(key,data)
      previous=data
      items=next
      return true
    }catch{
      ui.tell(trText('versionsUnableToSaveVersion'))
      return false
    }
  }
  function add(name){
    const id=crypto.randomUUID?.()||Date.now()+'-'+Math.random()
    return write([{name,id,time:Date.now(),rows:draft.rows.map(r=>({...r}))},...items])
  }
  const choices=()=>[{name:trText('versionsOriginal'),id:'original',rows:[]},{name:trText('versionsCurrent'),id:'current',rows:draft.rows},...items]
  function select(label,id){
    return options(label,choices().map(v=>({value:v.id,name:v.name})),id,()=>{})
  }
  function render(list){
    const left=select(trText('versionsLeftVersion'),'original')
    const right=select(trText('versionsRightVersion'),'current')
    const save=btn(trText('versionsSaveAsVersion'),()=>nameDialog(ui,trText('versionsDraft')+now(),name=>{
      if(!add(name))return false
      render(list)
    }))
    save.className='save-version'
    const start=btn(trText('versionsCompare'),()=>compare(ctx,[left,right].map(s=>choices().find(v=>v.id===s.value))))
    const body=div('versions',save,div('pair',make('strong',{},trText('versionsCompareVersions')),
      make('label',{},trText('arrangeLeft'),left),make('label',{},trText('propertiesRight'),right),start))
    list.replaceChildren(body)
    if(!items.length)body.append(div('empty',blocked?trText('versionsUnableToLoadVersions'):trText('versionsNoSavedVersions')))
    for(const v of items){
      const rename=()=>nameDialog(ui,v.name,name=>{
        if(!write(items.map(x=>x===v?{...x,name}:x)))return false
        render(list)
      })
      const remove=()=>confirmAction(ui,trText('versionsDeleteVersion'),trText('versionsDelete')+v.name+trText('versionsThisCannotBeUndone'),trText('versionsDeleteVersionAlt'),()=>{
        if(write(items.filter(x=>x!==v))){
          render(list)
          release(ctx,v.rows).catch(()=>ui.tell(trText('cleanupError')))
        }
      })
      const restore=()=>confirmAction(ui,trText('versionsRestoreVersion'),trText('versionsBackUpTheCurrent')+v.name+trText('closing'),trText('versionsRestoreVersionAlt'),()=>{
        if(draft.blocked||draft.conflict)return ui.tell(trText('versionsCheckDamagedDraftFirst'))
        if(!add(trText('versionsBeforeRestore')+now()))return
        draft.replace(v.rows.map(r=>({...r})))
        ctx.refresh([])
      })
      body.append(div('revision',make('strong',{},v.name),make('small',{},(typeof v.time==='number'?stamp(ctx.config.timeZone,v.time):v.time)+' · '+v.rows.length+(language()==='en'&&v.rows.length===1?trText('item'):trText('arrangeItems'))),
        div('actions',btn(trText('versionsRestore'),restore),btn(trText('versionsRename'),rename),btn(trText('versionsDeleteAlt'),remove))))
    }
  }
  return {render,choices,select,add}
}
