import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {fixture} from './markup.mjs'
import {applyStatic} from '../packages/server/static.mjs'
import {recover,undo,transact} from '../packages/server/journal.mjs'
import {host} from '../packages/server/host.mjs'
import {fixture as project,ready} from './local.mjs'
import {edit} from './widths.mjs'

export async function writeSequences(b,run){
  const text=(selector,from,to)=>({selector,tag:'p',property:'text.0',from,to})
  await run('WriteTarget',()=>fixture('<body><p>Changed</p><p>Once</p></body>',(root,read,options)=>{
    const row={...text('body:nth-of-type(1) > p:nth-of-type(1)','Once','Twice'),fingerprint:'p||Once'}
    const result=applyStatic(root,'index.html',{elements:[row]},options)
    assert.equal(read(),'<body><p>Changed</p><p>Once</p></body>')
    assert.equal(result.manual.length,1)
  }))
  await run('WriteAttributes',()=>{
    const html='\ufeff<!doctype html>\r\n<p ID=hero Data-X="1">Once</p>\r\n'
    fixture(html,(root,read,options)=>{
      const result=applyStatic(root,'index.html',{elements:[text('#hero','Once','Twice')]},options)
      assert.equal(read(),html.replace('Once','Twice'))
      undo(root,result.id)
      assert.equal(read(),html)
    })
  })
  await run('WriteConflict',()=>fixture('Old',(root,read)=>{
    const id=transact(root,[{file:'index.html',before:'Old',after:'New'}])
    writeFileSync(root+'/index.html','External')
    assert.throws(()=>undo(root,id))
    recover(root)
    assert.equal(read(),'External')
    transact(root,[{file:'index.html',before:read(),after:'Next'}])
    assert.equal(read(),'Next')
  }))
  await run('WritePartial',()=>fixture('Old',(root,read)=>{
    const second=root+'/other.html'
    writeFileSync(second,'Other')
    assert.throws(()=>transact(root,[{file:'index.html',before:'Old',after:'New'},
      {file:'other.html',before:'Other',after:'Next'}],i=>{
      if(i===1)writeFileSync(second,'External')
    }))
    assert.equal(read(),'Old')
    assert.equal(readFileSync(second,'utf8'),'External')
    recover(root)
  }))
  for(const name of ['WriteTabs','WriteRoom'])await run(name,async()=>{
    const t=project()
    const html='<!doctype html><html><head><style>body{display:flex;width:400px}p{flex:1;max-width:160px;white-space:nowrap;min-width:0}</style></head><body><p id="hero">One two three four five</p><p>Other</p></body></html>'
    writeFileSync(t.page,html)
    const app=await host(t.root,{data:t.data})
    const pages=[]
    async function visit(){
      const v=await ready(b,app.url)
      pages.push(v.p)
      return v
    }
    try{
      const {p,e,f}=await visit()
      if(name==='WriteTabs'){
        const other=await visit()
        for(const [v,value] of [[{p,e},'First'],[other,'Second']]){
          await v.e.evaluate(value=>{
            const s=wysiwai.session
            s.proposals.add({property:'text',selector:'#hero',value,baseRevision:0,reason:'Edit'})
          },value)
          await v.e.locator('[data-accept]').click()
          await v.e.locator('#write').click()
          await v.p.locator('dialog[open]').waitFor()
        }
        await p.locator('#confirm').click()
        await p.waitForTimeout(450)
        assert.doesNotMatch(readFileSync(t.page,'utf8'),/Second/)
        assert.doesNotMatch(readFileSync(t.page,'utf8'),/First/)
        return
      }
      await edit(e,'wide','#hero','width','280px')
      assert.equal(await f.locator('#hero').evaluate(el=>el.offsetWidth),280)
      await e.locator('#write').click()
      await p.locator('dialog[open]').waitFor()
      assert.ok(await p.locator('#confirm').isEnabled(),await p.locator('#review').innerText())
      const url=f.url()
      await p.locator('#confirm').click()
      await p.locator('#undo').waitFor()
      const clean=await b.newPage()
      pages.push(clean)
      await clean.goto(url)
      assert.equal(await clean.locator('#hero').evaluate(el=>el.offsetWidth),280)
    }finally{
      for(const p of pages)await p.close()
      await app.close()
      t.remove()
    }
  })
}
