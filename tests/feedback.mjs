import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {open} from './browser.mjs'
import {exercise} from './sequences.mjs'

const groupPage=`<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:40px;font:16px/1.4 sans-serif}
section{width:360px;padding:20px}
h1{font-size:40px;margin:0 0 12px}
p{font-size:16px;margin:0 0 12px}
button{font-size:16px}
</style></head><body>
<section id="hero"><h1 id="title">Old title</h1><p id="sub">A supporting line</p><button id="go">Go</button></section>
</body></html>`

export async function feedback(b,run){
  await run('FeedbackGroupNames',()=>exercise(b,async({e,u,change})=>{
    const groupId=await e.evaluate(()=>{
      const s=wysiwai.session
      const node=s.nodes.get(s.doc.getElementById('title'))
      const groups=[]
      for(let n=node?.parent;n;n=n.parent)if(n.virtual)groups.push({id:n.id,name:n.name})
      return groups.find(g=>g.name.includes('Old title'))?.id
    })
    assert.ok(groupId,'No automatic group took its name from the heading')
    await change('title','New title')
    assert.match(await e.evaluate(id=>wysiwai.session.byId.get(id)?.name,groupId),/^New title · /)
    const layers=await u.locator('.left').innerText()
    assert.match(layers,/New title · /)
    assert.doesNotMatch(layers,/Old title · /)
    assert.match(await u.locator('.crumbs').innerText(),/New title · /)

    await e.evaluate(id=>wysiwai.session.rename(wysiwai.session.byId.get(id)),groupId)
    const name=u.locator('input[aria-label="Group name"]')
    await name.fill('Pinned')
    await name.press('Enter')
    await change('title','Third title')
    assert.equal(await e.evaluate(id=>wysiwai.session.byId.get(id)?.name,groupId),'Pinned')
    assert.match(await u.locator('.left').innerText(),/Pinned/)
  },groupPage))

  await run('FeedbackNoteKeys',()=>exercise(b,async({e,u,pick})=>{
    await pick('box')
    const note=u.locator('.copy-field.notes textarea')
    await note.waitFor()
    await note.fill('Hello')
    await note.press('Enter')
    assert.deepEqual(await e.evaluate(()=>wysiwai.session.draft.rows.filter(r=>r.property==='annotation').map(r=>r.to)),['Hello'])

    await note.evaluate(el=>{el.focus();el.setSelectionRange(el.value.length,el.value.length)})
    await note.press('Shift+Enter')
    await note.pressSequentially('next')
    assert.equal(await note.inputValue(),'Hello\nnext')
    await note.evaluate(el=>el.blur())
    await e.waitForFunction(()=>wysiwai.session.draft.rows.find(r=>r.property==='annotation')?.to==='Hello\nnext')

    await note.evaluate(el=>{
      el.focus()
      el.value='IME'
      el.dispatchEvent(new Event('input',{bubbles:true}))
      el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}))
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
    })
    assert.equal(await e.evaluate(()=>wysiwai.session.draft.rows.find(r=>r.property==='annotation')?.to),'Hello\nnext')
  }))

  await run('FeedbackFontChoices',()=>exercise(b,async({e,u,pick})=>{
    await pick('hero')
    const font=u.locator('select[aria-label="Font"]')
    assert.equal(await font.count(),1)
    const current=await font.inputValue()
    await e.waitForFunction(()=>{
      const select=document.querySelector('wysiwai-editor')?.shadowRoot?.querySelector('select[aria-label="Font"]')
      return select&&select.options.length>1
    },null,{timeout:3000})
    assert.equal(await font.inputValue(),current)
    assert.equal(await font.evaluate(el=>el.onfocus===null&&el.onpointerdown===null),true)
  }))

  await run('FeedbackTextPreview',()=>exercise(b,async({e,f,u,field,pick,rows})=>{
    await pick('hero')
    const original=await f.locator('#hero').textContent()
    const box=field('Content')
    assert.equal(await box.count(),1)
    await box.fill('Preview words')
    assert.equal(await f.locator('#hero').textContent(),'Preview words')
    assert.deepEqual(await rows(),[])
    assert.equal(await e.evaluate(()=>wysiwai.session.draft.past.length),0)

    await box.press('Enter')
    await e.waitForFunction(()=>wysiwai.session.draft.rows.length===1)
    assert.match((await rows())[0][1],/^text\./)
    await e.evaluate(()=>wysiwai.session.history('undo'))
    await e.waitForFunction(()=>wysiwai.session.draft.rows.length===0)
    assert.equal(await f.locator('#hero').textContent(),original)

    await pick('hero')
    const blur=field('Content')
    await blur.fill('Blur words')
    assert.equal(await f.locator('#hero').textContent(),'Blur words')
    assert.deepEqual(await rows(),[])
    await blur.evaluate(el=>el.blur())
    await e.waitForFunction(()=>wysiwai.session.draft.rows.length===1)
    assert.equal((await rows())[0][2],'Blur words')
    await e.evaluate(()=>wysiwai.session.history('undo'))
    await e.waitForFunction(()=>wysiwai.session.draft.rows.length===0)

    await pick('hero')
    const cancel=field('Content')
    await cancel.fill('Draft only')
    assert.equal(await f.locator('#hero').textContent(),'Draft only')
    await cancel.press('Escape')
    assert.equal(await f.locator('#hero').textContent(),original)
    assert.deepEqual(await rows(),[])
  }))

  await run('FeedbackTrialNote',async()=>{
    const {p,errors}=await open(b)
    try{
      await p.goto('http://lab.test/examples/en.html')
      await p.evaluate(async()=>{
        const {mountWysiWAI}=await import('/packages/core/index.js')
        await mountWysiWAI({trial:true})
      })
      await p.waitForFunction(()=>window.wysiwai?.session)
      let canvas=p.frame({name:'wysiwai-canvas'})
      await canvas.locator('#title').click()
      let notes=p.locator('wysiwai-editor .copy-field.notes')
      await notes.waitFor()
      const small=notes.locator('small')
      assert.equal(await small.textContent(),'试用版只记下留言；装到本地、接上 Claude Code、Codex 或 Cursor，AI 才会回话，在页面上圈出提议。')
      assert.equal(await small.evaluate(el=>getComputedStyle(el).fontSize),'11px')
      const texts=await p.evaluate(async()=>{
        const m=await import('/packages/core/locales/index.js')
        const out={}
        for(const lang of ['zh-CN','en']){m.setLanguage(lang);out[lang]=m.trText('trialNote')}
        return out
      })
      assert.equal(texts['zh-CN'],'试用版只记下留言；装到本地、接上 Claude Code、Codex 或 Cursor，AI 才会回话，在页面上圈出提议。')
      assert.equal(texts.en,'In this trial your notes are only saved. Install it locally and connect Claude Code, Codex or Cursor to get AI replies and proposals marked on the page.')

      await p.evaluate(()=>wysiwai.destroy())
      await p.evaluate(async()=>{
        const {mountWysiWAI}=await import('/packages/core/index.js')
        await mountWysiWAI({canvasURL:location.href})
      })
      await p.waitForFunction(()=>window.wysiwai?.session)
      canvas=p.frame({name:'wysiwai-canvas'})
      await canvas.locator('#title').click()
      notes=p.locator('wysiwai-editor .copy-field.notes')
      await notes.waitFor()
      assert.equal(await notes.locator('small').count(),0)
      assert.deepEqual(errors,[])
    }finally{await p.close()}
  })

  await run('FeedbackDeliveryWording',()=>exercise(b,async({e,f,t,change})=>{
    await change('hero','New title')
    const english=await e.evaluate(async()=>(await wysiwai.exportChanges()).markdown)
    assert.match(english,/Changes that need manual handling/)
    assert.match(english,/These changes have no source file that can be matched for automatic writeback/)
    assert.doesNotMatch(english,/Manual review|Candidates for writeback|Check shared uses|Writeback candidates: 0/)

    const chinese=await e.evaluate(async()=>{
      const {setLanguage}=await import('/__wai/core/locales/index.js')
      setLanguage('zh-CN')
      return (await wysiwai.exportChanges()).markdown
    })
    assert.match(chinese,/以下改动需要人工处理/)
    assert.match(chinese,/这些改动找不到能自动写回的源文件/)
    assert.doesNotMatch(chinese,/需工程处理|写回候选|共享范围|可以写回源码的改动：0/)

    mkdirSync(join(t.root,'src'),{recursive:true})
    const from=await f.locator('#hero').evaluate(el=>getComputedStyle(el).fontSize)
    writeFileSync(join(t.root,'src','style.css'),`#hero{font-size:${from}}`)
    await e.evaluate(async()=>{
      const {setLanguage}=await import('/__wai/core/locales/index.js')
      setLanguage('en')
      const {elementRow}=await import('/__wai/core/apply.js')
      const s=wysiwai.session
      s.config.sourceFiles=['src/style.css']
      const node=s.nodes.get(s.doc.getElementById('hero'))
      const value=s.doc.defaultView.getComputedStyle(node.el).fontSize
      s.commit([elementRow(node,'font-size','Font size',value,'40px')])
    })
    const candidate=await e.evaluate(async()=>(await wysiwai.exportChanges()).markdown)
    assert.match(candidate,/Writeback candidates: 1/)
    assert.match(candidate,/shared colors, fonts or variables/)
    assert.doesNotMatch(candidate,/Writeback candidates: 0|no source file that can be matched/)
  }))

  await run('FeedbackTourLocation',()=>exercise(b,async({e,u})=>{
    const intro=u.locator('.intro')
    await intro.waitFor()
    await u.getByRole('button',{name:'Next',exact:true}).click()
    await u.getByRole('button',{name:'Next',exact:true}).click()
    assert.match(await intro.innerText(),/left sidebar/)
    assert.match(await intro.innerText(),/Versions/)
    const texts=await e.evaluate(async()=>{
      const m=await import('/__wai/core/locales/index.js')
      const out={}
      for(const lang of ['en','zh-CN']){m.setLanguage(lang);out[lang]=m.trText('commandsSaveVersionsCompareSide')}
      return out
    })
    assert.equal(texts.en,'Save versions in Versions at the top of the left sidebar, compare two side by side, then export the changes.')
    assert.equal(texts['zh-CN'],'在左栏顶上的「版本」里保存试稿，选两份并排看，最后导出改动单。')
  }))
}
