import {createRequire} from 'node:module'
import {readFileSync,existsSync,mkdirSync} from 'node:fs'
import {extname,resolve,sep} from 'node:path'
import assert from 'node:assert/strict'
import {dir,root} from './logic.mjs'

export const url='http://lab.test/'+'examples/'
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png'}
export const shot=(p,name)=>{
  const out=resolve(dir,'../.evidence')
  mkdirSync(out,{recursive:true})
  return p.screenshot({path:resolve(out,name+'.png'),animations:'disabled'})
}
export async function browser(){
  const require=createRequire(import.meta.url)
  const mod=process.env.PLAYWRIGHT_CORE||(()=>{try{return require.resolve('playwright-core')}catch{}})()
  if(!mod)throw Error('playwright-core not found. Set PLAYWRIGHT_CORE or see tests/README.')
  const {chromium}=require(mod)
  return chromium.launch()
}
export async function open(b,legacy=false,deviceScaleFactor=1){
  const p=await b.newPage({locale:'zh-CN',deviceScaleFactor,viewport:{width:1600,height:1000},reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(5000)
  await p.clock.setFixedTime(new Date('2026-12-14T07:30:00Z'))
  await p.addInitScript(()=>{
    window.labReads=[]
    const get=Storage.prototype.getItem
    Storage.prototype.getItem=function(k){
      if(String(k).includes('wysiwai'))window.labReads.push(k)
      return get.call(this,k)
    }
    let seed=1
    Math.random=()=>((seed=seed*16807%2147483647)/2147483647)
  })
  const errors=[]
  p.on('pageerror',err=>errors.push(String(err)))
  p.on('console',m=>{if(m.type()==='error'||m.text().includes('样板间没挂上')) errors.push(m.text())})
  await p.route('**/*',r=>r.abort())
  await p.route(/^http:\/\/(?:lab\.test|localhost)\//,r=>{
    const path=decodeURIComponent(new URL(r.request().url()).pathname)
    if(path==='/favicon.ico')return r.fulfill({status:204})
    const file=resolve(root,'.'+path)
    if(!['tests','examples','packages']
      .some(x=>file.startsWith(resolve(root,x)+sep)))return r.abort()
    if(!existsSync(file))return r.fulfill({status:404,body:'Missing fixture'})
    const body=readFileSync(file)
    
    return r.fulfill({body,contentType:(mime[extname(file)]||'application/octet-stream')})
  })
  return {p,errors}
}
export async function drag(p,x,y,dx,dy){
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+dx,y+dy,{steps:9})
  await p.mouse.up()
}
export async function move(p,loc,dx,dy=0){
  await loc.scrollIntoViewIfNeeded()
  const r=await loc.boundingBox()
  await drag(p,r.x+r.width/2,r.y+r.height/2,dx,dy)
}
export const rect=loc=>loc.evaluate(el=>{
  const {x,y,width,height}=el.getBoundingClientRect()
  return {x,y,width,height}
})
