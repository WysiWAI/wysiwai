import {msg} from './locales/index.mjs'
import * as fs from 'node:fs'
import {join,dirname} from 'node:path'
import {createHash,randomUUID} from 'node:crypto'

const digest=data=>data==null?null:createHash('sha256').update(data).digest('hex')
const expect=ok=>{if(!ok)throw Error(msg('hash'))}
function safe(root,file,{create=false}={}){
  const parts=typeof file==='string'?file.split('/'):[]
  expect(parts.length>0&&parts.every(p=>p&&!p.startsWith('.')&&!/[\\:%\x00-\x1f\x7f]/.test(p)))
  const path=join(root,file)
  let parent=root
  for(const part of parts.slice(0,-1)){
    parent=join(parent,part)
    if(!fs.existsSync(parent)){
      if(!create)return path
      fs.mkdirSync(parent)
    }
    expect(fs.lstatSync(parent).isDirectory()&&fs.realpathSync(parent)===parent)
  }
  const info=fs.lstatSync(path,{throwIfNoEntry:false})
  expect(!info||info.isFile()&&fs.readdirSync(parent).includes(parts.at(-1)))
  return path
}
function folder(root){
  const dir=join(root,'.wysiwai')
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  expect(fs.realpathSync(dir)===dir)
  return dir
}
function sync(dir){
  // Windows cannot open a directory for fsync; NTFS journals the rename itself.
  if(process.platform==='win32')return
  const fd=fs.openSync(dir,'r')
  try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
}
const current=path=>fs.existsSync(path)?digest(fs.readFileSync(path)):null
function replace(path,bytes,base,id,installed){
  const tmp=path+'.wysiwai-'+id
  try{
    if(bytes!=null){
      fs.writeFileSync(tmp,bytes,{flag:'wx',flush:true})
      if(base!==null)fs.chmodSync(tmp,fs.statSync(path).mode)
    }
    expect(current(path)===base)
    if(bytes==null)fs.unlinkSync(path)
    else if(base===null)fs.linkSync(tmp,path)
    else fs.renameSync(tmp,path)
    installed?.()
    sync(dirname(path))
  }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function checkpoint(dir,name){
  fs.writeFileSync(join(dir,name),'1',{flag:'wx',mode:0o600,flush:true})
  sync(dir)
}
function cleanOrphans(root,id){
  const suffix='.wysiwai-'+id
  const walk=dir=>{
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      if(entry.isSymbolicLink())continue
      const full=join(dir,entry.name)
      if(entry.isDirectory()){if(entry.name!=='.wysiwai'&&!entry.name.startsWith('.'))walk(full)}
      else if(entry.isFile()&&entry.name.endsWith(suffix))try{fs.unlinkSync(full)}catch{}
    }
  }
  try{walk(root)}catch{}
}
function restore(root,dir,{undoing=false,limit=Infinity}={}){
  expect(fs.lstatSync(join(dir,'journal.json')).isFile())
  const items=JSON.parse(fs.readFileSync(join(dir,'journal.json'),'utf8'))
  const pending=[],skipped=[]
  for(const {file,backup,base,next} of items.slice(0,limit)){
    const path=safe(root,file)
    const now=current(path)
    if(now===base)continue
    if(now!==next){
      if(undoing)expect(false)
      skipped.push(file)
      continue
    }
    const data=backup===null?null:Buffer.from(backup,'base64')
    expect(digest(data)===base)
    pending.push({file,path,data,next})
  }
  // An external edit must fail preflight before we record an intent to undo.
  if(undoing&&!fs.existsSync(join(dir,'undo')))checkpoint(dir,'undo')
  for(const {file,path,data,next} of pending.reverse()){
    if(data!=null)safe(root,file,{create:true})
    replace(path,data,next,randomUUID())
  }
  if(skipped.length&&!fs.existsSync(join(dir,'skipped.json'))){
    fs.writeFileSync(join(dir,'skipped.json'),JSON.stringify(skipped),{flag:'wx',mode:0o600,flush:true})
  }
  checkpoint(dir,'restored')
  return pending.length
}
export function recover(root){
  root=fs.realpathSync(root)
  const store=folder(root)
  for(const id of fs.readdirSync(store).filter(n=>/^tx-[\da-f-]+$/.test(n))){
    const dir=join(store,id)
    expect(fs.realpathSync(dir)===dir)
    const has=name=>fs.existsSync(join(dir,name))
    if(has('ready')&&!has('restored')&&(!has('done')||has('undo'))){
      cleanOrphans(root,id)
      restore(root,dir)
    }
  }
}
export function undo(root,id){
  root=fs.realpathSync(root)
  expect(/^tx-[\da-f-]+$/.test(id))
  const dir=join(folder(root),id)
  expect(fs.realpathSync(dir)===dir)
  if(fs.existsSync(join(dir,'restored')))return 0
  return restore(root,dir,{undoing:true})
}
export function transact(root,files,step,id='tx-'+randomUUID()){
  root=fs.realpathSync(root)
  recover(root)
  expect(/^tx-[\da-f-]+$/.test(id)&&new Set(files.map(f=>f.file)).size===files.length)
  const dir=join(folder(root),id)
  fs.mkdirSync(dir,{mode:0o700})
  const rows=files.map(({file,before,after})=>{
    const path=safe(root,file)
    const base=digest(before)
    expect(current(path)===base)
    return {file,backup:before==null?null:Buffer.from(before).toString('base64'),base,next:digest(after)}
  })
  fs.writeFileSync(join(dir,'journal.json'),JSON.stringify(rows),{flag:'wx',mode:0o600,flush:true})
  checkpoint(dir,'ready')
  sync(dirname(dir))
  let installed=0
  try{
    for(const [i,row] of rows.entries()){
      step?.(i)
      const path=safe(root,row.file,{create:files[i].after!=null})
      replace(path,files[i].after,row.base,id,()=>installed++)
      expect(current(path)===row.next)
    }
    checkpoint(dir,'done')
    return id
  }catch(e){
    const count=restore(root,dir,{limit:installed})
    throw Error(e.message+msg('rollback')+count)
  }
}
