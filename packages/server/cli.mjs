#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {host} from './host.mjs'
import {msg} from './locales/index.mjs'
export function launch(url){
  if(process.env.SHOWFLAT_NO_OPEN==='1')return
  const bin=process.platform==='darwin'?'open':process.platform==='win32'?'explorer.exe':'xdg-open'
  spawn(bin,[url],{stdio:'ignore'}).on('error',()=>{})
}
const args=process.argv.slice(2)
const target=args.find(a=>a!=='--allow-write')
const allowWrite=args.includes('--allow-write')
try{
  if(target==='--version')console.log((await import('../../package.json',{with:{type:'json'}})).default.version)
  else if(['--help','-h'].includes(target))console.log(msg('help'))
  else if(target==='mcp')await (await import('../mcp/server.mjs')).start(allowWrite,launch)
  else {
    const app=await host(target,{allowWrite})
    console.log(app.url+'  '+msg('stop'))
    launch(app.url)
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close())
  }
}catch{console.error(msg('local'));process.exitCode=1}
