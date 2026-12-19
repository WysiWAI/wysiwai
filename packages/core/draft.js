import {trText,labelId} from './locales/index.js'

export function encodeRow(row){
  const {label,name,action,...data}=row
  data.labelId=labelId(label)||data.labelId||row.property
  if(action){
    const id=labelId(action)
    if(id)data.actionId=id
    else data.action=action
  }
  return data
}
export function decodeRow(row){
  if(!row.labelId)return row
  return {...row,label:trText(row.labelId),name:row.group?JSON.parse(row.to).name:row.variable||row.selector,
    action:row.actionId?trText(row.actionId):row.action}
}
export const keyOf = row => JSON.stringify([row.selector,row.property])

// The two snapshots either side of a page reset also own its other viewport edits.
const resets=new WeakMap()
export class Draft {
  constructor(storage,page,viewport,warn=()=>{},prefix='wysiwai') {
    this.storage=storage
    this.key=prefix+':'+JSON.stringify([page,viewport])
    this.warn=warn
    this.rows=[]
    this.revision=0
    this.past=[]
    this.future=[]
    try {
      this.revision=Number(storage.getItem(this.key+':revision'))||0
      this.snapshot=storage.getItem(this.key)??null
      const saved=JSON.parse(this.snapshot || '[]')
      if (!Array.isArray(saved) || saved.some(r=>!r?.selector || !r.property || typeof r.to!=='string' ||
        ((r.group||r.property==='effects'||r.property==='crop')&&!JSON.parse(r.to)))) throw Error()
      this.rows=saved.map(decodeRow)
    } catch {
      this.blocked=true
      warn(trText('draftDraftUnreadableOriginalPreserved'))
    }
  }

  get canUndo(){ return this.past.length>0 }
  get canRedo(){ return this.future.length>0 }

  merge(edits){
    const rows=new Map(this.rows.map(r=>[keyOf(r),r]))
    for(const edit of edits){
      const key=keyOf(edit)
      const row={...edit,from:rows.get(key)?.from ?? edit.from}
      if(row.from===row.to || row.to==null) rows.delete(key)
      else rows.set(key,row)
    }
    return [...rows.values()]
  }

  commit(edits,extend=false){
    if(extend&&this.past.length&&!this.future.length)this.save(this.merge(edits))
    else this.replace(this.merge(edits))
  }
  remove(row){ this.commit([{...row,to:null}]) }
  clear(keys=[]){
    if(!keys.length)return this.replace([])
    const other=keys.map(k=>[k,this.storage.getItem(k)])
    const cleared=[]
    const original=this.rows.slice()
    resets.set(original,{other,cleared})
    resets.set(cleared,{other,original})
    this.past.push(original)
    this.future=[]
    if(this.save(cleared))this.restoreViews(cleared,original)
  }

  restoreViews(next,current){
    const reset=resets.get(next)
    if(!reset||(reset.original||reset.cleared)!==current)return
    for(const [k,v] of reset.other){
      const actual=this.storage.getItem(k)
      if(reset.original&&actual===v)this.storage.removeItem(k)
      else if(reset.cleared&&actual==null)this.storage.setItem(k,v)
      else continue
      const rev=k+':revision'
      this.storage.setItem(rev,String(Number(this.storage.getItem(rev)||0)+1))
    }
  }

  replace(rows){
    if(JSON.stringify(this.rows)===JSON.stringify(rows)) return
    this.past.push(this.rows)
    this.future=[]
    this.save(rows)
  }

  undo(){
    if(!this.canUndo)return
    const prev=this.rows,target=this.past.pop()
    this.future.push(prev)
    if(this.save(target))this.restoreViews(target,prev)
  }

  redo(){
    if(!this.canRedo)return
    const prev=this.rows,target=this.future.pop()
    this.past.push(prev)
    if(this.save(target))this.restoreViews(target,prev)
  }

  save(rows){
    const previous=this.rows
    this.rows=rows
    this.revision++
    this.onEdit?.(previous,rows)
    if(this.blocked){this.warn(trText('draftDamagedDraftExportChanges'));return false}
    try {
      const next=rows.length?JSON.stringify(rows.map(encodeRow)):null
      const live=this.storage.getItem(this.key)??null
      if(live!==this.snapshot && live!==next){
        this.conflict ||= this.key+':conflict:'+Date.now()+'-'+Math.random().toString(36).slice(2)
        this.storage.setItem(this.conflict,JSON.stringify(rows.map(encodeRow)))
        this.warn(trText('draftAnotherTabChangedThis'))
        return false
      }
      if(next) this.storage.setItem(this.key,next)
      else this.storage.removeItem(this.key)
      this.snapshot=next
      this.storage.setItem(this.key+':revision',String(this.revision))
      this.onSaved?.()
      return true
    } catch {
      this.warn(trText('draftDraftCouldNotBe'))
      return false
    }
  }
}
