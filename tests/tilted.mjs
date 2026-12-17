import {fixture,ready} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {shot} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const page=`<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:60px;font:16px/1.5 sans-serif}
#card{width:200px;height:120px;padding:10px;background:#ffe885;transform:rotate(-8deg)}
#note{width:180px;margin-top:60px;rotate:5deg;background:#eef}
</style></head><body><div id="card"><p>Tilted card</p></div><p id="note">A sticky note at an angle</p></body></html>`
// A tilted box takes up more room than its own width, so its size is read before the turn.
export async function tilted(b,run){
  await run('Tilted',async()=>{
    const t=fixture()
    writeFileSync(t.page,page)
    const app=await host(t.root,{data:t.data})
    let p
    try{
      const v=await ready(b,app.url);p=v.p
      const own=sel=>v.f.locator(sel).evaluate(e=>[e.offsetWidth,e.offsetHeight])
      for(const [sel,wide,before] of [['#card',260,[220,140]],['#note',240,[180,24]]]){
        assert.deepEqual(await own(sel),before)
        await v.e.evaluate(sel=>{const s=wysiwai.session;s.select([s.nodes.get(s.doc.querySelector(sel))])},sel)
        const field=v.u.locator('.coords input')
        assert.deepEqual([await field.nth(2).inputValue(),await field.nth(3).inputValue()],before.map(String))
        assert.equal(await v.u.locator('.tag').last().innerText(),before.join(' × '))
        await field.nth(2).fill(String(wide));await field.nth(2).press('Enter');await p.waitForTimeout(200)
        assert.deepEqual(await own(sel),[wide,before[1]])
        assert.equal(await field.nth(2).inputValue(),String(wide))
        assert.doesNotMatch((await v.u.locator('.toast:visible').allTextContents()).join(),/limit/i)
      }
      await v.u.locator('[data-handle=e]').hover();await p.mouse.down()
      const r=await v.u.locator('[data-handle=e]').boundingBox()
      await p.mouse.move(r.x+44,r.y+4,{steps:8});await p.mouse.up();await p.waitForTimeout(200)
      const [wide,high]=await own('#note')
      assert.ok(wide>280&&high===24,JSON.stringify([wide,high]))
      await p.frameLocator('#editor').locator('#write').click();await p.locator('dialog[open]').waitFor()
      await p.locator('#confirm').click();await p.locator('#undo').waitFor()
      const clean=await b.newPage()
      await clean.setContent(readFileSync(t.page,'utf8'))
      assert.deepEqual(await clean.locator('#note').evaluate(e=>[e.offsetWidth,e.offsetHeight]),[wide,high])
      assert.equal(await clean.locator('#card').evaluate(e=>e.offsetWidth),260)
      await clean.close();await shot(p,'Tilted')
    }finally{await p?.close();await app.close();t.remove()}
  })
}
