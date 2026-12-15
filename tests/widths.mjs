import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {fixture,ready} from './local.mjs'
import {host} from '../packages/server/host.mjs'
import {shot} from './browser.mjs'
const read=file=>readFileSync(file,'utf8')
const site='<!doctype html><html><head><style>.a .b h2{font-size:31px}.a button{background-color:#123456}.b{padding:14px}@media(max-width:960px){.b{padding:11px}}@media(max-width:640px){.a .b h2{font-size:22px}}</style></head><body class="a"><article class="b"><h2>Winter</h2><button>Go</button></article><article class="b"><h2>Summer</h2><button>Stay</button></article><footer style="height:2400px">End</footer></body></html>'
export async function edit(e,width,selector,property,to){
  await e.evaluate(async({width,selector,property,to})=>{
    const {elementRow}=await import('/__wai/core/apply.js')
    if(wysiwai.session.viewport!==width)wysiwai.setViewport(width)
    const s=wysiwai.session,el=s.doc.querySelector(selector),n=s.nodes.get(el)
    s.pick(n)
    s.commit([elementRow(n,property,property,getComputedStyle(el).getPropertyValue(property),to)])
  },{width,selector,property,to})
}
const review=async p=>{
  await p.frameLocator('#editor').locator('#write').click()
  await p.locator('dialog[open]').waitFor()
  return p.locator('#review').innerText()
}
const save=async p=>{
  assert.ok(await p.locator('#confirm').isEnabled(),await p.locator('#review').innerText())
  const loaded=p.waitForEvent('framenavigated',f=>f.name()==='editor')
  await p.locator('#confirm').click()
  await loaded
  await p.frameLocator('#editor').locator('.layer').first().waitFor()
  await p.locator('#undo').waitFor()
}
async function undo(p){
  if(await p.locator('#receipt').isVisible())await p.locator('#receipt').click()
  const loaded=p.waitForEvent('framenavigated',f=>f.name()==='editor')
  await p.locator('#undo').click()
  await loaded
  await p.frameLocator('#editor').locator('.layer').first().waitFor()
  return p.frame({name:'editor'}).evaluate(()=>wysiwai.session.draft.rows.map(r=>[r.property,r.to]))
}
export async function widths(b,run){
  await run('WidthWords',async()=>{
    const {words,label,readable}=await import('../packages/server/client/locales/review.js')
    const row=property=>({property,label:'上'})
    assert.equal(label(words.zh,row('padding-top')),'上内距')
    assert.equal(label(words.zh,row('margin-left')),'左外距')
    assert.equal(label(words.en,row('padding-top')),'Top padding')
    assert.equal(readable('rgb(47, 93, 70)'),'#2f5d46')
    assert.equal(readable('22px'),'22px')
  })
  for(const id of ['Stack','Anchor','Reuse','Breakpoint','Combined','Mismatch','Undo','Merge','Sections','Disabled','Reasons','Counts','Changes'])await run('Width'+id,async()=>{
    const t=fixture(),path=t.root+'/showflat.css'
    const foreign='/* Site styles */\n'
    if(id==='Reuse')writeFileSync(path,foreign)
    let html=site
    if(id==='Mismatch')html=html.replace('</body>','<script>if(document.querySelector("link"))document.querySelector("h2").style.fontSize="9px"</script></body>')
    if(['Disabled','Reasons'].includes(id))html=html.replace('<h2>','<h2 style="font-size:20px">')
    writeFileSync(t.page,html)
    let app,p
    async function start(){
      app=await host(t.root,{data:t.data})
      const view=await ready(b,app.url)
      p=view.p
      return view
    }
    try{
      const {e,f}=await start(),url=f.url()
      const button=()=>edit(e,'wide','button','background-color','#c4572a')
      const tablet=()=>edit(e,'768','article','padding','29px')
      const phone=(frame=e,size='25px')=>edit(frame,'390','h2','font-size',size)
      if(['Undo','Merge','Sections'].includes(id)){
        await button()
        await edit(e,'wide','h2','font-size','33px')
        const preview=await review(p)
        if(id==='Sections')return assert.doesNotMatch(preview,/Cannot write|—/)
        await save(p)
        if(id==='Merge'){
          const frame=p.frame({name:'editor'})
          await edit(frame,'wide','button','background-color','#998877')
          await edit(frame,'wide','button','color','#ffeeaa')
          await p.waitForTimeout(400)
        }
        await p.close();await app.close();await start()
        const rows=await undo(p)
        assert.equal(read(t.page),html)
        assert.deepEqual(Object.fromEntries(rows),{'background-color':id==='Merge'?'#998877':'#c4572a','font-size':'33px',...id==='Merge'?{color:'#ffeeaa'}:{}})
        return rows
      }
      if(['Combined','Counts','Changes'].includes(id)){await button();await tablet()}
      if(id==='Stack')await edit(e,'wide','h2','font-size','38px')
      await phone()
      if(id==='Counts')return assert.match(await e.evaluate(()=>wysiwai.session.ui.change.innerText),/Changes 1.*Wide.*1.*Tablet.*1/i)
      if(id==='Changes'){
        const result=await e.evaluate(async()=> (await import('/__wai/canvas.js')).execute(wysiwai,{tool:'changes',args:{}}))
        return assert.deepEqual(result.items.map(r=>r.viewport).sort(),['390','768','wide'])
      }
      await f.evaluate(()=>scrollTo(0,270))
      const preview=await review(p)
      if(id==='Disabled'){
        assert.ok(await p.locator('#confirm').isDisabled())
        assert.doesNotMatch(preview,/Will write/)
        return assert.ok(await p.locator('#confirm').evaluate(el=>+getComputedStyle(el).opacity<.8))
      }
      if(id==='Reasons'){
        assert.doesNotMatch(preview,/inline|media query|page head/i)
        return assert.match(preview,/export/i)
      }
      if(id==='Combined'){
        assert.match(preview,/Wide[\s\S]*Tablet[\s\S]*11px[\s\S]*Phone[\s\S]*22px/)
        assert.deepEqual(await e.evaluate(()=>[wysiwai.session.viewport,wysiwai.session.units[0].el.textContent,wysiwai.session.doc.defaultView.scrollY]),['390','Winter',270])
        await shot(p,'e-combined')
      }
      await save(p)
      if(id==='Mismatch'){
        const message=await p.locator('output').innerText()
        assert.match(message,/not take effect|didn.t take effect/i)
        assert.doesNotMatch(message,/Wrote 1/)
        return message
      }
      const sheet=id==='Reuse'?t.root+'/showflat-1.css':path
      assert.match(read(t.page),/data-wysiwai="[\w-]+"/)
      assert.doesNotMatch(read(sheet),/nth-of-type/)
      const measures={}
      for(const width of [390,640,641,768,960,1200]){
        const q=await b.newPage({viewport:{width,height:840}})
        try{
          await q.goto(url)
          const values=await q.evaluate(()=>['h2','article','button','article+article h2','article+article button'].map((s,i)=>getComputedStyle(document.querySelector(s))[['fontSize','padding','backgroundColor','fontSize','backgroundColor'][i]]))
          measures[width]=values
          assert.deepEqual(values,[width<=640?'25px':id==='Stack'?'38px':'31px',id==='Combined'&&width>640&&width<=960?'29px':width<=960?'11px':'14px',id==='Combined'?'rgb(196, 87, 42)':'rgb(18, 52, 86)',width<=640?'22px':'31px','rgb(18, 52, 86)'])
        }finally{await q.close()}
      }
      if(['Combined','Reuse'].includes(id)){
        const before=[read(t.page),read(sheet)]
        await phone(p.frame({name:'editor'}),'27px')
        await review(p);await save(p)
        if(id==='Reuse')assert.equal(read(path),foreign)
        assert.equal(readdirSync(t.root).filter(n=>n.endsWith('.css')).length,id==='Reuse'?2:1)
        assert.equal(read(sheet).match(/font-size:/g)?.length,1)
        assert.match(read(sheet),/27px/)
        assert.deepEqual(await undo(p),[['font-size','27px']])
        assert.deepEqual([read(t.page),read(sheet)],before)
      }
      return measures
    }finally{await p?.close();await app?.close();t.remove()}
  })
}
