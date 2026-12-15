import * as fs from 'node:fs'
import {createHash,randomUUID} from 'node:crypto'
import {join,resolve,dirname,relative} from 'node:path'
import {pathToFileURL} from 'node:url'
import {fileOK,locate,supported} from '../core/source.js'

const sha=data=>createHash('sha256').update(data).digest('hex')
const json=path=>JSON.parse(fs.readFileSync(path,'utf8'))
const save=(p,obj)=>fs.writeFileSync(p,JSON.stringify(obj,null,2)+'\n',{flag:'wx'})
function check(ok,message){if(!ok)throw Error(message)}
function pathFor(root,file){
  check(fileOK(file),'只支持 src 下的 CSS 文件')
  const path=join(root,file)
  check(fs.realpathSync(path)===path&&fs.lstatSync(path).isFile(),'路径含链接或文件类型不符')
  return path
}
function checked(path,hash){
  const data=fs.readFileSync(path)
  check(sha(data)===hash,'哈希不符，已停止 '+path)
  return data
}
function prepare(root,doc){
  check(doc.schemaVersion===2,'需要第二版工程文件')
  const byFile=new Map()
  const manual=(doc.groups||[]).map(g=>g.name||g.id)
  for(const v of doc.otherViews||[])manual.push(v.viewport+' · '+v.variant+' 视口改动')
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
      check(before.equals(Buffer.from(before.toString())),'需要 UTF-8 '+file)
      byFile.set(file,{file,path,before,base:sha256,edits:[]})
    }
    const f=byFile.get(file)
    check(f.base===sha256,'同一文件存在冲突版本')
    const hits=locate(f.before.toString(),row)
    if(hits.length!==1){
      manual.push(row.name+' · 规则无法唯一定位')
      continue
    }
    check(hits[0].offset===offset,'定位不一致 '+file)
    f.edits.push(hits[0])
  }
  const files=[...byFile.values()].filter(f=>f.edits.length)
  for(const f of files){
    const css=f.before.toString()
    let cursor=0,text=''
    f.reverse=[]
    for(const {from,to,offset} of f.edits.sort((a,b)=>a.offset-b.offset)){
      check(offset>=cursor,'补丁重叠 '+f.file)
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
function stage(root,files,manual,apply){
  const prefix=(apply?'backup-':'preview-')+new Date().toISOString().replace(/[:.]/g,'-')+'-'
  const store=join(root,'.wysiwai')
  fs.mkdirSync(store,{recursive:true})
  check(fs.realpathSync(store)===store,'备份目录不能使用链接')
  const dir=fs.mkdtempSync(join(store,prefix))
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
      fs.mkdirSync(dirname(backup),{recursive:true})
      fs.writeFileSync(backup,f.before,{flag:'wx'})
      checked(backup,f.base)
    }
    save(join(dir,'manifest.json'),{root,files:files.map(({file,base,next})=>({file,base,next}))})
  }
  return dir
}
function atomic(path,data,hash){
  const tmp=path+'.lab-'+randomUUID()
  const mode=fs.statSync(path).mode
  try{
    fs.writeFileSync(tmp,data,{flag:'wx'})
    fs.chmodSync(tmp,mode)
    checked(path,hash)
    fs.renameSync(tmp,path)
  }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
}
function transaction(files,step){
  for(const f of files)checked(f.path,f.base)
  const done=[]
  try{
    for(const f of files){
      step?.(done.length)
      atomic(f.path,f.after,f.base)
      done.push(f)
      checked(f.path,f.next)
    }
    for(const f of files)checked(f.path,f.next)
  }catch(err){
    const failures=[]
    for(const f of done.reverse()){
      try{atomic(f.path,f.before,f.next);checked(f.path,f.base)}
      catch(e){failures.push(e.message)}
    }
    throw Error(err.message+(failures.length?'；需人工恢复 '+failures.join(','):'；已回滚 '+done.length+' 个文件'))
  }
}
export function writeback(root,input,mode,step){
  root=fs.realpathSync(root)
  if(mode==='--revert'){
    const dir=fs.realpathSync(input)
    check(dirname(dir)===join(root,'.wysiwai'),'备份目录与项目不符')
    const manifest=json(join(dir,'manifest.json'))
    check(manifest.root===root,'项目不符')
    const files=manifest.files.map(({file,base,next})=>{
      const path=pathFor(root,file)
      return {file,path,base:next,next:base,before:checked(path,next),after:checked(pathFor(dir,file),base)}
    })
    transaction(files,step)
    return {reverted:files.map(f=>f.file)}
  }
  check(['--apply','--dry-run'].includes(mode),'使用 <改动.json> --dry-run 或 --apply，撤回用 --revert <备份目录>，可加 --root <项目目录>')
  const {files,manual}=prepare(root,json(input))
  const apply=mode==='--apply'
  const dir=stage(root,files,manual,apply)
  if(apply){
    try{transaction(files,step)}
    catch(e){throw Error(e.message+'，备份 '+dir)}
  }
  return {mode,dir,files:files.map(({file,base,next})=>({file,base,next})),需工程处理:manual}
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
