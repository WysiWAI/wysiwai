import assert from 'node:assert/strict'
import {browser} from './browser.mjs'
import {fixture,ready} from './local.mjs'
import {host} from '../packages/server/host.mjs'
delete process.env.WOWO_API_KEY
const b=await browser(),t=fixture(),app=await host(t.root,{data:t.data})
try{
  const {p}=await ready(b,app.url)
  const face=p.locator('#wowo'),panel=p.locator('#wow-panel')
  const box=()=>face.boundingBox()
  const drag=async(locator,dx,dy)=>{
    const r=await locator.boundingBox()
    const x=r.x+r.width/2,y=r.y+r.height/2
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x+dx,y+dy,{steps:10})
    await p.mouse.up()
  }
  const inside=async()=>{
    const {width,height}=p.viewportSize()
    for(const el of [face,panel]){
      const r=await el.boundingBox()
      assert(r.x>=0&&r.y>=0&&r.x+r.width<=width&&r.y+r.height<=height,JSON.stringify(r))
    }
  }
  const initial=await box()
  await drag(face,490,-373)
  assert.equal((await box()).x,initial.x+490)
  assert.equal((await box()).y,initial.y-373)
  assert(!await panel.isVisible())
  await drag(face,1,1)
  await p.locator('#wow-url').waitFor()
  await p.fill('#wow-model','draft')
  const before=await panel.boundingBox()
  await drag(p.locator('#wow-title'),65,-20)
  const after=await panel.boundingBox()
  assert.equal(after.x,before.x+65)
  assert.equal(after.y,before.y-20)
  for(const [x,y] of [[1412,28],[1412,920],[20,22],[20,920],[640,470]]){
    const r=await box()
    await drag(face,x-r.x-23,y-r.y-23)
    await inside()
    assert.equal(await p.inputValue('#wow-model'),'draft')
  }
  await p.setViewportSize({width:390,height:460})
  await p.waitForFunction(()=>document.querySelector('#wowo').getBoundingClientRect().right<=innerWidth)
  await inside()
  // On a short screen the panel scrolls. Its heading still tracks the mouse.
  const start=await box()
  await drag(face,120-start.x,250-start.y)
  const heading=p.locator('#wow-title')
  const y=(await heading.boundingBox()).y
  await drag(heading,0,38)
  assert.equal((await heading.boundingBox()).y,y+38)
  await inside()
  await face.press('Escape')
  assert(!await panel.isVisible())
  await face.press('Enter')
  await p.locator('#wow-url').waitFor()
  await inside()
  const cdp=await p.context().newCDPSession(p)
  const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]})
  const r=await box()
  await touch('touchStart',r.x+23,r.y+23)
  await touch('touchMove',80,90)
  await touch('touchEnd')
  await p.waitForFunction(()=>document.querySelector('#wowo').getBoundingClientRect().x<100)
  await inside()
  assert.equal(await p.inputValue('#wow-model'),'draft')
  console.log('Drag: free placement, open/closed, four edges, header, resize, keyboard, touch, retained fields OK')
}finally{await b.close();await app.close();t.remove()}
