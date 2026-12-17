import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {demo} from './examples.mjs'
import {shot} from './browser.mjs'
import {fixture,ready} from './local.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
const room='颜色和字体 · 色卡间'
// Notes stay folded until asked for, so tests open them the way a person would.
async function note(u,sample){
  const swatch=u.locator(`.swatch:has([data-property="${sample.property}"][data-selector="${sample.selector}"])`).first()
  await swatch.hover();if(await swatch.locator('[data-reason]').getAttribute('aria-expanded')!=='true')await swatch.locator('[data-reason]').click()
  return u.locator('[data-kind] .swatch+.reason-fields')
}
const write=async(box,name,value)=>{const f=box.locator(`[data-field=${name}]`);await f.fill(value);await f.blur()}
const star={property:'background-color',selector:'#star'}
async function files(p,u){
  const wall=u.locator('.swatches')
  if(await wall.locator('[data-choose]').getAttribute('aria-expanded')!=='true')await wall.locator('[data-choose]').click()
  const all=wall.locator('[data-all]');if(!await all.isChecked())await all.click()
  const out={}
  for(const name of ['DESIGN.md','tokens.css']){
    const done=p.waitForEvent('download')
    await wall.getByRole('button',{name,exact:true}).click()
    out[name]=readFileSync(await (await done).path(),'utf8')
  }
  return out
}
export async function reasons(b,run){
  await run('ReasonToken',async()=>{
    const {p,u,click,errors}=await demo(b)
    try{
      await click(room)
      const plain=await files(p,u)
      assert.doesNotMatch(plain['DESIGN.md'],/请人来填|Rationale|Don'ts/)
      assert.equal(await u.locator('.reason-fields:visible').count(),0)
      const box=await note(u,star)
      await write(box,'why','试了三版，这个最像晚霞');await write(box,'avoid','不能再红了')
      await shot(p,'reasons')
      const out=await files(p,u),md=out['DESIGN.md']
      assert.match(md,/  - Why: 试了三版，这个最像晚霞/)
      assert.match(md,/## Do's and Don'ts[\s\S]*Don't[\s\S]*不能再红了/)
      assert.match(md.split('## ')[1],/Overview[\s\S]*\(1\)/)
      const mark=s=>s.match(/source ([0-9a-z]{8,})/)[1]
      assert.equal(mark(md),mark(out['tokens.css']));assert.notEqual(mark(md),mark(plain['DESIGN.md']))
      writeFileSync('.evidence/REASONS.md',md)
      const lint=JSON.parse(execFileSync('node_modules/.bin/design.md',['lint','.evidence/REASONS.md'],{encoding:'utf8'}))
      assert.deepEqual(lint.findings.filter(f=>f.severity==='error'||/order|section/i.test(f.message)),[])
      await p.reload();await p.waitForFunction(()=>globalThis.wysiwai?.session)
      await click(room)
      assert.equal(await (await note(u,star)).locator('[data-field=avoid]').inputValue(),'不能再红了')
      assert.deepEqual(errors,[]);return lint.summary
    }finally{await p.close()}
  })
  await run('ReasonFollow',async()=>{
    const {p,u,f,click}=await demo(b)
    const tint=async color=>{
      await f.evaluate(c=>{document.querySelector('#star').style.backgroundColor=c;document.querySelector('#star').classList.toggle('moved')},color)
      await p.waitForTimeout(350)
    }
    try{
      await click(room);await write(await note(u,star),'why','跟着我走')
      await tint('rgb(120, 60, 40)')
      assert.equal(await (await note(u,star)).locator('[data-field=why]').inputValue(),'跟着我走')
      await f.evaluate(()=>document.querySelector('#star').remove());await p.waitForTimeout(350)
      await f.evaluate(()=>document.querySelector('#badge').classList.toggle('moved'));await p.waitForTimeout(350)
      assert.match(await u.locator('[data-gone]').innerText(),/B84D2D/i)
      assert.match((await files(p,u))['DESIGN.md'],/跟着我走/)
    }finally{await p.close()}
  })
  await run('ReasonTyping',async()=>{
    const {p,u,f,click}=await demo(b)
    try{
      await click(room);await note(u,star)
      const wiggle=async()=>{await f.evaluate(()=>document.querySelector('#badge').classList.toggle('moved'));await p.waitForTimeout(300)}
      await p.keyboard.type('像晚');await wiggle();await p.keyboard.type('霞');await wiggle()
      assert.equal(await u.locator('[data-kind] .swatch+.reason-fields [data-field=why]').inputValue(),'像晚霞')
    }finally{await p.close()}
  })
  await run('ReasonPart',async()=>{
    const {p,u,f,click}=await demo(b)
    try{
      await f.locator('#cta').click()
      const box=u.locator('.part-reason')
      assert.equal(await box.evaluate(n=>n.open),false)
      await box.locator('summary').click();await write(box,'avoid','不要加阴影')
      assert.equal(await p.evaluate(()=>wysiwai.session.draft.rows.length),0)
      await p.evaluate(()=>wysiwai.session.clear?.());const sure=u.locator('dialog[open] button').last();if(await sure.count())await sure.click()
      await click(room)
      const md=(await files(p,u))['DESIGN.md']
      assert.match(md,/Don't[^\n]*不要加阴影/);assert.match(md,/#cta/)
      await f.locator('#cta').click()
      assert.equal(await u.locator('.part-reason').evaluate(n=>n.open),true)
    }finally{await p.close()}
  })
  for(const id of ['Accept','Mine'])await run('ReasonAI'+id,async()=>{
    const t=fixture(),client=new Client({name:'test',version:'1.0'})
    let app,p
    try{
      app=await (await import('../packages/server/host.mjs')).host(t.root,{data:t.data})
      await client.connect(new StdioClientTransport({command:process.execPath,args:['packages/server/cli.mjs','mcp'],env:{SHOWFLAT_DATA:t.data,SHOWFLAT_NO_OPEN:'1'}}))
      const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});assert.ok(!r.isError,r.content[0].text);return JSON.parse(r.content[0].text)}
      await call('open',{target:t.root})
      const view=await ready(b,app.url),{u,f}=view;p=view.p
      await f.locator('#hero').click()
      const before=await call('design')
      assert.match(before.pageContent.chunk,/^---\nversion/);assert.equal(before.ownerNotes?.length||0,0)
      const token=before.pageContent.chunk.match(/`(--size-\d+)`/)[1]
      const ask=(selector,property,value)=>call('propose',{baseRevision:before.revision,selector,property,value,reason:'You said so while picking sizes'})
      await ask(token,'why','Reads well from across a room')
      await ask('#hero','avoid','No second line')
      const cards=u.locator('.proposals .proposal')
      assert.equal(await cards.count(),2)
      assert.doesNotMatch(JSON.stringify((await call('design')).ownerNotes||[]),/across|second/)
      if(id==='Mine'){
        const box=u.locator('.part-reason');if(!await box.evaluate(n=>n.open))await box.locator('summary').click()
        await write(box,'avoid','Mine stays')
        assert.match(await cards.nth(1).innerText(),/changed this/i)
        await cards.nth(1).locator('[data-decline]').click()
        assert.equal(await u.locator('.part-reason [data-field=avoid]').inputValue(),'Mine stays');return
      }
      await u.getByRole('button',{name:'Accept all'}).click()
      const after=await call('design')
      assert.match(JSON.stringify(after.ownerNotes),/across a room/);assert.match(JSON.stringify(after.ownerNotes),/second line/)
      assert.match(after.pageContent.chunk,/Don't[^\n]*No second line/)
      assert.equal(after.revision,before.revision)
      assert.ok((await client.callTool({name:'propose',arguments:{baseRevision:0,selector:'--nothing',property:'why',value:'x',reason:'y'}})).isError)
      await p.waitForTimeout(400);await p.reload();await p.frameLocator('#editor').locator('.layer').first().waitFor()
      assert.match(JSON.stringify((await call('design')).ownerNotes),/across a room/)
    }finally{await p?.close();await client.close();await app?.close();t.remove()}
  })
}
