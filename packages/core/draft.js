
export const keyOf = row => JSON.stringify([row.selector,row.property])

export class Draft {
  constructor(storage,page,viewport,warn=()=>{},prefix='wysiwai') {
    this.storage=storage
    this.key=prefix+':'+JSON.stringify([page,viewport])
    this.warn=warn
    this.rows=[]
    this.past=[]
    this.future=[]
    try {
      this.snapshot=storage.getItem(this.key)??null
      const saved=JSON.parse(this.snapshot || '[]')
      if (!Array.isArray(saved) || saved.some(r=>!r?.selector || !r.property || typeof r.to!=='string' ||
        (r.group&&!JSON.parse(r.to)))) throw Error()
      this.rows=saved
    } catch {
      this.blocked=true
      warn('无法读取这份草稿，原内容仍在浏览器中')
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
  clear(){ this.replace([]) }

  replace(rows){
    if(JSON.stringify(this.rows)===JSON.stringify(rows)) return
    this.past.push(this.rows)
    this.future=[]
    this.save(rows)
  }

  undo(){
    if(!this.canUndo)return
    this.future.push(this.rows)
    this.save(this.past.pop())
  }

  redo(){
    if(!this.canRedo)return
    this.past.push(this.rows)
    this.save(this.future.pop())
  }

  save(rows){
    this.rows=rows
    if(this.blocked)return this.warn('原草稿损坏，请先导出当前改动')
    try {
      const next=rows.length?JSON.stringify(rows):null
      const live=this.storage.getItem(this.key)??null
      if(live!==this.snapshot && live!==next){
        this.conflict ||= this.key+':conflict:'+Date.now()+'-'+Math.random().toString(36).slice(2)
        this.storage.setItem(this.conflict,JSON.stringify(rows))
        return this.warn('其他窗口已改此稿，两份均保留。请导出当前版本核对')
      }
      if(next) this.storage.setItem(this.key,next)
      else this.storage.removeItem(this.key)
      this.snapshot=next
    } catch {
      this.warn('草稿未写入浏览器，请在切换页面前导出')
    }
  }
}
