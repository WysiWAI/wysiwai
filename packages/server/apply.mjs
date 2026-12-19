import {msg} from './locales/index.mjs'
import {resolveFile} from './policy.mjs'
import {upgrade} from '../protocol/index.js'
import {recover,transact,undo} from './journal.mjs'
import * as fs from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {join,resolve,dirname,relative} from 'node:path'
import {pathToFileURL} from 'node:url'
import {fileOK,locate,supported} from '../core/source.js'

const sha=data=>createHash('sha256').update(data).digest('hex')
const json=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const save=(p,obj)=>fs.writeFileSync(p,JSON.stringify(obj,null,2)+'\n',{flag:'wx',mode:0o600})
function check(ok,message){if(!ok)throw Error(message)}
function pathFor(root,file){
  check(fileOK(file),msg('css'))
  const path=resolveFile(root,file)
  check(fs.realpathSync(path)===path&&fs.lstatSync(path).isFile(),msg('path'))
  return path
}
function checked(path,hash){
  const data=fs.readFileSync(path)
  check(sha(data)===hash,msg('changed')+path)
  return data
}
export function prepare(root,doc){
  doc=upgrade(doc)
  const byFile=new Map()
  const manual=(doc.groups||[]).map(g=>g.name||g.id)
  for(const v of doc.otherViews||[])manual.push(v.viewport+' · '+v.variant+msg('view'))
  for(const row of [...doc.variables,...doc.elements]){
    const source=row.source
    if(doc.otherViews?.length||!source||!supported(row)||doc.viewport!=='wide'||(doc.variant&&doc.variant!=='default')){
      manual.push(row.name+' · '+row.label)
      continue
    }
    const {file,sha256,offset}=source
    if(!byFile.has(file)){
      const path=pathFor(root,file)
      const before=checked(path,sha256)
      check(before.equals(Buffer.from(before.toString())),msg('utf')+file)
      byFile.set(file,{file,path,before,base:sha256,edits:[]})
    }
    const f=byFile.get(file)
    check(f.base===sha256,msg('conflict'))
    const hits=locate(f.before.toString(),row)
    if(hits.length!==1){
      manual.push(row.name+msg('ambiguous'))
      continue
    }
    check(hits[0].offset===offset,msg('offset')+file)
    f.edits.push(hits[0])
  }
  const files=[...byFile.values()].filter(f=>f.edits.length)
  for(const f of files){
    const css=f.before.toString()
    let cursor=0,text=''
    f.reverse=[]
    for(const {from,to,offset} of f.edits.sort((a,b)=>a.offset-b.offset)){
      check(offset>=cursor,msg('overlap')+f.file)
      text+=css.slice(cursor,offset)
      f.reverse.push({offset:text.length,from:to,to:from})
      text+=to
      cursor=offset+from.length
    }
    f.after=Buffer.from(text+css.slice(cursor))
    f.next=sha(f.after)
  }
  return {files,manual}
}
function stage(root,files,manual,apply,id){
  const prefix=(apply?'backup-':'preview-')+new Date().toISOString().replace(/[:.]/g,'-')+'-'
  const store=join(root,'.wysiwai')
  fs.mkdirSync(store,{recursive:true,mode:0o700})
  check(fs.realpathSync(store)===store,msg('backupLink'))
  const dir=fs.mkdtempSync(join(store,prefix))
  try{fs.chmodSync(dir,0o700)}catch{}
  for(const reverse of [false,true]){
    const patch=files.map(f=>({
      file:f.file,base:reverse?f.next:f.base,next:reverse?f.base:f.next,
      edits:reverse?f.reverse:f.edits
    }))
    save(join(dir,reverse?'reverse.patch.json':'forward.patch.json'),patch)
  }
  save(join(dir,'manual.json'),manual)
  if(apply){
    for(const f of files){
      checked(f.path,f.base)
      const backup=join(dir,f.file)
      fs.mkdirSync(dirname(backup),{recursive:true,mode:0o700})
      fs.writeFileSync(backup,f.before,{flag:'wx',mode:0o600})
      checked(backup,f.base)
    }
    save(join(dir,'manifest.json'),{root,id,files:files.map(({file,base,next})=>({file,base,next}))})
  }
  return dir
}
export function writeback(root,input,mode,step){
  root=fs.realpathSync(root)
  recover(root)
  if(mode==='--revert'){
    const dir=fs.realpathSync(input)
    check(dirname(dir)===join(root,'.wysiwai'),msg('backupRoot'))
    const manifest=json(join(dir,'manifest.json'))
    check(manifest.root===root,msg('project'))
    undo(root,manifest.id)
    return {reverted:manifest.files.map(f=>f.file)}
  }
  check(['--apply','--dry-run'].includes(mode),msg('usage'))
  const {files,manual}=prepare(root,json(input))
  const apply=mode==='--apply'
  const id='tx-'+randomUUID()
  const dir=stage(root,files,manual,apply,id)
  if(apply){
    try{transact(root,files,step,id)}
    catch(e){throw Error(e.message+msg('backup')+dir)}
  }
  return {mode,dir,files:files.map(({file,base,next})=>({file,base,next})),manual}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2)
  const i=args.indexOf('--root')
  const root=i<0?process.cwd():args.splice(i,2)[1]
  const revert=args.indexOf('--revert')
  try{
    const info=revert<0?writeback(root,args[0],args[1]):writeback(root,args[revert+1],'--revert')
    console.log(JSON.stringify(info,null,2))
  }catch(error){
    console.error(error.message)
    process.exitCode=1
  }
}
