import {browser} from './browser.mjs'
import {fixture} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {sample} from '../packages/server/sample.mjs'
import {resolve} from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
delete process.env.WOWO_API_KEY
const b=await browser()
try{
  for(const locale of ['en','zh-CN'])for(const colorScheme of ['light','dark'])for(const width of [1440,1024]){
    const t=fixture()
    const site=sample(t.dir,locale==='en'?'en':'zh')
    const app=await host(site,{data:t.data})
    const p=await b.newPage({viewport:{width,height:820},colorScheme,locale})
    p.setDefaultTimeout(12000)
    try{
      await p.goto(app.url)
      const u=p.frameLocator('#editor').locator('wysiwai-editor')
      await u.locator('.layer').first().waitFor()
      const launcher=await p.locator('#wowo').boundingBox()
      const tour=await u.locator('.intro').boundingBox()
      if(tour)assert(tour.y+tour.height<=launcher.y)
      await p.locator('#wowo').press('Enter')
      await p.locator('#wow-key').waitFor()
      assert.equal(await p.locator('#wow-title').innerText(),'wowo')
      assert.equal(await p.locator('#wowo').getAttribute('aria-label'),'wowo')
      assert.equal(await p.locator('#wowo').getAttribute('title'),'wowo')
      const prefix=resolve('.evidence','wowo-'+locale+'-'+colorScheme+'-'+width)
      await p.screenshot({path:prefix+'.png'})
      const panel=await p.locator('#wow-panel').boundingBox()
      const right=await u.locator('.right').boundingBox()
      assert(panel.y>=0&&panel.x+panel.width<right.x)
      await p.fill('#wow-url','http://localhost:5000/v1')
      await p.fill('#wow-key','test-only')
      await p.fill('#wow-model','example')
      await p.click('#wow-save')
      const f=p.frame({name:'wysiwai-canvas'})
      await f.locator('#title').click()
      await p.locator('#wow-target').getByText(locale==='en'?/Latte/:/拿铁/).waitFor()
      await p.screenshot({path:prefix+'-selected.png'})
      assert.equal(await p.locator('#wow-key').inputValue(),'')
      await p.click('#wow-settings')
      await p.click('#wow-clear')
      await p.locator('#wow-clear').waitFor({state:'hidden'})
      assert(!fs.existsSync(resolve(t.data,'.wowo.json')))
      console.log('OK',locale,colorScheme,width)
    }finally{await p.close();await app.close();t.remove()}
  }
}finally{await b.close()}
