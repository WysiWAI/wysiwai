import {demo} from './examples.mjs'
import {type} from './more.mjs'
import {shot} from './browser.mjs'
import {wait} from './new.mjs'
import {fixture} from './markup.mjs'
import assert from 'node:assert/strict'

export async function shadows(b,run){
  const test=(id,selector,fn)=>run(id,async()=>{
    const a=await demo(b)
    const {p,f,u,click,input}=a
    p.setDefaultTimeout(1800)
    try{
      const el=f.locator(selector)
      await el.click()
      assert.ok(await input('效果类型').count(),'Missing effects panel')
      await fn({...a,el,add:async type=>{
        await input('效果类型').selectOption(type)
        await click('添加效果')
      }})
      await shot(p,id)
      assert.deepEqual(a.errors,[])
    }finally{await p.close()}
  })
  await test('E1','#cta',async({el,u,add,click,input})=>{
    for(const type of ['shadow','innerShadow','glow','innerGlow','blur','backdrop'])await add(type)
    assert.equal(await u.locator('.fx').count(),6)
    const read=()=>el.evaluate(e=>[e.style.boxShadow,e.style.filter,e.style.backdropFilter])
    const values=await read()
    assert.equal(values[0].split('inset').length,3)
    for(const value of values.slice(1))assert.match(value,/blur/)
    await u.locator('.fx').first().getByLabel('启用效果').uncheck()
    assert.notDeepEqual(await read(),values)
    await u.locator('.fx').nth(1).getByLabel('效果向前').click()
    assert.match(await u.locator('.fx').first().innerText(),/内阴影/)
    await click('删除效果')
    assert.equal(await u.locator('.fx').count(),5)
    await click('撤销')
    assert.equal(await u.locator('.fx').count(),6)
  })
  await test('E2','#title',async({p,el,input,u,add})=>{
    assert.doesNotMatch(await input('效果类型').innerText(),/内阴影|内发光/)
    await add('glow')
    assert.equal(await input('扩散').count(),0)
    await input('大小').press('ArrowUp')
    await input('大小').press('Enter')
    assert.match(await el.evaluate(e=>e.style.textShadow),/13px/)
    await type(input('浓淡'),91)
    assert.match(await u.locator('.toast').textContent(),/变糊/)
    await p.reload()
    await wait(p)
    assert.match(await p.evaluate(()=>wysiwai.session.doc.querySelector('#title').style.textShadow),/13px/)
  })
  for(const [id,selector] of [['E3','#portrait'],['E4','#star'],['E5','#stamp']]){
    await test(id,selector,async({el,click,input})=>{
      await click('轻轻浮起')
      await type(input('亮度'),1.3)
      const read=()=>el.evaluate(e=>getComputedStyle(e,e.id==='stamp'?'::before':null).filter)
      assert.match(await read(),/drop-shadow/)
      assert.match(await read(),/brightness\(1.3\)/)
      await click('柔光')
      assert.match(await read(),/brightness\(1.3\)/)
      assert.match(await read(),/drop-shadow/)
    })
  }
  await test('E6','#cta',async({p,f,u,el,input,click})=>{
    await f.addStyleTag({content:':root{--shadow-card:2px 4px 6px rgba(1,2,3,.4), inset 2px 0 8px red}button{box-shadow:var(--shadow-card)}'})
    await p.evaluate(()=>wysiwai.refresh())
    const original=await el.evaluate(e=>getComputedStyle(e).boxShadow)
    assert.equal(await u.locator('.fx').count(),2)
    const second=()=>f.locator('footer button').evaluate(e=>getComputedStyle(e).boxShadow)
    await type(input('横偏').first(),9)
    assert.equal(await second(),original)
    assert.match(await el.evaluate(e=>e.style.boxShadow),/9px/)
    assert.equal(await el.evaluate(e=>getComputedStyle(e).boxShadow),original.replace('2px 4px','9px 4px'))
    await click('撤销')
    await input('阴影范围').selectOption('all')
    await click('明显浮起')
    assert.equal(await el.evaluate(e=>getComputedStyle(e).boxShadow),await second())
    assert.notEqual(await second(),original)
  })
  await test('E7','#cta',async({p,u,f,el,input,click})=>{
    await click('轻轻浮起')
    await p.keyboard.press('Control+Alt+c')
    await f.locator('footer button').click()
    await p.keyboard.press('Control+Alt+v')
    assert.equal(await f.locator('footer button').evaluate(e=>getComputedStyle(e).boxShadow),await el.evaluate(e=>getComputedStyle(e).boxShadow))
    await click('版本')
    await click('存为版本')
    await input('版本名称').fill('Effects')
    await click('保存版本')
    await click('开始对比')
    const values=await u.locator('.compare iframe').evaluateAll(fs=>fs.map(f=>f.contentDocument.querySelector('#cta').style.boxShadow))
    assert.notEqual(values[0],values[1])
    assert.match(await p.evaluate(async()=>(await wysiwai.exportChanges()).markdown),/轻轻浮起/)
  })
  await test('E10','#cta',async({p,f,u,el,click,input})=>{
    await el.evaluate(e=>{e.parentElement.style.overflow='hidden'})
    await click('明显浮起')
    assert.match(await u.locator('.toast').innerText(),/裁住/)
    await click('没有')
    assert.equal(await el.evaluate(e=>getComputedStyle(e).boxShadow),'none')
    await click('描边光')
    assert.equal(await input('横偏').count(),0)
    await u.locator('[data-settings]').click()
    await u.locator('[data-language]').selectOption('en')
    await p.keyboard.press('Escape')
    assert.equal(await input('Effect type').count(),1)
    assert.equal(await input('Size').count(),1)
    const rim=u.getByText('Light rim',{exact:true})
    assert.ok(await rim.isVisible())
    await rim.evaluate(e=>e.scrollIntoView({block:'center'}))
    assert.equal(await u.locator('.toast:visible').count(),0)
  })
  await test('E11','#cta',async({p,el,u,click})=>{
    await el.evaluate(e=>e.style.boxShadow='color(display-p3 1 0 0) 0px 2px 5px')
    await p.evaluate(()=>wysiwai.refresh())
    assert.match(await u.locator('.right').innerText(),/保留原值/)
    assert.equal(await u.locator('.fx').count(),0)
    assert.match(await el.evaluate(e=>e.style.boxShadow),/display-p3/)
  })
  await test('E13','#star',async({el,click,p})=>{
    await click('明显浮起')
    const {x,y,width,height}=await el.boundingBox()
    const strip=()=>p.screenshot({clip:{x:x+width+2,y,width:6,height:height+6}})
    const initial=await el.evaluate(e=>e.style.cssText)
    const on=await strip()
    await el.evaluate(e=>e.style.setProperty('filter','none','important'))
    assert.ok(!on.equals(await strip()),'No glow pixels outside masked shape')
    await el.evaluate((e,css)=>e.style.cssText=css,initial)
  })
  await test('E14','#title',async({el,p,f,input,click})=>{
    await f.addStyleTag({content:':root{--shade:1px 1px 4px black;--tone:red}h1,p{text-shadow:var(--shade)}button{box-shadow:0 3px 4px var(--tone)}'})
    await p.evaluate(()=>wysiwai.refresh())
    await input('阴影范围').selectOption('all')
    await click('柔光')
    const read=e=>getComputedStyle(e).textShadow
    assert.match(await el.evaluate(read),/16px/)
    assert.equal(await el.evaluate(read),await f.locator('#story').evaluate(read))
    await f.locator('#cta').click()
    assert.equal(await input('阴影范围').count(),0)
  })
  await test('E15','#portrait',async({p,click,input})=>{
    await click('轻轻浮起')
    await type(input('亮度'),1.3)
    const row=await p.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json).elements.find(r=>r.property==='effects'))
    assert.match(row.styleValues.filter,/brightness\(1.3\)/)
    assert.match(row.styleValues.filter,/drop-shadow/)
  })
  await test('E16','#cta',async({p,el,click})=>{
    await el.evaluate(e=>e.style.backgroundImage='url(star.svg)')
    await p.evaluate(()=>wysiwai.refresh())
    await click('轻轻浮起')
    assert.match(await el.evaluate(e=>e.querySelector('wysiwai-paper')?.style.filter||''),/drop-shadow/)
    assert.equal(await el.evaluate(e=>getComputedStyle(e).filter),'none')
  })
  await run('E8',async()=>{
    const {applyStatic}=await import('../packages/server/static.mjs')
    const {undo}=await import('../packages/server/journal.mjs')
    const html='<button id="cta">Go</button>'
    fixture(html,(root,read,options)=>{
      const row={property:'effects',layer:'self',selector:'#cta',tag:'button',styleValues:{'box-shadow':'0px 2px 6px 0px rgba(21, 33, 66, 0.15)'}}
      const {id}=applyStatic(root,'index.html',{elements:[row]},options)
      assert.match(read(),/box-shadow/)
      undo(root,id)
      assert.equal(read(),html)
    })
  })
  await run('E12',async()=>{
    const {locate}=await import('../packages/core/source.js')
    const from='0px 1px 2px rgba(20, 30, 40, 0.3)'
    const to='0px 3px 8px 0px rgba(20, 30, 40, 0.3)'
    const css=':root { --shadow-card: '+from+'; }'
    const row={variable:'--shadow-card',property:'--shadow-card',selector:':root',from,to,effectParts:{mode:'box'}}
    assert.equal(locate(css,row).length,1)
    assert.equal(locate(css,{...row,to:'none; color: red'}).length,0)
  })
  await run('E9',async()=>{
    const {parse}=await import('../packages/core/effects/model.js')
    assert.equal(parse({getPropertyValue:()=> 'color(display-p3 1 0 0) 1px 2px'},'box'),null)
  })
}
