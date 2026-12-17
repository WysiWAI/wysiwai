import assert from 'node:assert/strict'
import {suite} from './groups.mjs'
import {launch,session} from './new.mjs'
import {type,scale,rows,pause} from './more.mjs'
import {shot,move,drag} from './browser.mjs'

const visible=async(loc,name)=>assert.ok(await loc.first().isVisible(),name+' 未显示')
const btn=(u,name)=>u.getByRole('button',{name,exact:true}).first()
const near=(a,b,t=2)=>assert.ok(Math.abs(a-b)<=t,a+' ≠ '+b)
const frame=u=>u.locator('iframe[name=wysiwai-canvas]')
const cursor=l=>l.evaluate(e=>getComputedStyle(e).cursor)
async function matchBox(u,el){
  const r=await el.boundingBox()
  // A scroll redraw replaces the overlay children. Read both from one frame.
  const [s,handle]=await u.evaluate(editor=>new Promise(resolve=>requestAnimationFrame(()=>{
    const root=editor.shadowRoot||editor
    const rect=selector=>root.querySelector(selector)?.getBoundingClientRect().toJSON()
    resolve([rect('.selected'),rect('[data-handle=se]')])
  })))
  assert.ok(s&&handle,'Missing selection or resize handle')
  for(const k of ['x','y','width','height'])near(r[k],s[k])
  near(handle.x+4,r.x+r.width)
  near(handle.y+4,r.y+r.height)
}
export async function round2(b,run,chosen){
  const test=suite(b,run,chosen)
  await test('N1',async({p,u,input,click})=>{
    await visible(input('缩放百分比'),'导航缩放数框')
    const old=await scale(u)
    near(+await input('缩放百分比').inputValue(),old*100,1)
    await click('放大画布')
    assert.ok(await scale(u)>old)
    await click('缩小画布')
    await type(input('缩放百分比'),145)
    near(await scale(u),1.45,.01)
    await click('原大')
    near(await scale(u),1,.01)
    await click('适应画布')
    near(await scale(u),old,.01)
    await click('收起导航')
    assert.match(await btn(u,'展开导航').innerText(),/%/)
    assert.ok(!await u.locator('.map-view').isVisible())
    await click('展开导航')
    await visible(u.locator('.map-view'),'视区框')
    return {old,percent:145}
  })
  await test('N2',async({p,u,input,loc,click})=>{
    await visible(u.locator('.map-view'),'整页小窗与可拖视区')
    await type(input('缩放百分比'),165)
    await pause(p)
    const map=u.locator('.map-image')
    await visible(map,'整页缩略图')
    const r=await map.boundingBox()
    await p.mouse.click(r.x+r.width*.88,r.y+r.height*.82)
    await pause(p)
    const read=()=>frame(u).evaluate(e=>[e.closest('.stage').scrollLeft+e.contentWindow.scrollX,e.closest('.stage').scrollTop+e.contentWindow.scrollY])
    const before=await read()
    assert.ok(before.every(v=>v>80))
    await move(p,u.locator('.map-view'),-r.width*.45,-r.height*.43)
    const after=await read()
    assert.ok(after.every((v,i)=>v<before[i]-60))
    await shot(p,'round2/navigation')
    return {before,after}
  })
  await test('N3',async({p,u,loc,key})=>{
    const el=loc('#sample b').first()
    await el.click()
    await key('Meta+Digit0')
    near(await scale(u),1,.001)
    await key('Meta+Equal')
    const zoom=await scale(u)
    assert.ok(zoom>1)
    await key('Control+Minus')
    assert.ok(await scale(u)<zoom)
    await key('Shift+Digit1')
    assert.ok(await scale(u)<1)
    await key('Control+Digit0')
    await pause(p)
    const r=await el.boundingBox()
    await p.mouse.move(r.x+25,r.y+15)
    await p.keyboard.down('Control')
    await p.mouse.wheel(0,-100)
    await p.keyboard.up('Control')
    await pause(p)
    assert.ok(await scale(u)>1)
    const t=await el.boundingBox(),s=await scale(u)
    near(t.x+25*s,r.x+25,3)
    near(t.y+15*s,r.y+15,3)
    await matchBox(u,el)
    return {zoom,wheel:s}
  })
  await test('N4',async({p,u,loc,input,key})=>{
    await input('缩放').selectOption('100%')
    await pause(p)
    const el=loc('#sample b').nth(2)
    await el.click()
    const start=await el.boundingBox()
    await p.keyboard.down('Space')
    await drag(p,start.x+30,start.y+20,-94,-60)
    await p.keyboard.up('Space')
    const end=await el.boundingBox()
    near(end.x-start.x,-94)
    near(end.y-start.y,-60)
    assert.deepEqual(await rows(p),[])
    await matchBox(u,el)
    await key('ArrowRight')
    const line=u.locator('.guide.near').first()
    await visible(line,'平移后的测距线')
    const box=await line.boundingBox(),a=await el.boundingBox()
    near(box.x+box.width,a.x)
    await shot(p,'round2/pan')
    return {dx:end.x-start.x,dy:end.y-start.y}
  })
  await test('C1',async({p,u,loc,click})=>{
    const el=loc('#sample b').first()
    await el.evaluate(e=>e.style.setProperty('cursor','crosshair','important'))
    await el.click()
    await el.hover()
    const hover=await cursor(el)
    assert.equal(hover,'move')
    const r=await el.boundingBox()
    await p.mouse.down()
    const live=[]
    for(const x of [20,45,140]){
      await p.mouse.move(r.x+x,r.y+12)
      live.push(await cursor(el))
    }
    assert.ok(live.every(v=>v===live[0]&&['move','grabbing'].includes(v)))
    await shot(p,'round2/moving')
    await p.mouse.up()
    const handles=await u.locator('.handle').evaluateAll(a=>a.map(e=>getComputedStyle(e).cursor===e.dataset.handle+'-resize'))
    const small=Math.min(r.width,r.height),words=await p.evaluate(()=>window.wysiwai.session.units[0]?.type==='text')&&r.width>=48
    assert.ok(handles.length===(small<48?(small<16?0:4)+(words?2:0):8)&&handles.every(Boolean))
    await click('预览模式')
    assert.equal(await cursor(el),'crosshair')
    return {hover,live,handles:handles.length,preview:'crosshair'}
  })
  await test('C2',async({p,loc})=>{
    const el=loc('#sample b').first()
    await el.hover()
    await p.keyboard.down('Space')
    assert.equal(await cursor(el),'grab')
    await p.mouse.down()
    assert.equal(await cursor(el),'grabbing')
    await p.mouse.up()
    await p.keyboard.up('Space')
    assert.notEqual(await cursor(el),'grabbing')
    return ['grab','grabbing','released']
  })
  await test('F2',async({p,u,loc,key,click})=>{
    await loc('#sample b').first().click()
    await key('ArrowRight')
    let native=0
    p.on('dialog',d=>{native++;d.dismiss()})
    await click('还原全部')
    assert.equal(native,0,'出现原生确认框')
    await visible(u.locator('dialog[open]'),'工具内确认框')
    await click('取消')
    assert.equal((await rows(p)).length,1)
    await click('还原全部')
    await shot(p,'round2/confirm')
    await click('确认还原')
    assert.deepEqual(await rows(p),[])
    return {native}
  })
  await test('F3',async({p,loc})=>{
    const el=loc('#sample b').first()
    await el.evaluate(e=>Object.assign(e.style,{fontSize:'9px',width:'18px',height:'10px',top:'10px',left:'14px',whiteSpace:'nowrap'}))
    const r=await el.boundingBox()
    await p.mouse.click(r.x-2,r.y+r.height/2)
    assert.deepEqual(await session(p),['一号厅'])
    return {width:r.width,offset:-2}
  })
}
