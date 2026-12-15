import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {fixture,ready} from './local.mjs'
import {shot} from './browser.mjs'
import {host} from '../packages/server/host.mjs'
import {applyStatic} from '../packages/server/static.mjs'
import {fixture as markup} from './markup.mjs'
const page='<!doctype html><html><head><style>body{background:#F3EEE4;color:#3A1B0B;font:16px "Songti SC",serif;margin:48px}article{background:#fff9ee;padding:28px;border-radius:12px}h2{font-size:28px;margin:0 0 8px}p{font:18px Georgia,serif;margin:12px 0}small{display:inline-block;margin:4px;padding:4px 8px;border-radius:6px;background:#3A1B0B0E;font:13px "A long family name for editorial samples",Arial,sans-serif}footer{font:12px monospace;padding:16px}</style></head><body><article><h2>Winter menu</h2><p>Cocoa with toasted hazelnuts</p>'+
  Array.from({length:34},(_,i)=>'<small>Table '+(i+1)+'</small>').join('')+'</article><footer>OPEN DAILY · 08–18</footer></body></html>'
async function sample(b,fn){
  const t=fixture()
  let app,p
  try{
    writeFileSync(t.page,page)
    app=await host(t.root,{data:t.data})
    const view=await ready(b,app.url)
    p=view.p
    const {e,u}=view
    await u.locator('.intro-title button').click()
    const pick=()=>e.evaluate(()=>{
      const s=wysiwai.session
      s.pick(s.nodes.get(s.doc.querySelector('article')))
    })
    const wall=()=>u.locator('.left nav button').last().click()
    await pick()
    return await fn({...view,t,pick,wall})
  }finally{await p?.close();await app?.close();t.remove()}
}
export async function layout(b,run){
  for(const id of ['Resize','Tabs','Edges','Dots','Paper','Image','Fonts','FontWrite','Map','Tip','Dense','Wrap'])await run('Layout'+id,()=>sample(b,async({p,e,f,u,t,wall})=>{
    if(id==='Resize'){
      await wall()
      await p.setViewportSize({width:1024,height:900})
      await p.waitForTimeout(350)
      return assert.ok(await u.locator('.swatches').isVisible(),'Lost swatches after resize')
    }
    if(id==='Tabs'){
      await wall()
      for(const n of await u.locator('nav button[aria-pressed=true]').all()){
        const result=await n.evaluate(el=>[getComputedStyle(el).boxShadow,getComputedStyle(el).borderLeftWidth,getComputedStyle(el,'::after').height])
        assert.deepEqual(result,['none','0px','2px'])
      }
      return
    }
    if(id==='Edges'){
      const edges=await u.locator('.field .row').evaluateAll(rows=>rows.filter(n=>n.offsetWidth).map(row=>{
        const el=row.querySelector('.value:has(small) input')||row.querySelector('select,input:last-child')
        return el&&row.getBoundingClientRect().right-el.getBoundingClientRect().right
      }).filter(x=>x!==null))
      assert.ok(edges.length>=5&&edges.every(x=>Math.abs(x)<1),JSON.stringify(edges))
      return edges
    }
    if(id==='Dots'){
      const d=await u.locator('.field .palette').first().evaluate(el=>{
        const a=el.firstChild.getBoundingClientRect(),b=el.previousSibling.querySelector('.value').getBoundingClientRect()
        return [a.x-b.x,a.y-b.bottom]
      })
      assert.deepEqual(d,[0,8]);return d
    }
    if(id==='Paper'){
      await wall()
      const dots=await u.locator('.field .palette button').evaluateAll(ns=>ns.map(n=>[n.title,n.style.backgroundColor]))
      assert.ok(dots.some(([name,v])=>name.includes('Page background')&&v==='rgb(243, 238, 228)'),JSON.stringify(dots))
      assert.ok(!dots.some(([,v])=>v==='rgb(0, 0, 0)'))
      const text=await u.locator('[data-kind=Color]').innerText()
      assert.match(text,/Page background/);assert.match(text,/#F3EEE4/);assert.doesNotMatch(text,/#000000/)
      return dots.slice(0,4)
    }
    if(id==='Image'){
      const dx=await u.locator('.add-image button').evaluate(n=>n.getBoundingClientRect().left-n.closest('details').querySelector('summary').getBoundingClientRect().left)
      return assert.equal(dx,0)
    }
    if(id==='Fonts'||id==='FontWrite'){
      const menu=u.locator('.right .field select[aria-label=Font]')
      await menu.focus()
      if(id==='Fonts'){
        const values=await menu.locator('option').evaluateAll(ns=>ns.map(n=>n.value))
        for(const k of ['Georgia','Arial','monospace','system-ui','serif','sans-serif'])assert.ok(values.includes(k),k+' missing '+JSON.stringify(values))
        await u.locator('[data-settings]').click()
        await u.locator('[data-language]').selectOption('zh-CN')
        await p.keyboard.press('Escape')
        const fonts=u.locator('.right .field select').first()
        await fonts.focus()
        const names=await fonts.innerText()
        for(const k of ['宋体','黑体','楷体'])assert.ok(names.includes(k),names)
        await fonts.selectOption('system-ui')
        assert.equal(await f.locator('article').evaluate(n=>getComputedStyle(n).fontFamily),'system-ui')
        return values
      }
      await e.evaluate(async()=>{
        const s=wysiwai.session,{elementRow}=await import('/__wai/core/apply.js')
        s.commit([elementRow(s.units[0],'font-family','Font','serif','"Songti SC", monospace')])
      })
      await u.locator('#write').click()
      await p.locator('dialog[open]').waitFor()
      assert.ok(await p.locator('#confirm').isEnabled(),await p.locator('#review').innerText())
      await p.locator('#confirm').click()
      await p.locator('#undo').waitFor()
      assert.match(readFileSync(t.page,'utf8'),/monospace.*?>.*Winter/)
      assert.equal(await p.frame({name:'wysiwai-canvas'}).locator('article').evaluate(n=>getComputedStyle(n).fontFamily),'"Songti SC", monospace')
      return
    }
    if(id==='Map'){
      assert.ok(await u.locator('.map-image').isHidden(),'Short page has a thumbnail')
      assert.ok(await u.locator('.map-tools').isVisible())
      const covered=await e.evaluate(()=>{
        const {ui}=wysiwai.session
        return ui.frame.getBoundingClientRect().bottom-ui.root.querySelector('.map-tools').getBoundingClientRect().top
      })
      assert.ok(covered<=0,'Zoom controls overlap by '+covered)
      await e.evaluate(()=>wysiwai.session.ui.nav.change(2))
      assert.ok(await u.locator('.map-image').isVisible());return
    }
    if(id==='Tip'){
      for(const sel of ['[data-settings]','[data-more]']){
        const button=u.locator(sel)
        await button.hover();await button.click()
        await button.evaluate(el=>el.dispatchEvent(new PointerEvent('pointerover',{bubbles:true})))
        assert.ok(await u.locator('.tooltip').isHidden(),sel)
        await p.keyboard.press('Escape')
      }
      return
    }
    await wall()
    if(id==='Dense'){
      for(const kind of ['Size','Space']){
        const rows=await u.locator('[data-kind='+kind+'] .swatch').evaluateAll(ns=>ns.map(n=>n.offsetTop))
        assert.ok(new Set(rows).size<rows.length,kind+' '+rows)
        const y=await u.locator('[data-kind='+kind+'] .sample-label').evaluateAll(ns=>ns.map(n=>n.getBoundingClientRect().y))
        assert.ok(Math.abs(y[0]-y[1])<1,kind+' labels '+y)
      }
      return
    }
    const lines=await u.locator('.sample-label').evaluateAll(ns=>ns.map(n=>{
      const range=new Range()
      range.selectNodeContents(n.firstChild)
      return [n.textContent,n.closest('[data-kind]').dataset.kind,range.getClientRects().length,n.lastChild.clientHeight,parseFloat(getComputedStyle(n.lastChild).lineHeight),n.scrollWidth-n.clientWidth]
    }))
    assert.ok(lines.some(([s])=>s.includes('#3A1B0B0E')))
    assert.deepEqual(lines.filter(([,k,n,h,l,dx])=>k==='Color'&&n>1||h>l+1||dx>1),[])
    return lines.slice(0,5)
  }))
  await run('LayoutFontSyntax',()=>markup('<p id="x">Type</p>',(root,read,options)=>{
    for(const to of ['"Songti SC", serif','Noto Sans CJK SC, sans-serif','楷体','monospace','system-ui','a; color:red','a{','url(x)','"a" b','inherit, serif','123abc','a,,b','a/*x*/','"abc']){
      const plan={tag:'p',rules:{},values:{'font-family':to}}
      const {manual}=applyStatic(root,'index.html',{viewport:'wide',variant:'default',elements:[{selector:'#x',property:'font-family',to,plan}]},{...options,dry:true})
      assert.equal(manual.length,['"Songti SC", serif','Noto Sans CJK SC, sans-serif','楷体','monospace','system-ui'].includes(to)?0:1,to)
    }
  }))
  await run('LayoutGrid',()=>sample(b,async({p,u,wall,pick})=>{
    const gear=u.locator('[data-settings]')
    const errors=[]
    for(const language of ['en','zh-CN'])for(const theme of ['light','dark'])for(const width of [1440,1280,1024]){
      const id='e-'+language+'-'+theme+'-'+width
      await p.setViewportSize({width,height:900})
      await gear.click()
      await u.locator('[data-language]').selectOption(language)
      await u.locator('[data-theme]').selectOption(theme)
      await p.keyboard.press('Escape')
      await pick();await wall()
      await p.mouse.move(0,0)
      await p.waitForTimeout(260)
      await u.locator('.swatches').waitFor({timeout:1500})
      await shot(p,id)
      const bad=await u.locator('header,nav,nav button,.row,.sample-label,.swatches,.field').evaluateAll(ns=>ns.filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+1).map(n=>[n.className,n.clientWidth,n.scrollWidth]))
      if(bad.length)errors.push([id,bad])
    }
    assert.deepEqual(errors,[])
    return '12 screenshots'
  }))
}
