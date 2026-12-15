import {demo} from './examples.mjs'
import {shot} from './browser.mjs'
import {fixture,ready,startCLI,svg,html} from './local.mjs'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
export async function appearance(b,run){
  await run('FirstRun',async()=>{
    const t=fixture()
    let app,p
    try{
      app=await startCLI(t.root,t.data)
      const v=await ready(b,app.url)
      p=v.p
      const {u,f}=v
      await f.locator('#hero').dblclick()
      await u.locator('[data-inline]').fill('Hello there');await p.keyboard.press('Enter')
      await f.locator('#photo').click()
      const chooser=p.waitForEvent('filechooser')
      await u.getByRole('button',{name:/Replace image/i}).first().click()
      await (await chooser).setFiles({name:'fresh.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg.replace('blue','red'))})
      await u.getByText(/Replaced|Updated|Swapped|changed/i).first().waitFor()
      const input=u.getByLabel('Note to AI · Blue Pencil',{exact:true})
      await input.fill('Make this brighter');await input.blur()
      await p.frameLocator('#editor').locator('#write').click()
      await p.locator('dialog[open]').waitFor()
      assert.match(await p.locator('dialog').innerText(),/Make this brighter/)
      const preview=await p.locator('dialog').innerText()
      assert.doesNotMatch(preview,/text\.0|[a-f\d]{8}-[a-f\d]{4}-/i)
      assert.equal(preview.split('Make this brighter').length,2)
      assert.match(preview,/before.svg\s*→\s*fresh.svg/)
      await shot(p,'first-run')
      await p.locator('#confirm').click();await p.locator('#undo').waitFor()
      const after=readFileSync(t.page,'utf8')
      assert.match(after,/Hello there/);assert.doesNotMatch(after,/before.svg/)
      await p.locator('#undo').click();await p.locator('#undo').waitFor({state:'hidden'})
      assert.equal(readFileSync(t.page,'utf8'),html)
    }finally{await p?.close();await app?.stop();t.remove()}
  })
  await run('Strings',async()=>{
    const files=readdirSync('packages',{recursive:true}).filter(n=>!n.includes('locales/')&&/\.(m?js|css|html)$/.test(n))
    const hits=files.flatMap(n=>readFileSync('packages/'+n,'utf8').split('\n').filter(s=>/[\u4e00-\u9fff]/u.test(s)&&!s.includes('一-')).map(s=>[n,s.slice(0,80)]))
    assert.deepEqual(hits,[])
    return files.length
  })
  await run('Contrast',async()=>{
    const {p,u,f}=await demo(b)
    try{
      await f.locator('#title').click()
      await u.locator('[data-settings]').click()
      await u.locator('[data-theme]').selectOption('dark')
      await p.keyboard.press('Escape')
      await u.locator('[data-settings]').hover()
      const tip=u.locator('.tooltip')
      await tip.waitFor()
      assert.ok(await tip.evaluate(n=>{
        const c=getComputedStyle(n)
        const light=v=>v.match(/\d+/g).reduce((a,x,i)=>a+[.2126,.7152,.0722][i]*(+x/255)**2.2,0)+.05
        const r=light(c.color)/light(c.backgroundColor)
        return Math.max(r,1/r)>=4.5
      }),'Dark tooltip contrast')
      assert.ok(await u.locator('.right .palette button').first().evaluate(n=>n.clientHeight===n.clientWidth),'Circular chips')
      for(const [kind,bg] of [['light','white'],['dark','#12151a'],['pattern','repeating-linear-gradient(40deg,#454245,#876a4a 9px,#405566 14px)']]){
        await f.addStyleTag({content:`html,body{background:${bg}!important}`})
        await f.locator('#title').click();await p.keyboard.press('ArrowRight')
        await shot(p,'contrast-'+kind)
      }
    }finally{await p.close()}
  })
  for(const id of ['Settings','Pixels','Grid','Keys'])await run('Theme'+id,async()=>{
    const {p,u,f}=await demo(b)
    try{
      const gear=u.locator('[data-settings]')
      assert.equal(await gear.count(),1,'Settings button missing')
      await f.locator('#title').click();await p.keyboard.press('ArrowRight')
      if(id==='Keys'){
        await gear.focus();await p.keyboard.press('Enter')
        await p.keyboard.press('Tab')
        assert.equal(await u.locator('select:focus-visible').count(),1)
        await p.keyboard.press('Escape')
        assert.equal(await u.locator('[data-settings]:focus').count(),1);return
      }
      const choose=async(k,v)=>{
        const menu=u.locator(`[data-${k}]`)
        if(!await menu.isVisible())await gear.click()
        assert.equal(await menu.locator('option').count(),3)
        await menu.selectOption(v)
      }
      if(id==='Settings'){
        await choose('language','en');await choose('theme','dark')
        await p.reload();await gear.waitFor()
        assert.equal(await u.locator('[data-theme]').inputValue(),'dark')
        assert.equal(await u.locator('[data-language]').inputValue(),'en')
        await choose('theme','auto');await choose('language','auto')
        await p.emulateMedia({colorScheme:'dark'})
        await p.waitForTimeout(250)
        assert.equal(await u.locator('.app').getAttribute('data-mode'),'dark');return
      }
      if(id==='Pixels'){
        await p.evaluate(()=>{
          wysiwai.session.select([])
          const style=document.createElement('style')
          style.textContent='.minimap,.overlay,.tooltip,.toast,main output{visibility:hidden}'
          wysiwai.session.ui.root.append(style)
        })
        for(const scheme of ['light','dark']){
          await p.emulateMedia({colorScheme:scheme})
          for(const rule of ['','html{color-scheme:light dark}']){
            const style=await f.addStyleTag({content:rule+' body{background:white!important}@media(prefers-color-scheme:dark){body{background:navy!important}}'})
            const image=async theme=>{
              await choose('theme',theme);await p.keyboard.press('Escape');await p.mouse.move(2,2)
              await p.waitForTimeout(130)
              return u.locator('iframe[name=wysiwai-canvas]').screenshot({animations:'disabled'})
            }
            assert.ok((await image('light')).equals(await image('dark')),scheme+' '+rule)
            await style.evaluate(e=>e.remove())
          }
        }
        return '4 identical pairs'
      }
      for(const lang of ['zh-CN','en'])for(const theme of ['light','dark'])for(const width of [1280,1440,1920]){
        await p.setViewportSize({width,height:960})
        await choose('language',lang);await choose('theme',theme);await p.keyboard.press('Escape')
        await p.waitForTimeout(160)
        await shot(p,`grid-${lang}-${theme}-${width}`)
        const bad=await u.locator('header,header button,nav,nav button,.row > span').evaluateAll(ns=>ns.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>[n.textContent.slice(0,25),n.clientWidth,n.scrollWidth]))
        assert.deepEqual(bad,[])
        assert.ok(await p.evaluate(()=>wysiwai.session.draft.rows.length&&wysiwai.session.picked[0]?.id==='title'))
      }
    }finally{await p.close()}
  })
}
