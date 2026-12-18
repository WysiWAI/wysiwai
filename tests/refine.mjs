import assert from 'node:assert/strict'
import {sep} from 'node:path'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {demo} from './examples.mjs'
import {shot} from './browser.mjs'
import {fixture,sha} from './markup.mjs'
import {applyStatic} from '../packages/server/static.mjs'
import {undo} from '../packages/server/journal.mjs'
const picture={name:'red.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><rect width="32" height="32" fill="red"/></svg>')}
export async function refine(b,run){
  for(const id of ['Fix1','Fix3','Fix4','Fix5','Fix6','Fix7','Fix8'])await run(id,async()=>{
    const {p,f,u,click}=await demo(b)
    try{
      const pick=sel=>p.evaluate(sel=>{const s=wysiwai.session;s.pick(s.nodes.get(s.doc.querySelector(sel)))},sel)
      await pick('#title')
      if(id==='Fix1'){
        await f.locator('#title').dblclick()
        await u.locator('[data-inline]').fill('新的标题')
        await p.keyboard.press('Enter')
        for(const selector of ['.crumbs','.left'])assert.match(await u.locator(selector).innerText(),/新的标题/)
        await click('改动列表')
        assert.match(await u.locator('.change').first().innerText(),/沿着日落，走到湖边 → 新的标题/)
      }
      if(id==='Fix3')for(const [size,n] of [[32,4],[8,0]]){
        await f.locator('#portrait').evaluate((e,size)=>e.style.cssText=`width:${size}px;height:${size}px`,size)
        await pick('#portrait')
        assert.equal(await u.locator('.handle').count(),n)
      }
      if(id==='Fix4'||id==='Fix5'){
        const sel=id==='Fix4'?'#cta':'#portrait'
        await pick(sel)
        if(id==='Fix4')assert.ok(await u.getByRole('button',{name:'放一张图'}).count())
        await u.locator('input[type=file]').first().setInputFiles(picture)
        if(id==='Fix5')await u.getByText('换好了',{exact:true}).first().waitFor({timeout:1800})
        else{
          await f.waitForFunction(()=>getComputedStyle(document.querySelector('#cta')).backgroundImage.includes('blob:'))
          assert.equal(await f.locator(sel).evaluate(e=>getComputedStyle(e).color),'rgba(0, 0, 0, 0)')
          const doc=await p.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json))
          fixture('<button id="cta">T</button>',(root,read,options)=>{
            const result=applyStatic(root,'index.html',doc,options)
            assert.match(read(),/background-image/)
            undo(root,result.id)
            assert.equal(read(),'<button id="cta">T</button>')
          })
          await click('撤销')
          assert.equal(await f.locator(sel).evaluate(e=>getComputedStyle(e).backgroundImage),'none')
        }
      }
      if(id==='Fix6'){
        assert.equal(await u.locator('.notes textarea').evaluate(e=>e.rows),1)
        assert.ok(await u.locator('.crumbs .remove-node').count())
        await u.locator('.notes textarea').focus()
        assert.ok(await u.locator('.notes textarea').evaluate(e=>e.rows)>1)
      }
      if(id==='Fix7'){
        for(const [name,bg] of [['light','#fff'],['dark','#17191c'],['leather','repeating-linear-gradient(45deg,#623c28,#67412c 3px)']]){
          await f.locator('article').evaluate((e,bg)=>e.style.background=bg,bg)
          await pick('#cta')
          await click('柔光')
          const list=await p.evaluate(()=>JSON.parse(wysiwai.session.draft.rows.find(r=>r.property==='effects').to).list)
          assert.notEqual(list[0].color,'#468aff')
          assert.ok(await u.locator('.palette button').count())
          await shot(p,'glow-'+name)
          await click('撤销')
        }
      }
      if(id==='Fix8')for(const [key,rev] of [['ArrowRight',1],['Control+z',2],['Control+Shift+z',3]]){
        await p.keyboard.press(key)
        assert.equal(await p.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json).revision),rev)
      }
      await shot(p,id)
    }finally{await p.close()}
  })
  await run('Fix9',()=>fixture('<p id="a">First</p>',(root,read,options)=>{
    const css='#a{font-size:12px}',path=root+'/src/a.css'
    mkdirSync(root+'/src');writeFileSync(path,css)
    const elements=[{selector:'#a',property:'text.0',from:'First',to:'Next'},
      {selector:'#a',property:'font-size',from:'12px',to:'14px',source:{file:'src/a.css',offset:13,sha256:sha(css)}}]
    const {id}=applyStatic(root,'index.html',{schemaVersion:3,viewport:'wide',variables:[],elements},options)
    assert.match(read(),/Next/);assert.match(readFileSync(path,'utf8'),/14px/)
    undo(root,id);assert.match(read(),/First/);assert.equal(readFileSync(path,'utf8'),css)
  }))
  await run('Fix10',()=>{for(const file of ['apply','journal','static','page'])assert.doesNotMatch(readFileSync('packages/server/'+file+'.mjs','utf8'),/\p{Script=Han}/u)})
}

export async function standalone(b,run){
  await run('CoreOnly',async()=>{
    const fs=await import('node:fs')
    const {resolve,extname}=await import('node:path')
    const tmp=fs.mkdtempDisposableSync(resolve('.evidence/core-'))
    const p=await b.newPage()
    try{
      fs.cpSync('packages/core',tmp.path,{recursive:true})
      await p.route('**/*',r=>{
        const path=new URL(r.request().url()).pathname
        if(path==='/')return r.fulfill({contentType:'text/html',body:'<h1>Standalone</h1>'})
        const file=resolve(tmp.path,'.'+path)
        if(!file.startsWith(tmp.path+sep)||!fs.existsSync(file))return r.fulfill({status:404})
        return r.fulfill({path:file,contentType:extname(file)==='.css'?'text/css':'text/javascript'})
      })
      await p.goto('http://lab.test/')
      await p.evaluate(async()=>{await (await import('/index.js')).mountWysiWAI()})
      await p.locator('wysiwai-editor .layer').first().waitFor({timeout:3000})
      await shot(p,'core-only')
    }finally{await p.close();tmp.remove()}
  })
}
