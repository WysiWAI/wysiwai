import {fixture,ready} from './local.mjs'
import {shot} from './browser.mjs'
import {host} from '../packages/server/host.mjs'
import {readFileSync,writeFileSync,mkdirSync,readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
export async function finish(b,run){
  for(const flag of ['--help','-h','--version'])await run('CLI'+flag,()=>{
    const out=execFileSync(process.execPath,['packages/server/cli.mjs',flag],{encoding:'utf8',env:{...process.env,LANG:'en'}})
    assert.match(out,flag==='--version'?new RegExp('^'+JSON.parse(readFileSync('package.json','utf8')).version.replaceAll('.','\\.')+'\\s*$'):/showflat mcp/)
  })
  for(const id of ['Simple','Unique','Tag','Class','Style','Mobile','Tablet','Review','Clear','Geometry'])await run('Save'+id,async()=>{
    const t=fixture(),file=t.root+'/css/a.css'
    const css=(id==='Class'?'.buy':['Style','Unique'].includes(id)?'#buy':'button')+'{background:#5b3726;font-size:13px'+(id==='Review'?'!important':'')+'}'+(id==='Tablet'?'@media (min-width:601px) and (max-width:900px){#buy{background-color:#000;font-size:14px}}':'')
    const html=('<!doctype html><html><head>'+(id==='Style'?`<style>${css}</style>`:'<link rel="stylesheet" href="css/a.css">')+'</head><body><button class="buy" id="buy" style="padding:8px">Buy</button><button class="buy" id="other">Sell</button></body></html>').replace('id="buy"',id==='Simple'?'':'id="buy"')
    mkdirSync(t.root+'/css');writeFileSync(file,css);writeFileSync(t.page,html)
    const width=id==='Mobile'?390:id==='Tablet'?768:1100
    let app,p,q
    try{
      app=await host(t.root,{data:t.data})
      const v=await ready(b,app.url);p=v.p
      if(width<1000){await v.e.evaluate(w=>wysiwai.setViewport(String(w)),width);await v.e.waitForFunction(w=>wysiwai.session.viewport===String(w),width)}
      const other=await v.f.locator('#other').evaluate(el=>getComputedStyle(el).fontSize)
      await v.e.evaluate(async id=>{
        const s=wysiwai.session,{elementRow}=await import('/__wai/core/apply.js')
        const n=s.nodes.get(s.doc.querySelector('button'))
        const props=id==='Geometry'?{x:'4px',y:'-3px',width:'123px',height:'48px','font-weight':'700','line-height':'20px','letter-spacing':'2px','border-radius':'8px',opacity:'0.7','border-width':'4px',order:'2'}:{'background-color':'#c4572a','font-size':'17px'}
        if(id==='Clear'){delete props['background-color'];delete props['font-size'];props['text.0']='Paid'}
        if(id==='Review')Object.assign(props,{annotation:'Keep me',title:'manual'})
        s.commit(Object.entries(props).map(([k,to])=>elementRow(n,k,k,k==='text.0'?'Buy':s.doc.defaultView.getComputedStyle(n.el).getPropertyValue(k),to)))
      },id)
      const measure=f=>f.locator('button').first().evaluate(el=>{
        const c=getComputedStyle(el),r=el.getBoundingClientRect()
        return [c.backgroundColor,c.fontSize,c.padding,c.fontWeight,c.lineHeight,c.letterSpacing,c.borderRadius,c.borderWidth,c.opacity,c.order,r.x,r.y,r.width,r.height]
      })
      const expected=await measure(v.f),url=v.f.url()
      await p.frameLocator('#editor').locator('#write').click();await p.locator('dialog[open]').waitFor()
      const preview=await p.locator('dialog').innerText()
      if(id==='Review'){
        assert.match(preview,/Will write/);assert.match(preview,/Cannot write/);assert.match(preview,/important/);assert.match(preview,/1 note/);assert.doesNotMatch(preview,/background-color/)
        await shot(p,'d-review')
      }
      if(id==='Mobile')assert.match(preview,/New.*\.css/)
      assert.equal(await p.locator('#confirm').isEnabled(),true,preview)
      await p.locator('#confirm').click();await p.locator('#undo').waitFor()
      if(id==='Review'){
        assert.match(await p.locator('output').innerText(),/1.*2/)
        await p.locator('#details').click();await p.locator('#export-rest').waitFor();await p.keyboard.press('Escape')
      }
      if(id==='Clear'||id==='Review'){
        await p.reload();await p.frameLocator('#editor').locator('.layer').first().waitFor()
        assert.deepEqual(await p.frame({name:'editor'}).evaluate(()=>wysiwai.session.draft.rows.map(r=>r.property)),id==='Clear'?[]:['font-size','annotation','title'])
        await p.frameLocator('#editor').locator('#write').click();await p.locator('dialog[open]').waitFor();assert.ok(await p.locator('#confirm').isDisabled());await p.keyboard.press('Escape')
      }else{
        q=await b.newPage({viewport:{width,height:850}});await q.goto(url)
        assert.deepEqual(await measure(q),expected)
        assert.equal(await q.locator('#other').evaluate(el=>getComputedStyle(el).fontSize),other)
        if(width<1000){await q.setViewportSize({width:1200,height:850});assert.equal((await measure(q))[1],'13px')}
        if(id==='Tablet'||id==='Unique')assert.match(readFileSync(file,'utf8'),/17px/)
        if(id==='Style')assert.match(readFileSync(t.page,'utf8'),/<style>[^<]*#c4572a/i)
      }
      if(await p.locator('#receipt').isVisible())await p.locator('#receipt').click()
      await p.locator('#undo').click();await p.locator('#undo').waitFor({state:'hidden'})
      assert.equal(readFileSync(file,'utf8'),css);assert.equal(readFileSync(t.page,'utf8'),html)
      assert.deepEqual(readdirSync(t.root).filter(n=>n.endsWith('.css')),[])
      return expected
    }finally{await q?.close();await p?.close();await app?.close();t.remove()}
  })
}
