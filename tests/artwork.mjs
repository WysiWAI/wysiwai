import assert from 'node:assert/strict'
import {demo} from './examples.mjs'
import {shot,drag} from './browser.mjs'
import {fixture} from './markup.mjs'
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><script>bad()</script><image href="https://invalid.test"/><circle onclick="bad()" r="12" cx="16" cy="16"/></svg>'
const upload={name:'dot.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg)}
export async function artwork(b,run){
  const test=(id,fn)=>run(id,async()=>{
    const a=await demo(b,"zh",id==="I2"?2:1)
    a.p.setDefaultTimeout(2500)
    try{
      await fn(a)
      await shot(a.p,id)
      assert.deepEqual(a.errors,[])
    }finally{await a.p.close()}
  })
  for(const [id,selector] of Object.entries({I1:'#portrait',I2:'#cover',I3:'#tile1',I4:'#star',I5:'#line',I6:'#stamp',I7:'#border'})){
    await test(id,async({p,f,u,input,click})=>{
      const item=f.locator(selector)
      await item.click()
      if(id==='I3'){
        assert.match(await input('换图范围').innerText(),/共/)
        await input('换图范围').selectOption('all')
      }
      if(id==='I7')assert.match(await u.locator('.image-tools').innerText(),/切片/)
      await u.locator('input[type=file]').setInputFiles(upload)
      await p.waitForFunction(()=>wysiwai.session.draft.rows.some(r=>r.property==='image'))
      await p.waitForTimeout(200)
      const get=el=>el.evaluate(e=>{
        const cs=getComputedStyle(e,e.id==='stamp'?'::before':null)
        return e.currentSrc||[cs.maskImage,cs.backgroundImage,cs.borderImageSource].join(' ')
      })
      assert.match(await get(item),/blob:/)
      if(id==='I2')assert.equal(await f.evaluate(()=>devicePixelRatio),2)
      if(id==='I2')assert.equal(await item.getAttribute('srcset'),null)
      if(id==='I3')assert.match(await get(f.locator('#tile2')),/blob:/)
      const result=await p.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json))
      assert.equal(Object.keys(result.assets).length,1)
      const clean=Buffer.from(Object.values(result.assets)[0].data.split(',')[1],'base64').toString()
      assert.doesNotMatch(clean,/script|onclick|invalid/)
      assert.match(clean,/circle/)
      assert.ok(await p.evaluate(()=>!localStorage[wysiwai.session.draft.key].includes('base64')))
      if(id==='I1'){
        await item.dblclick()
        const box=await u.locator('.crop').boundingBox()
        await drag(p,box.x+7,box.y+7,6,4)
        await p.mouse.wheel(0,-200)
        await p.keyboard.press('Enter')
        const crop=await p.evaluate(()=>JSON.parse(wysiwai.session.draft.rows.find(r=>r.property==='crop').to))
        assert.ok(crop.zoom>1&&crop.x!==50)
        await click('版本')
        await click('存为版本')
        await input('版本名称').fill('Photo')
        await click('保存版本')
        await click('开始对比')
        await p.waitForTimeout(350)
        assert.match(await u.locator('.compare iframe').last().evaluate(e=>e.contentDocument.querySelector('#portrait').src),/blob:/)
      }else{
        await click('恢复原图')
        await p.waitForTimeout(150)
        assert.doesNotMatch(await get(item),/blob:/)
      }
    })
  }
  await test('I8',async({p,f,u})=>{
    await f.locator('#portrait').click()
    await p.keyboard.press('ArrowRight')
    const input=u.locator('input[type=file]')
    await input.setInputFiles({name:'fail.heic',mimeType:'image/heic',buffer:Buffer.from('bad')})
    await p.waitForTimeout(200)
    assert.match(await u.locator('.toast').textContent(),/HEIC/)
    await p.evaluate(()=>IDBObjectStore.prototype.add=()=>{throw Error('quota')})
    await input.setInputFiles(upload)
    await p.waitForTimeout(200)
    assert.match(await u.locator('.toast').textContent(),/存不下/)
    assert.deepEqual(await p.evaluate(()=>wysiwai.session.draft.rows.map(r=>r.property)),['x'])
  })
  await test('I9',async({p})=>{
    const result=await p.evaluate(async()=>{
      const {prepare}=await import('/packages/core/assets/sanitize.js')
      const canvas=document.createElement('canvas')
      canvas.width=2400
      canvas.height=100
      const file=await new Promise(r=>canvas.toBlob(r,'image/jpeg'))
      const part=(id,bytes)=>new Uint8Array([255,id,0,bytes.length+2,...bytes])
      const enc=s=>new TextEncoder().encode(s)
      const meta=n=>part(225,[...enc('Exif\x00\x00'),73,73,42,0,8,0,0,0,1,0,18,1,3,0,1,0,0,0,n,0,0,0,0,0,0,0,...enc('GPS private')])
      const icc=part(226,[...enc('ICC_PROFILE'),0,1,1,0])
      const photo=n=>new Blob([file.slice(0,2),meta(n),icc,file.slice(2)],{type:'image/jpeg'})
      const a=await prepare(photo(1),false)
      const b=await prepare(photo(6))
      const bytes=await a.original.text()
      const orig=await createImageBitmap(b.original)
      const web=await createImageBitmap(b.web)
      return [bytes.includes('GPS'),bytes.includes('ICC_PROFILE'),orig.width,orig.height,web.height,(await b.original.text()).includes('GPS')]
    })
    assert.deepEqual(result,[false,true,100,2400,2048,false])
  })
  for(const kind of ['drop','paste','url'])await test('I-'+kind,async({p,f,u,input,click})=>{
    const item=f.locator('#portrait')
    await item.click()
    if(kind==='url'){
      await input('图片网址').fill('http://lab.test/examples/star.svg')
      await click('使用')
    }else{
      await item.evaluate((e,{svg,kind})=>{
        const d=new DataTransfer()
        d.items.add(new File([svg],'dot.svg',{type:'image/svg+xml'}))
        e.dispatchEvent(kind==='drop'?new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}):
          new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))
      },{svg,kind})
    }
    await f.waitForFunction(()=>document.querySelector('#portrait').src.startsWith('blob:'))
    await p.reload()
    await p.waitForFunction(()=>window.wysiwai?.session?.doc.querySelector('#portrait').src.startsWith('blob:'))
    await u.locator('iframe[name=wysiwai-canvas]').waitFor()
  })
  await test('I-clean',async({p,f,u,input,click})=>{
    await f.locator('#portrait').click()
    await u.locator('input[type=file]').setInputFiles(upload)
    await p.waitForFunction(()=>wysiwai.session.draft.rows.some(r=>r.property==='image'))
    const id=await p.evaluate(()=>wysiwai.session.draft.rows.find(r=>r.property==='image').to)
    const has=()=>p.evaluate(async id=>!!await (await import('/packages/core/assets/assets.js')).load(id),id)
    await click('版本')
    for(const name of ['A','B']){
      await click('存为版本')
      await input('版本名称').fill(name)
      await click('保存版本')
    }
    await click('还原全部')
    await click('确认还原')
    await p.reload()
    await p.waitForFunction(()=>window.wysiwai?.session)
    let prompts=0
    p.on('dialog',d=>{prompts++;d.accept()})
    await click('版本')
    await click('删除')
    await click('确认删除')
    assert.ok(await has())
    assert.equal(prompts,0)
    await click('删除')
    await click('确认删除')
    await p.waitForTimeout(300)
    assert.ok(!await has())
    assert.equal(prompts,1)
  })
  await run('I11',async()=>{
    const {stageAssets}=await import('../packages/server/static.mjs')
    const {undo}=await import('../packages/server/journal.mjs')
    fixture('reference',(root,read)=>{
      const doc={elements:[{property:'image',from:'old.svg',to:'a'}],assets:{a:{name:'new.svg',data:'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')}}}
      const {id,manual}=stageAssets(root,doc)
      assert.equal(manual[0].from,'old.svg')
      assert.equal(manual[0].newFile,'images/new.svg')
      assert.ok(existsSync(root+'/images/new.svg'))
      assert.equal(read(),'reference')
      undo(root,id)
      assert.ok(!existsSync(root+'/images/new.svg'))
    })
  })
  await run('I10',async()=>{
    const {applyStatic}=await import('../packages/server/static.mjs')
    const {undo}=await import('../packages/server/journal.mjs')
    const html='<picture><source srcset="old.svg 2x"><img id="pic" src="a.svg" srcset="old.svg 2x"></picture>'
    fixture(html,(root,read,options)=>{
      mkdirSync(root+'/images')
      writeFileSync(root+'/images/dot.svg','old')
      const doc={elements:[{selector:'#pic',property:'image',from:'a.svg',to:'id'}],assets:{id:{name:'dot.svg',data:'data:image/svg+xml;base64,'+Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString('base64')}}}
      const a=applyStatic(root,'index.html',doc,options)
      assert.match(read(),/images\/dot-1.svg/)
      assert.doesNotMatch(read(),/old.svg/)
      assert.equal(readFileSync(root+'/images/dot.svg','utf8'),'old')
      undo(root,a.id)
      assert.equal(read(),html)
      assert.ok(!existsSync(root+'/images/dot-1.svg'))
      const b=applyStatic(root,'index.html',doc,{...options,mode:'devserver'})
      assert.equal(read(),html)
      assert.equal(b.manual[0].newFile,'images/dot-1.svg')
      undo(root,b.id)
    })
  })
}
