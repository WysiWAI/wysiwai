import {fixture,ready} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {applyStatic} from '../packages/server/static.mjs'
import {shot} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const page=`<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:30px;font:16px/1.5 sans-serif;width:900px}
h1,h2,p{margin:0 0 24px}
#foot{display:flex;justify-content:space-between;background:#ffe885;padding:40px}
#two{font-size:48px;line-height:60px;margin:0;text-wrap:balance;word-break:keep-all}
#capped{font-size:30px;line-height:40px;max-width:220px}
#mixed{font-size:40px;line-height:50px;width:500px}
#single{font-size:20px;line-height:30px;width:300px}
#flat{white-space:nowrap;width:300px}
#grow{display:flex}#grow p{flex:1;margin:0}
</style></head><body>
<h2 id="capped">A headline that wants a lot more room</h2>
<h1 id="mixed">Build it<br><em>together</em></h1>
<p id="single">One short line</p>
<p id="flat">A label that was told to stay on one line</p>
<div id="grow"><p id="left">Left side of the row</p><p id="right">Right side</p></div>
<p id="source">
  Written across
  two lines of source
</p>
<p id="poem">First verse<br>goes here<br><br>Second verse</p>
<footer id="foot"><p id="two">你看见的，<br>AI 也看见。</p><small>End</small></footer>
</body></html>`
const digest=s=>createHash('sha256').update(s).digest('hex')

export async function lines(b,run){
  const test=(id,fn)=>run(id,async()=>{
    const t=fixture()
    writeFileSync(t.page,page)
    const app=await host(t.root,{data:t.data})
    let v
    try{
      v=await ready(b,app.url)
      const {p,f,u}=v
      const box=sel=>f.locator(sel).evaluate(e=>{const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height)}})
      const toasts=async()=>(await u.locator('.toast:visible').allTextContents()).join()
      async function center(loc){const r=await loc.boundingBox();return [r.x+r.width/2,r.y+r.height/2]}
      async function pull(loc,dx,dy=0,hold){
        const [x,y]=await center(loc)
        await p.mouse.move(x,y);await p.mouse.down()
        await p.mouse.move(x+dx,y+dy,{steps:12})
        const seen=hold?await hold():null
        await p.mouse.up();await p.waitForTimeout(250)
        return seen
      }
      async function pick(sel){await f.locator(sel).click({position:{x:12,y:12}});await u.locator('.selected').waitFor()}
      const side=async(dir,dx,dy,hold)=>pull(u.locator(`[data-handle=${dir}]`),dx,dy,hold)
      async function save(){
        await p.frameLocator('#editor').locator('#write').click();await p.locator('dialog[open]').waitFor()
        await p.locator('#confirm').click();await p.locator('#undo').waitFor()
        return readFileSync(t.page,'utf8')
      }
      await fn({...v,t,box,toasts,pull,pick,side,save})
      await shot(p,id)
    }finally{await v?.p.close();await app.close();t.remove()}
  })
  // Two lines split by a break are one sentence, and deleting the break joins them for good.
  await test('LineJoin',async({p,f,u,box,toasts,pull,save})=>{
    await f.locator('#two').dblclick({position:{x:30,y:30}})
    const input=u.locator('[data-inline]')
    assert.equal(await input.inputValue(),'你看见的，\nAI 也看见。')
    await input.fill('你看见的，AI 也看见。');await input.press('Enter')
    assert.equal((await box('#two')).h,60)
    assert.equal(await u.locator('.copy-field textarea[aria-label^=Content]').count(),1)
    for(const dx of [20,-30,16]){
      const held=await pull(f.locator('#two'),dx,4,async()=>{const a=(await box('#two')).h;await p.waitForTimeout(450);return [a,(await box('#two')).h,await f.locator('#two').evaluate(e=>e.style.translate)]})
      assert.deepEqual(held.slice(0,2),[60,60]);assert.ok(held[2])
      assert.equal((await box('#two')).h,60)
    }
    assert.doesNotMatch(await toasts(),/Page code/)
    assert.match(await save(),/<p id="two"[^>]*>你看见的，AI 也看见。<\/p>/)
  })
  // Drafts saved before this kept each side of a break as its own edit.
  await test('LineOld',async({p,f,e,u,box,toasts,pull,pick})=>{
    await e.evaluate(async()=>{
      const s=wysiwai.session,{elementRow}=await import('/__wai/core/apply.js'),n=s.nodes.get(s.doc.getElementById('two'))
      s.commit([elementRow(n,'text.0','Content','你看见的，','你看见的，AI 也看见。'),elementRow(n,'text.2','Content','AI 也看见。','')].map(r=>({...r,kind:'content',tag:'p'})))
    })
    await pick('#two')
    for(const dx of [12,12,12,12,12])await pull(f.locator('#two'),dx)
    assert.equal((await box('#two')).h,60)
    assert.doesNotMatch(await toasts(),/Page code/)
    await u.locator('.copy-field textarea[aria-label^=Content]').fill('Seen\nby both');await p.keyboard.press('Enter')
    const rows=await e.evaluate(()=>wysiwai.session.draft.rows.filter(r=>r.property.startsWith('text.')).map(r=>[r.property,r.from,r.to]))
    assert.deepEqual(rows,[['text.lines','你看见的，\nAI 也看见。','Seen\nby both']])
    assert.equal(await f.locator('#two').innerText(),'Seen\nby both')
  })
  // Pulling the side of a text box lets its words fill the new width, and one undo brings it all back.
  await test('LineWidth',async({p,f,e,u,box,pick,side,save})=>{
    const before=await box('#two')
    await pick('#two')
    assert.equal(await side('e',260,0,async()=>(await box('#two')).h),60)
    assert.equal((await box('#two')).h,60)
    await side('e',-230)
    const slim=await box('#two')
    assert.ok(slim.h>=120&&slim.w<before.w+140,JSON.stringify(slim))
    await p.keyboard.press('Control+z');await p.keyboard.press('Control+z')
    assert.deepEqual(await box('#two'),before)
    await side('se',260,6)
    assert.equal((await box('#two')).h,60)
    await p.reload();await p.frameLocator('#editor').locator('wysiwai-editor .layer').first().waitFor()
    const again=p.frameLocator('#editor').frameLocator('iframe[name=wysiwai-canvas]')
    assert.equal(await again.locator('#two').evaluate(x=>x.getBoundingClientRect().height),60)
    const html=await save()
    assert.match(html,/<p id="two"[^>]*>你看见的，AI 也看见。<\/p>/)
  })
  await test('LineRoom',async({f,u,box,pick,side,save})=>{
    await pick('#capped')
    const old=await box('#capped')
    await side('e',300)
    const wide=await box('#capped')
    assert.ok(wide.w>old.w+200,'A cap in the page stopped the box');assert.ok(wide.h<old.h)
    await pick('#flat')
    const flat=await box('#flat')
    await side('e',-100)
    assert.ok((await box('#flat')).h>flat.h,'Words stayed on one line')
    await pick('#left')
    await side('e',-200)
    assert.ok((await box('#left')).w<300)
    await pick('#mixed')
    assert.equal((await box('#mixed')).h,100)
    await side('e',30)
    assert.equal((await box('#mixed')).h,50)
    assert.equal(await f.locator('#mixed').innerText(),'Build it together')
    const html=await save()
    assert.match(html,/Build it <em>together<\/em>/)
  })
  await test('LineSides',async({u,pick})=>{
    await pick('#single')
    assert.equal(await u.locator('[data-handle=e]').count(),1)
    assert.equal(await u.locator('[data-handle=w]').count(),1)
  })
  // One button for people who do not think of dragging, and text wrapped in the source stays put.
  await test('LineButton',async({p,f,u,box,pick})=>{
    await pick('#poem')
    await u.getByRole('button',{name:'Remove line breaks'}).click()
    assert.equal(await f.locator('#poem').innerText(),'First verse goes here\n\nSecond verse')
    await pick('#mixed')
    await u.getByRole('button',{name:'Remove line breaks'}).click()
    assert.equal((await box('#mixed')).h,50)
    await u.getByRole('button',{name:'Bring line breaks back'}).click()
    assert.equal((await box('#mixed')).h,100)
    await pick('#source')
    const {h}=await box('#source')
    assert.equal(await u.locator('.copy-field textarea[aria-label^=Content]').inputValue(),'Written across two lines of source')
    await u.locator('.copy-field textarea[aria-label^=Content]').fill('Written across two lines of it');await p.keyboard.press('Enter')
    assert.equal((await box('#source')).h,h)
    assert.equal(await u.getByRole('button',{name:'Remove line breaks'}).count(),0)
  })
  await run('LineWrite',async()=>{
    const html='<html><body><h2 id="a">\n  One<br class="x">\n  two\n</h2><h2 id="b">Build it<br>\n<em>now</em><br><br>ok<br></h2><p id="c">Hi</p><pre id="d">Hi</pre><h2 id="e">你好，<br><b>世界</b></h2><h2 id="g">x<br>y<br>z</h2></body></html>'
    const row=(id,tag,words,property,from,to)=>({selector:'#'+id,property,from,to,tag,fingerprint:`${tag}||${words}`})
    const cases=[
      [row('a','h2','One two','text.lines','One\ntwo','Un\ndeux'),'Un<br class="x">\n  deux'],
      [row('a','h2','One two','text.lines','One\ntwo','One two'),'<h2 id="a">\n  One two\n</h2>'],
      [row('a','h2','One two','text.lines','One\ntwo','1\n2\n<3'),'1<br class="x">2<br>&lt;3'],
      [row('b','h2','Build it nowok','text.breaks','<br>','—'),'Build it \n<em>now</em><br><br>ok<br></h2>'],
      [row('e','h2','你好，世界','text.breaks','<br>','—'),'你好，<b>世界</b>'],
      [row('c','p','Hi','text.0','Hi','Hi\nthere'),'<p id="c">Hi<br>there</p>'],
      [row('d','pre','Hi','text.0','Hi','Hi\nthere'),'<pre id="d">Hi\nthere</pre>'],
      [row('g','h2','xyz','text.lines','x\ny','x'),null]]
    for(const [element,expected] of cases){
      const t=fixture()
      try{
        writeFileSync(t.page,html)
        const {manual}=applyStatic(t.root,'index.html',{elements:[element]},{digest:digest(html)})
        if(expected===null){assert.equal(manual.length,1);assert.equal(readFileSync(t.page,'utf8'),html)}
        else assert.ok(readFileSync(t.page,'utf8').includes(expected),expected+' :: '+readFileSync(t.page,'utf8'))
      }finally{t.remove()}
    }
  })
}
