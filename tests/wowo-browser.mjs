import assert from 'node:assert/strict'
import {browser} from './browser.mjs'
import {fixture,ready,html} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import fs from 'node:fs'
delete process.env.WOWO_API_KEY
const b=await browser()
const t=fixture()
const app=await host(t.root,{data:t.data})
const secret='fake-browser-key'
let calls=0
const fake=createServer(async(req,res)=>{
  calls++
  let body=''
  for await(const part of req)body+=part
  assert.equal(req.headers.authorization,'Bearer '+secret)
  const edit={selector:'#hero',property:'color',value:'#b35030',reason:'Warm'}
  const question=JSON.parse(body).messages.at(-1).content==='Why does the title look crowded?'
  const message={content:JSON.stringify({answer:question?'Warm tones':'I have changed the title.',edits:[edit]})}
  res.end(JSON.stringify({choices:[{message}]}))
})
fake.listen(0,'127.0.0.1')
await once(fake,'listening')
try{
  const {p,u,e,f}=await ready(b,app.url)
  assert.equal(await p.locator('#wowo').count(),1)
  await p.locator('#wowo').press('Enter')
  await p.fill('#wow-url','http://127.0.0.1:'+fake.address().port+'/v1')
  await p.fill('#wow-key',secret)
  await p.fill('#wow-model','test')
  await p.click('#wow-save')
  await p.locator('#wow-message').waitFor()
  assert.equal(calls,0)
  await p.locator('#wow-target').getByText(/Whole page/i).waitFor()
  await f.locator('#hero').click()
  await p.locator('#wow-target').getByText(/Hello/).waitFor()
  const field=p.locator('#wow-message')
  await field.fill('warm')
  await field.dispatchEvent('keydown',{key:'Enter',isComposing:true})
  assert.equal(calls,0)
  await field.press('Enter')
  await u.locator('.proposal-mark').waitFor()
  assert.equal(await f.locator('#hero').evaluate(n=>getComputedStyle(n).color),'rgb(0, 0, 0)')
  assert.equal(fs.readFileSync(t.page,'utf8'),html)
  await u.locator('[data-accept]').click()
  assert.equal(await f.locator('#hero').evaluate(n=>getComputedStyle(n).color),'rgb(179, 80, 48)')
  assert.equal(fs.readFileSync(t.page,'utf8'),html)
  assert.ok(!(await e.evaluate(()=>JSON.stringify([localStorage,sessionStorage,wysiwai.session.draft.rows]))).includes(secret))
  assert.doesNotMatch(await p.locator('#wow-reply').innerText(),/I have changed/)
  await field.fill('Why does the title look crowded?')
  await field.press('Enter')
  await p.locator('#wow-reply').getByText(/Warm tones/).waitFor()
  assert.equal(await u.locator('[data-accept]').count(),0)
  assert.equal(await p.locator('#wow-reply').innerText(),'Warm tones')
  assert.equal(await u.locator('.proposal-mark').count(),0)
  assert.equal(calls,2)
  assert.equal(fs.readFileSync(t.page,'utf8'),html)
  await field.press('Escape')
  assert.equal(await field.isVisible(),false)
  console.log('browser OK')
}finally{await b.close();await app.close();fake.closeAllConnections();fake.close();t.remove()}
