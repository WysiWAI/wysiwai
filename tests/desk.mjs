import {fixture,ready} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {shot} from './browser.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export async function desk(b,run){
  for(const id of ['Bar','Bin','Brush','Tabs','Local','Placement','Card','Wall','Ink','Samples','Tour','Dialog','Receipt','Keys'])await run('Desk'+id,async()=>{
    const t=fixture()
    writeFileSync(t.page,`<!doctype html><html><head><style>article{color:#203d36;padding:12px;border-radius:8px;background:#fff;box-shadow:0 2px 5px #ddd}h2{font-size:24px}p{color:var(--ink)}:root{--ink:#203d36}</style></head><body><article id="card"><h2 id="title">Cocoa</h2><p id="copy">Made after three every day</p><img src="before.svg" width="44" height="44"></article><p>Third</p></body></html>`)
    const app=await host(t.root,{data:t.data})
    let p
    try{
      const v=await ready(b,app.url);p=v.p
      const {u,f,e}=v
      await f.locator('#title').click()
      if(id==='Bar'){
        assert.equal(await p.locator('#write').count(),0)
        assert.equal(await u.locator('header .primary:visible').count(),1)
        assert.equal(await u.locator('header #write').innerText(),'Write to files');return
      }
      if(id==='Bin')return assert.equal(await u.locator('.remove-node svg').count(),1)
      if(id==='Brush'){
        const size=()=>f.locator('#copy').evaluate(el=>getComputedStyle(el).fontSize)
        const brush=u.locator('.style-brush')
        await brush.click();assert.equal(await brush.getAttribute('aria-pressed'),'true')
        await shot(p,'brush')
        await p.keyboard.press('Escape');assert.equal(await brush.getAttribute('aria-pressed'),'false')
        assert.equal(await e.evaluate(()=>wysiwai.session.picked[0].id),'title')
        await f.locator('#copy').click();assert.equal(await size(),'16px')
        await f.locator('#title').click();await brush.click();await f.locator('#copy').click()
        assert.equal(await size(),'24px');assert.equal(await brush.getAttribute('aria-pressed'),'false')
        await u.getByRole('button',{name:'Undo',exact:true}).click();assert.equal(await size(),'16px')
        await f.locator('#title').click();assert.equal(await size(),'16px');return
      }
      if(id==='Tabs'){
        const y=await u.locator('.left nav button').evaluateAll(ns=>ns.map(n=>n.offsetTop))
        assert.equal(y.length,4);assert.equal(new Set(y).size,1);return
      }
      if(id==='Local'){
        assert.equal(await u.locator('.local').count(),0)
        await f.locator('#copy').click()
        assert.ok(await u.locator('.row .total:visible').count());return
      }
      if(id==='Placement'){
        assert.equal(await u.locator('.add-image').count(),0)
        await f.locator('#copy').click();assert.equal(await u.locator('.add-image').count(),0)
        await e.evaluate(()=>{const s=wysiwai.session;s.pick(s.byId.get('#card'))})
        assert.ok(await u.locator('details .add-image').count());assert.doesNotMatch(await u.locator('.right').innerText(),/hide text/i);return
      }
      if(id==='Card')return assert.match(await u.locator('.left').innerText(),/Card · Cocoa\s/)
      if(id==='Tour'){
        await p.waitForTimeout(450);await p.reload()
        const editor=p.frameLocator('#editor');await editor.locator('.layer').first().waitFor()
        assert.equal(await editor.locator('.intro').count(),0);return
      }
      if(['Ink','Wall','Samples'].includes(id)){
        await u.locator('.left nav button').last().click()
        const room=u.locator('.swatches')
        if(id==='Wall'){
          assert.equal(await room.locator('input:visible').count(),0)
          assert.match(await room.innerText(),/#203D36/);assert.doesNotMatch(await room.innerText(),/--color-\d|rgb\(/)
          await shot(p,'d-wall');await room.locator('[data-choose]').click()
          assert.ok(await room.locator('input:visible').count());return
        }
        if(id==='Samples'){
          for(const name of ['Font','Size','Radius','Space','Shadow'])assert.ok(await room.locator(`[data-kind="${name}"] [data-sample] i`).count(),name)
          return
        }
        const ink=room.locator('[data-sample]').filter({hasText:/203D36|32, 61, 54/}).first()
        await ink.click();assert.equal(await u.locator('.flash').count(),3)
        assert.equal(await u.locator('.flash').first().evaluate(n=>getComputedStyle(n).backgroundColor),'rgba(0, 0, 0, 0)');return
      }
      await e.evaluate(async()=>{
        const s=wysiwai.session,{elementRow}=await import('/__wai/core/apply.js')
        s.commit([elementRow(s.byId.get('#title'),'color','Color','rgb(32, 61, 54)','#c4572a')])
      })
      const write=u.locator('#write')
      if(id==='Keys'){
        assert.equal(await u.locator('[data-more]').count(),1)
        await write.focus();await p.keyboard.press('Tab')
        assert.ok(await u.locator('[data-more]:focus-visible').count())
        await p.keyboard.press('Enter');await p.keyboard.press('Escape')
        await p.keyboard.press('Shift+Tab');await p.keyboard.press('Enter')
        await p.locator('dialog[open]').waitFor();await p.keyboard.press('Tab')
        assert.ok(await p.locator('dialog button:focus-visible').count());await p.keyboard.press('Escape');return
      }
      if(await write.count())await write.click();else await p.locator('#write').click()
      await p.locator('dialog[open]').waitFor()
      if(id==='Dialog'){
        assert.equal(await p.locator('dialog h2').evaluate(n=>getComputedStyle(n).fontSize),'15px')
        assert.equal(await p.locator('.pair i').count(),2);await shot(p,'d-confirm');return
      }
      await p.locator('#confirm').click();await p.locator('#undo').waitFor()
      assert.ok(await p.locator('#receipt').count())
      await p.frameLocator('#editor').locator('.layer').first().waitFor();await shot(p,'d-done')
      await p.locator('#receipt').waitFor({timeout:7500});await p.locator('#receipt').click();await p.locator('#undo').click()
    }finally{await p?.close();await app.close();t.remove()}
  })
}
