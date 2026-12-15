import {btn,make,div,options} from './ui.js'
import {nameDialog,confirmAction} from './dialog.js'
import {compare} from './compare.js'

const stamp=tz=>{
  try{return new Date().toLocaleString('zh-CN',{hour12:false,...(tz?{timeZone:tz}:{})})}
  catch{return new Date().toLocaleString('zh-CN',{hour12:false})}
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
    items=list
  }catch{
    blocked=true
    ui.tell('版本存储读取失败，保留原内容')
  }
  function write(next){
    try{
      if(blocked||previous!==storage.getItem(key)){
        ui.tell('版本存储有变化，请刷新后核对')
        return false
      }
      const data=JSON.stringify(next)
      storage.setItem(key,data)
      previous=data
      items=next
      return true
    }catch{
      ui.tell('版本保存失败，请检查浏览器存储空间')
      return false
    }
  }
  function add(name){
    const id=crypto.randomUUID?.()||Date.now()+'-'+Math.random()
    return write([{name,id,time:now(),rows:draft.rows.map(r=>({...r}))},...items])
  }
  const choices=()=>[{name:'原稿',id:'original',rows:[]},{name:'当前稿',id:'current',rows:draft.rows},...items]
  function select(label,id){
    return options(label,choices().map(v=>({value:v.id,name:v.name})),id,()=>{})
  }
  function render(list){
    const left=select('左侧版本','original')
    const right=select('右侧版本','current')
    const save=btn('存为版本',()=>nameDialog(ui,'试稿 '+now(),name=>{
      if(!add(name))return false
      render(list)
    }))
    save.className='primary'
    const start=btn('开始对比',()=>compare(ctx,[left,right].map(s=>choices().find(v=>v.id===s.value))))
    const body=div('versions',save,div('pair',make('strong',{},'同屏对比'),
      make('label',{},'左',left),make('label',{},'右',right),start))
    list.replaceChildren(body)
    if(!items.length)body.append(div('empty',blocked?'版本读取失败':'还没有保存的版本'))
    for(const v of items){
      const rename=()=>nameDialog(ui,v.name,name=>{
        if(!write(items.map(x=>x===v?{...x,name}:x)))return false
        render(list)
      })
      const remove=()=>confirmAction(ui,'删除版本？','将删除「'+v.name+'」，这一步无法撤销。','确认删除',()=>{
        if(write(items.filter(x=>x!==v)))render(list)
      })
      const restore=()=>confirmAction(ui,'恢复版本？','先备份当前稿，再恢复「'+v.name+'」。','确认恢复',()=>{
        if(draft.blocked||draft.conflict)return ui.tell('请先核对异常草稿')
        if(!add('恢复前 '+now()))return
        draft.replace(v.rows.map(r=>({...r})))
        ctx.refresh([])
      })
      body.append(div('revision',make('strong',{},v.name),make('small',{},v.time+' · '+v.rows.length+' 项'),
        div('actions',btn('恢复',restore),btn('改名',rename),btn('删除',remove))))
    }
  }
  return {render,choices,select}
}
