#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {host} from './host.mjs'
import {msg} from './locales/index.mjs'
export function launch(url){
  if(process.env.SHOWFLAT_NO_OPEN==='1')return false
  const bin=process.platform==='darwin'?'open':process.platform==='win32'?'explorer.exe':'xdg-open'
  return new Promise(resolve=>{
    const child=spawn(bin,[url],{stdio:'ignore'})
    child.once('error',()=>resolve(false))
    child.once('exit',code=>resolve(code===0))
    const timer=setTimeout(()=>resolve(true),2000)
    timer.unref()
  })
}
const args=process.argv.slice(2)
const target=args.find(a=>a!=='--allow-write')
const allowWrite=args.includes('--allow-write')
try{
  if(target==='--version')console.log((await import('../../package.json',{with:{type:'json'}})).default.version)
  else if(['--help','-h'].includes(target))console.log(msg('help'))
  else if(target==='mcp')await (await import('../mcp/server.mjs')).start(allowWrite,launch)
  else {
    const app=await host(target,{allowWrite,launch})
    console.log(app.url+'  '+msg('stop'))
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close())
  }
}catch{console.error(msg('local'));process.exitCode=1}
