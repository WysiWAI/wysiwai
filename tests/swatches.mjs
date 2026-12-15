import {demo} from './examples.mjs'
import {shot} from './browser.mjs'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
export async function swatches(b,run){
  for(const id of ['Wall','Merge','Tokens','Design','Reconcile'])await run('Swatch'+id,async()=>{
    const {p,u,f,click}=await demo(b)
    try{
      await f.evaluate(()=>{
        const a=document.querySelector('#title'),b=document.querySelector('#cta')
        a.style.cssText='color:rgb(7, 8, 9);box-shadow:1px 1px 2px black;border-radius:6px;padding:9px'
        b.style.color='rgb(7, 8, 10)'
      })
      assert.equal(await u.getByRole('button',{name:'颜色和字体 · 色卡间'}).count(),1,'Missing Swatch Room')
      await click('颜色和字体 · 色卡间')
      const wall=u.locator('.swatches')
      assert.equal(await wall.locator('section').count(),6)
      assert.match(await wall.innerText(),/--/)
      if(id==='Wall'){
        await wall.locator('[data-sample]').first().click()
        assert.ok(await u.locator('.flash').count())
        await shot(p,'swatches');return
      }
      if(id==='Merge'){
        const original=await f.locator('#cta').evaluate(e=>getComputedStyle(e).color)
        await wall.locator('[data-merge]').filter({hasText:'07080A'}).first().click()
        assert.notEqual(await f.locator('#cta').evaluate(e=>getComputedStyle(e).color),original)
        await click('撤销')
        assert.equal(await f.locator('#cta').evaluate(e=>getComputedStyle(e).color),original);return
      }
      await wall.locator('[data-choose]').click()
      const get=async name=>{
        const done=p.waitForEvent('download')
        await wall.getByRole('button',{name,exact:true}).click()
        const file=await done
        assert.equal(file.suggestedFilename(),name)
        return readFileSync(await file.path(),'utf8')
      }
      await wall.locator('[data-all]').click()
      if(id==='Tokens'){
        const css=await get('tokens.css')
        const samples=await wall.locator('[data-sample]').evaluateAll(ns=>ns.map(n=>({...n.dataset})))
        assert.ok(samples.length>6)
        const blank=await b.newPage()
        try{
          await blank.addStyleTag({content:css})
          for(const {sample,property,selector} of samples){
            const expected=await f.evaluate(([s,k])=>getComputedStyle(document.querySelector(s)).getPropertyValue(k),[selector,property])
            assert.equal(await blank.evaluate(([name,k])=>{
              document.body.style.setProperty(k,`var(${name})`)
              return getComputedStyle(document.body).getPropertyValue(k)
            },[sample,property]),expected,property+' '+sample)
          }
        }finally{await blank.close()}
        writeFileSync('.evidence/tokens.css',css);return samples.length
      }
      if(id==='Reconcile'){
        const text='---\nversion: alpha\nname: Custom\n---\n\n## Voice\n\nOnly my words.\n'
        await wall.locator('input[type=file]').setInputFiles({name:'DESIGN.md',mimeType:'text/plain',buffer:Buffer.from(text)})
        await wall.locator('[data-diff]').first().waitFor()
        assert.match(await wall.innerText(),/Only my words/)
        await shot(p,'design-diff')
        assert.match(await get('DESIGN.md'),/Only my words/);return
      }
      const md=await get('DESIGN.md')
      assert.match(md,/请人来填/);assert.match(md,/fontFamily/);assert.match(md,/colors:/)
      assert.doesNotMatch(md,/data:font/)
      writeFileSync('.evidence/DESIGN.md',md)
      return execFileSync('node_modules/.bin/design.md',['lint','.evidence/DESIGN.md'],{encoding:'utf8'}).slice(-220)
    }finally{await p.close()}
  })
}
