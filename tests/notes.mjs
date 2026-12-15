import {demo} from './examples.mjs'
import {wait} from './new.mjs'
import {shot} from './browser.mjs'
import {fixture} from './markup.mjs'
import assert from 'node:assert/strict'

export async function notes(b,run){
  for(const id of ['D1','D2','D3'])await run(id,async()=>{
    const {p,u,f,input,click}=await demo(b)
    p.setDefaultTimeout(2000)
    try{
      await f.locator('#cta').click()
      if(id!=='D2'){
        await input('给 AI 留言 · 蓝铅笔').fill('这里太挤')
        await input('给 AI 留言 · 蓝铅笔').blur()
      }
      if(id==='D1'){
        await p.reload()
        await wait(p)
        const frame=p.frames().find(f=>f.name()==='wysiwai-canvas')
        await frame.locator('#cta').click()
        assert.equal(await input('给 AI 留言 · 蓝铅笔').inputValue(),'这里太挤')
        const {annotation}=await p.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json))
        assert.equal(annotation[0].selector,'#cta')
        assert.equal(annotation[0].text,'这里太挤')
        await shot(p,id)
        return
      }
      await click('删掉')
      assert.equal(await f.locator('#cta').count(),1)
      assert.equal(await f.locator('#cta').isVisible(),false)
      await click('改动列表')
      assert.match(await u.locator('.change').last().innerText(),/待写回/)
      const json=await p.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json))
      assert.equal(json.elements.find(r=>r.property==='display').status,'pending')
      if(id==='D3')assert.equal(json.annotation[0].hidden,true)
      await shot(p,id)
      await click('撤销')
      assert.equal(await f.locator('#cta').isVisible(),true)
      if(id==='D3')assert.equal(await p.evaluate(()=>wysiwai.session.draft.rows[0].to),'这里太挤')
    }finally{await p.close()}
  })
  await run('D4',async()=>{
    const {applyStatic}=await import('../packages/server/static.mjs')
    const {undo}=await import('../packages/server/journal.mjs')
    const html='<button id="go"><i></i>Go</button><button>Keep</button>'
    fixture(html,(root,read,options)=>{
      const one={selector:'#go',tag:'button',property:'display',to:'none',status:'pending',fingerprint:'button||Go'}
      const result=applyStatic(root,'index.html',{elements:[one,{...one,selector:'button'}]},options)
      assert.equal(result.manual.length,1)
      assert.equal(read(),'<button>Keep</button>')
      undo(root,result.id)
      assert.equal(read(),html)
      const text={selector:'#go',property:'text.1',tag:'button',from:'Go',to:'Run'}
      const combined=applyStatic(root,'index.html',{elements:[text,one]},options)
      assert.equal(read(),'<button>Keep</button>')
      undo(root,combined.id)
      assert.equal(applyStatic(root,'index.html',{elements:[{...one,fingerprint:'button||Different'}]},options).manual.length,1)
    })
  })
}
