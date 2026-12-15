import {suite} from './groups.mjs'
import {rows,pause,type} from './more.mjs'
import {shot,move,rect} from './browser.mjs'
import {session,close,wait} from './new.mjs'
import {Draft} from '../packages/core/draft.js'
import assert from 'node:assert/strict'

const font=el=>el.evaluate(e=>getComputedStyle(e).fontSize)
export async function adapt(b,run,chosen){
  const test=suite(b,run,chosen)
  await test('A1',async({p,u,f,input,click,loc,key})=>{
    const first=loc('#art small')
    await first.click()
    assert.deepEqual(await session(p),['早上六点'])
    await type(input('字号'),19)
    assert.equal(await font(first),'19px')
    const start=await rect(first)
    await key('ArrowRight')
    close((await rect(first)).x,start.x+1)
    await loc('img').click()
    await type(input('亮度'),1.3)
    assert.match(await loc('img').evaluate(e=>getComputedStyle(e).filter),/grayscale\(0.2\).*brightness\(1.3\)/)
    await f.evaluate(()=>document.querySelector('ul').insertAdjacentHTML('beforeend','<li>临时加班</li>'))
    await pause(p)
    await input('搜索图层').fill('临时加班')
    assert.match(await u.locator('[role=tree]').innerText(),/列表 · 3 项/)
    await u.locator('.layer .name').last().click()
    assert.deepEqual(await session(p),['临时加班'])
    await click('预览模式')
    await f.evaluate(()=>document.querySelector('ul').hidden=true)
    await click('预览模式')
    await pause(p)
    assert.equal(await u.locator('.name[aria-label=临时加班]').count(),0)
    return (await rows(p)).map(r=>[r.name,r.property,r.to])
  })
  await test('A2',async({p,u,loc,input,click})=>{
    const all=loc('#text span')
    const values=()=>all.evaluateAll(ns=>ns.map(e=>getComputedStyle(e).fontSize))
    const styles=()=>loc('html,#text,#text span').evaluateAll(ns=>ns.map(e=>e.getAttribute('style')))
    const base=await styles()
    const before=await values()
    const scopes={}
    for(const id of ['local','alias','fall','level','block','short']){
      await loc('#'+id).click()
      const badge=u.locator('.field').filter({has:p.locator('input[aria-label=字号]')}).locator('.source button')
      scopes[id]=await badge.getAttribute('title')
    }
    assert.match(scopes.local,/--local/)
    assert.match(scopes.alias,/--alias/)
    assert.match(scopes.fall,/--fs-big/)
    assert.deepEqual(await styles(),base)
    await input('字号范围').selectOption('all')
    await type(input('字号'),18)
    const after=await values()
    assert.deepEqual(after,['16px','16px','18px','18px','18px','15px','18px','13px','17px'])
    assert.equal((await rows(p))[0].from,'16px')
    await click('撤销')
    assert.deepEqual(await values(),before)
    await loc('#cycle').click()
    assert.equal(await input('字号范围').count(),0)
    assert.equal(await u.locator('.local').count(),0)
    return {scopes,after,root:await p.evaluate(()=>wysiwai.session.model.rootPx)}
  })
  await test('A3',async({p,u,f,loc,click,input})=>{
    const details=[]
    for(const selector of ['#paper','#nine','img']){
      const el=loc(selector)
      await el.click()
      await pause(p)
      const capture=async()=>{
        await u.locator('.overlay').evaluate(e=>e.style.visibility='hidden')
        const buf=await el.screenshot({animations:'disabled'})
        await u.locator('.overlay').evaluate(e=>e.style.visibility='')
        return buf
      }
      const read=()=>el.evaluate(e=>[getComputedStyle(e).color,getComputedStyle(e,'::before').content,
        getComputedStyle(e,'::after').content,e.getBoundingClientRect().width])
      const initial=await read()
      const base=await capture()
      await type(input('亮度'),1.3)
      const layer=selector==='img'?el:el.locator('wysiwai-paper')
      const filter=await layer.evaluate(e=>getComputedStyle(e).filter)
      assert.match(filter,/brightness\(1.3\)/)
      assert.deepEqual(await read(),initial)
      assert.ok(!base.equals(await capture()),selector+' 图片未变化')
      if(selector!=='img')assert.equal(await el.evaluate(e=>getComputedStyle(e).filter),'none')
      await click('恢复原样')
      assert.ok(base.equals(await capture()),selector+' 恢复图不一致')
      assert.equal(await loc('wysiwai-paper').count(),0)
      details.push({selector,filter})
    }
    await f.evaluate(()=>document.querySelector('#paper').style.backgroundClip='text')
    await click('重新分析')
    await loc('#paper').click()
    assert.equal(await input('亮度').count(),0)
    assert.equal((await rows(p)).length,0)
    return details
  })
  await test('A5',async({p,u,loc,input,click})=>{
    await loc('#sample b').first().click()
    await move(p,u.locator('.left .grip'),35)
    await move(p,u.locator('.right .grip'),-40)
    await pause(p)
    const widths=await u.locator('aside').evaluateAll(ns=>ns.map(n=>n.offsetWidth))
    near(widths,[267,332])
    const b=u.locator('button[aria-label=重新分析]')
    await b.focus()
    assert.ok(await u.locator('[role=tooltip]').isVisible())
    const check=async()=>{
      const metrics=await u.locator('.right').evaluate(el=>{
        const get=s=>el.querySelector(s)
        const size=s=>getComputedStyle(get(s)).fontSize
        const fields=[...el.querySelectorAll('.row>.value,.row>select')]
        return {sizes:['summary','.row','.row small'].map(size),widths:fields.map(n=>n.getBoundingClientRect().x),height:get('.coords input').offsetHeight}
      })
      console.log('A5',metrics)
      assert.deepEqual(metrics.sizes,['13px','12px','11px'])
      assert.ok(metrics.height>=28&&metrics.height<=32)
      assert.ok(Math.max(...metrics.widths)-Math.min(...metrics.widths)<1)
      return metrics
    }
    const metrics=await check()
    await type(input('字号'),15.5)
    assert.equal(await font(loc('#sample b').first()),'15.5px')
    const w=await input('W').inputValue()
    await type(input('W'),-2)
    assert.equal(await input('W').inputValue(),w)
    await click('手机 390')
    await pause(p)
    await loc('#sample b').first().click()
    await check()
    assert.equal(await font(loc('button')),'27px')
    return {metrics,widths}
  })
}
function near(a,b){a.forEach((v,i)=>close(v,b[i]))}
