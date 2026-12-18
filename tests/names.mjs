import {fixture,ready} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {shot} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const page=`<!doctype html><html><head><style>
body{margin:40px;font:16px/1.5 sans-serif;width:520px}
#row,#order{display:flex;justify-content:space-between}
h2{margin:0;font-size:30px;line-height:1.1}
p{margin:0}
svg{width:22px;height:22px}
.pill{display:flex;width:300px;height:40px;border-radius:99px;box-shadow:inset 0 0 0 1px #ccc}
#card{padding:20px;background:#fff8e8}
</style></head><body>
<svg id="store" width="0" height="0" style="position:absolute"><defs><symbol id="dot" viewBox="0 0 4 4"><circle cx="2" cy="2" r="2"/></symbol></defs></svg>
<div id="card"><h2 id="long">Sit a little<br>longer</h2></div>
<button id="order"><span>Espresso</span><span>3.0</span></button>
<h2 id="mixed"><b>H</b>ello</h2>
<h2 id="letters">${[...'Iced tea'].map(c=>c===' '?c:`<span style="display:inline-block">${c}</span>`).join('')}</h2>
<p id="split">${'Whisked to order'.split(' ').map(x=>`<span>${x}</span>`).join(' ')}</p>
<p id="above">The line right above the one you pick</p>
<p id="middle">Pick me</p>
<p id="below">The line right below the one you pick</p>
<label id="pill" class="pill"><svg><use href="#dot"/></svg><input aria-label="Find"></label>
<i id="dotty" style="display:block;width:30px;height:30px;border-radius:50%;background:#c43"></i>
<main><section id="outer" style="padding:8px;background:#eef"><section style="padding:8px;background:#dde"><section style="padding:8px;background:#ccd"><section style="padding:8px;background:#bbc"><p id="deep">A long line that gives every crumb a long name</p></section></section></section></section></main>
</body></html>`

export async function names(b,run){
  for(const lang of ['en','zh'])await run('Sample'+lang,async()=>{
    const t=fixture(),state=join(t.dir,'home','projects')
    const app=await host('',{data:state})
    const p=await b.newPage({locale:lang==='zh'?'zh-CN':'en',viewport:{width:1440,height:950}})
    const missing=[]
    p.on('response',r=>{if(r.status()>=400)missing.push(r.url())})
    try{
      const original=readFileSync('examples/gosling/index.html','utf8')
      await p.goto(app.url)
      await p.locator('#sample').waitFor()
      assert.ok(await p.locator('#sample img').evaluate(i=>i.decode().then(()=>i.naturalWidth)))
      await shot(p,'start-'+lang)
      await p.locator('#sample').click()
      const u=p.frameLocator('#editor')
      await u.locator('wysiwai-editor .layer').first().waitFor()
      const f=p.frame({name:'wysiwai-canvas'})
      assert.match(await f.locator('h1').innerText(),lang==='zh'?/冰燕麦拿铁/:/Iced Oat Latte/)
      await f.locator('#title').click()
      await p.frame({name:'editor'}).evaluate(async()=>{
        const s=wysiwai.session,{elementRow}=await import('/__wai/core/apply.js')
        s.commit([elementRow(s.nodes.get(s.doc.getElementById('title')),'font-size','font-size','68px','80px')])
      })
      await u.locator('#write').click();await p.locator('dialog[open]').waitFor()
      await p.locator('#confirm').click();await p.locator('#undo').waitFor()
      const copy=join(t.dir,'home','samples','gosling-1')
      assert.match(readFileSync(copy+'/page.css','utf8')+readFileSync(copy+'/index.html','utf8'),/80px/)
      assert.equal(readFileSync('examples/gosling/index.html','utf8'),original)
      await shot(p,'sample-'+lang)
      assert.deepEqual(missing,[])
    }finally{await p.close();await app.close();t.remove()}
  })
  for(const id of ['Tight','Proposal','Header','Sprite','Gaps','Bin','Tag'])await run('Name'+id,async()=>{
    const t=fixture()
    writeFileSync(t.page,page)
    const app=await host(t.root,{data:t.data})
    let p
    try{
      const v=await ready(b,app.url);p=v.p
      if(id==='Tight'){
        const write=async text=>{
          await v.f.locator('#split').dblclick();await v.u.locator('[data-inline]').fill(text);await p.keyboard.press('Enter');await p.waitForTimeout(150)
          return v.u.locator('.toast:visible').allTextContents()
        }
        await v.f.locator('#split').evaluate(el=>{el.textContent='Snug';el.style.cssText='font-size:60px;line-height:.5;width:240px;white-space:nowrap'})
        await p.waitForTimeout(400)
        assert.deepEqual(await write('Cosy'),[])
        assert.match((await write('A line far too long for the little box it has to live in')).join(),/Seamfit/)
      }
      if(id==='Proposal'){
        await v.e.evaluate(()=>{const s=wysiwai.session,baseRevision=s.draft.revision,selector='#order > span:nth-of-type(1)'
          s.proposals.add({baseRevision,selector,property:'text',value:'Ristretto',reason:'Shorter'})
          s.proposals.add({baseRevision,selector:'#long',property:'font-size',value:'40px',reason:'Louder'})})
        const said=await v.u.locator('.proposals').innerText()
        assert.doesNotMatch(said,/nth-of-type|#long|font-size/)
        assert.match(said,/Espresso → Ristretto/);assert.match(said,/Sit a little longer · Font size/)
      }
      if(id==='Header'){
        const {edit}=await import('./widths.mjs')
        for(const [width,size] of [['768','40px'],['390','26px'],['wide','50px']])await edit(v.e,width,'#long','font-size',size)
        const high=()=>v.u.locator('header').evaluate(h=>h.offsetHeight)
        for(const language of ['en','zh']){
          if(language==='zh'){
            await v.u.locator('[data-settings]').click();await v.u.locator('[data-language]').selectOption('zh-CN');await p.keyboard.press('Escape')
          }
          const heights={}
          for(const width of [1440,1280,1200]){await p.setViewportSize({width,height:800});await p.waitForTimeout(150);heights[width]=await high()}
          assert.ok(Object.values(heights).every(h=>h<48),language+JSON.stringify(heights))
        }
      }
      if(id==='Sprite')assert.deepEqual(await v.e.evaluate(()=>{const s=wysiwai.session;return ['store','pill','dotty'].map(id=>s.nodes.get(s.doc.getElementById(id))?.type)}),[undefined,'box','image'])
      if(id==='Gaps'){
        const found=await v.e.evaluate(()=>{
          const s=wysiwai.session
          return Object.fromEntries(['long','order','mixed','letters','split'].map(id=>[id,s.nodes.get(s.doc.getElementById(id)).name]))
        })
        assert.match(found.long,/little longer/)
        assert.match(found.order,/Espresso 3\.0/)
        assert.match(found.mixed,/Hello/)
        assert.equal(found.letters,'Iced tea')
        assert.equal(found.split,'Whisked to order')
        assert.doesNotMatch(await v.u.locator('.left').innerText(),/littlelonger/)
      }
      if(id==='Bin'){
        await v.e.evaluate(()=>{const s=wysiwai.session;s.pick(s.nodes.get(s.doc.getElementById('deep')))})
        await v.u.locator('.crumbs .remove-node').waitFor()
        const bin=await v.u.locator('.crumbs .remove-node').boundingBox(),brush=await v.u.locator('.crumbs .style-brush').boundingBox()
        await shot(p,'crumbs')
        assert.equal(bin.y,brush.y)
        assert.ok(bin.x>brush.x)
        const last=await v.u.locator('.crumbs button').nth(-3).boundingBox()
        assert.ok(last.x+last.width<=brush.x)
      }
      if(id==='Tag'){
        await v.f.locator('#middle').click()
        const tag=await v.u.locator('.tag').last().boundingBox()
        await shot(p,'tag')
        for(const line of ['#above','#below']){
          const r=await v.f.locator(line).evaluate(el=>{const g=document.createRange();g.selectNodeContents(el);const {left,right,top,bottom}=g.getBoundingClientRect();return {left,right,top,bottom}})
          const frame=await v.f.frameElement(),o=await frame.boundingBox(),k=o.width/await v.f.evaluate(()=>innerWidth)
          const q={left:o.x+r.left*k,right:o.x+r.right*k,top:o.y+r.top*k,bottom:o.y+r.bottom*k}
          assert.ok(tag.x>=q.right||tag.x+tag.width<=q.left||tag.y>=q.bottom||tag.y+tag.height<=q.top,line+JSON.stringify([tag,q]))
        }
      }
    }finally{await p?.close();await app.close();t.remove()}
  })
}
