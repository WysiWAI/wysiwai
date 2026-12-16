import {demo} from './examples.mjs'
import {shot} from './browser.mjs'
import assert from 'node:assert/strict'
export async function languages(b,run){
  await run('locale',async()=>{
    const {p,u,f}=await demo(b,'en')
    const brand=()=>u.locator('.wordmark').evaluate(el=>[el.getAttribute('aria-label'),el.querySelector('.paired').getBoundingClientRect().width>0,getComputedStyle(el).width])
    try{
      await f.locator('#title').click()
      await p.keyboard.press('ArrowRight')
      const original=await f.locator('#title').innerText()
      const before=await f.evaluate(()=>location.href)
      await u.locator('[data-settings]').click()
      await u.locator('[data-language]').selectOption('en',{timeout:1500})
      await p.keyboard.press('Escape')
      assert.deepEqual(await brand(),['WysiWAI',false,'72px'])
      assert.equal(await u.locator('[aria-label="Font size"]').count(),1)
      assert.equal(await u.getByRole('button',{name:'Undo',exact:true}).count(),1)
      assert.equal(await f.locator('#title').innerText(),original)
      assert.equal(await f.evaluate(()=>location.href),before)
      assert.deepEqual(await p.evaluate(()=>[wysiwai.session.picked[0].id,wysiwai.session.draft.rows.length]),['title',1])
      await shot(p,'en')
      await p.reload()
      await p.waitForFunction(()=>window.wysiwai?.session)
      assert.equal(await u.locator('[data-language]').inputValue(),'en')
      await u.locator('[data-settings]').click()
      await u.locator('[data-language]').selectOption('zh-CN')
      await p.keyboard.press('Escape')
      assert.deepEqual(await brand(),['WysiWAI 共见',true,'105px'])
      await shot(p,'zh')
    }finally{await p.close()}
  })
  await run('ids',async()=>{
    const {p,f}=await demo(b)
    try{
      await f.locator('#title').click()
      await p.keyboard.press('ArrowRight')
      const saved=await p.evaluate(()=>JSON.parse(localStorage[wysiwai.session.draft.key]))
      assert.ok(saved[0].labelId)
      assert.ok(!saved[0].label&&!saved[0].action&&!saved[0].name)
    }finally{await p.close()}
  })
}
