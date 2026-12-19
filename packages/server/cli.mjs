#!/usr/bin/env node
import {spawn} from 'node:child_process'
import {host} from './host.mjs'
import {msg} from './locales/index.mjs'
export function launch(url){
  if(process.env.SHOWFLAT_NO_OPEN==='1')return false
  const win=process.platform==='win32'
  const bin=process.platform==='darwin'?'open':win?'rundll32.exe':'xdg-open'
  const args=win?['url.dll,FileProtocolHandler',url]:[url]
  return new Promise(resolve=>{
    const child=spawn(bin,args,{stdio:'ignore',detached:process.platform!=='darwin'})
    child.unref()
    child.once('error',()=>resolve(false))
    child.once('exit',code=>resolve(code===0))
    const timer=setTimeout(()=>resolve(true),2000)
    timer.unref()
  })
}
const args=process.argv.slice(2)
const flags=new Set(['--allow-write','--version','--help','-h'])
const unknown=args.find(a=>a.startsWith('-')&&!flags.has(a))
const allowWrite=args.includes('--allow-write')
const target=args.find(a=>a!=='--allow-write')
try{
  if(unknown){console.error(msg('help'));process.exitCode=1}
  else if(target==='--version')console.log((await import('../../package.json',{with:{type:'json'}})).default.version)
  else if(['--help','-h'].includes(target))console.log(msg('help'))
  else if(target==='mcp')await (await import('../mcp/server.mjs')).start(allowWrite,launch)
  else {
    const app=await host(target,{allowWrite,launch})
    console.log(app.url+'  '+msg('stop'))
    for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close())
  }
}catch(e){console.error(target==='mcp'?(e?.message||'MCP failed to start'):msg('local'));process.exitCode=1}
