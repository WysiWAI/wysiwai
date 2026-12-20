import {browser} from './browser.mjs'
import {fixture,ready} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {sample} from '../packages/server/sample.mjs'
import {createServer} from 'node:http'
import {once} from 'node:events'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {settings} from '../packages/server/wowo/settings.mjs'
delete process.env.WOWO_API_KEY
const t=fixture(),b=await browser()
const site=sample(t.dir,'en')
const file=resolve(t.dir,'samples/gosling-1/index.html')
const original=fs.readFileSync(file)
const fake=createServer(async(req,res)=>{
  let body=''
  for await(const part of req)body+=part
  const turns=JSON.parse(body).messages
  const q=turns.at(-1).content
  const {scope,untrustedPageData:items}=JSON.parse(turns[1].content)
  const edit={selector:'#title',property:'color',value:'#b35030',reason:'A softer terracotta for the latte.'}
  const answer=scope==='page'?'An oat latte and a coffee menu.':'A warmer accent matches the coffee.'
  if(q==='bad key')res.writeHead(401)
  if(q==='warm')assert.deepEqual(items.map(item=>item.selector),['#title'])
  const content=q==='bad data'?'invalid':JSON.stringify({answer,edits:q==='warm'?[edit,{...edit,property:'why'}]:[]})
  res.end(JSON.stringify({choices:[{message:{content}}]}))
})
fake.listen(0,'127.0.0.1')
await once(fake,'listening')
settings(t.data,{}).save({url:'http://127.0.0.1:'+fake.address().port,model:'example',key:'local-test-token'})
const app=await host(site,{data:t.data})
try{
  const {p,u,f}=await ready(b,app.url)
  const field=p.locator('#wow-message')
  const submit=async(message,pattern)=>{
    if(!await field.isVisible())await p.click('#wowo')
    await field.fill(message)
    await field.press('Enter')
    await p.locator('#wow-reply').getByText(pattern).waitFor()
  }
  await submit('overview',/coffee menu/)
  await submit('bad data',/read the reply/)
  await submit('bad key',/API key/)
  await f.locator('#title').click()
  await submit('warm',/Skipped: 1/)
  await u.locator('.proposal-mark').waitFor()
  await p.screenshot({path:'.evidence/wowo-coffee-suggestion.png'})
  await u.locator('[data-accept]').click()
  assert.deepEqual(fs.readFileSync(file),original)
  const editor=p.frameLocator('#editor')
  await editor.locator('#write').click()
  await p.locator('dialog[open]').waitFor()
  await p.click('#confirm')
  await p.locator('#undo').waitFor()
  await editor.locator('.layer').first().waitFor()
  assert.notDeepEqual(fs.readFileSync(file),original)
  await submit('describe',/coffee menu|accent/)
  await p.screenshot({path:'.evidence/wowo-coffee-written.png'})
  if(await p.locator('#receipt').isVisible())await p.click('#receipt')
  await p.click('#undo')
  await p.locator('#undo').waitFor({state:'hidden'})
  assert.deepEqual(fs.readFileSync(file),original)
  console.log('Coffee page: overview, malformed data, auth failure, review, write, ask again, byte undo passed')
}finally{
  await b.close();await app.close();fake.closeAllConnections();fake.close();t.remove()
}
