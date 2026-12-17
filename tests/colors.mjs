import {demo} from './examples.mjs'
import {shot} from './browser.mjs'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
// Runs in the page: solid colors behind text, and the contrast between any two of them.
const meter=`(()=>{
  const canvas=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  const rgba=c=>{canvas.clearRect(0,0,1,1);canvas.fillStyle=c;canvas.fillRect(0,0,1,1);return [...canvas.getImageData(0,0,1,1).data]}
  const light=c=>c.slice(0,3).reduce((a,x,i)=>a+[.2126,.7152,.0722][i]*(x/255<=.04045?x/255/12.92:((x/255+.055)/1.055)**2.4),.05)
  const over=(a,b)=>a.map((x,i)=>i===3?255:x*a[3]/255+b[i]*(1-a[3]/255))
  const behind=n=>{const all=[];for(;n;n=n.parentElement||n.getRootNode().host){const c=rgba(getComputedStyle(n).backgroundColor);if(c[3])all.push(c);if(c[3]===255)break}return all.reverse().reduce((b,c)=>over(c,b),[255,255,255,255])}
  const ratio=(a,b)=>{const [x,y]=[light(a),light(b)].sort((p,q)=>q-p);return x/y}
  return {rgba,ratio,behind,text:(n,part)=>ratio(over(rgba(getComputedStyle(n,part).color),behind(n)),behind(n))}
})()`
const weak=scope=>`(root=>{
  const m=${meter},bad=[]
  for(const n of root.querySelectorAll('*')){
    if(!n.checkVisibility({visibilityProperty:true,opacityProperty:true})||n.closest(':disabled,iframe,option,.palette'))continue
    const empty=n.matches('input[placeholder],textarea[placeholder]')&&!n.value
    if(!empty&&![...n.childNodes].some(c=>c.nodeType===3&&c.data.trim()))continue
    const r=m.text(n,empty?'::placeholder':undefined)
    if(r<4.5)bad.push([n.tagName,n.className,(n.placeholder||n.textContent).slice(0,24),+r.toFixed(2)])
  }
  return bad
})(${scope})`
export async function colors(b,run){
  await run('ColorCool',()=>{
    const cool=readdirSync('packages',{recursive:true}).filter(n=>/\.(css|html)$/.test(n)).flatMap(n=>{
      const found=readFileSync('packages/'+n,'utf8').match(/#[\da-f]{3,8}\b|rgb\([^)]*\)/gi)||[]
      return found.map(c=>{
        const v=c[0]==='#'?(c.length<6?[...c.slice(1,4)].map(x=>parseInt(x+x,16)):[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))):c.match(/\d+/g).slice(0,3).map(Number)
        return v[2]>v[0]+3&&v[2]>=v[1]?n+' '+c:''
      }).filter(Boolean)
    })
    assert.deepEqual(cool,[])
  })
  for(const mode of ['light','dark'])await run('Color'+mode,async()=>{
    const {p,u,f,errors}=await demo(b)
    try{
      await u.locator('[data-settings]').click();await u.locator('[data-theme]').selectOption(mode);await p.keyboard.press('Escape')
      await f.locator('#title').click();await p.keyboard.press('ArrowRight')
      const bad=[]
      for(const tab of await u.locator('.left nav button').all()){
        await tab.click();await p.waitForTimeout(80)
        bad.push(...await u.evaluate((n,s)=>eval(s)(n.shadowRoot),weak('').slice(0,-2)))
      }
      const swatch=u.locator('.swatches .swatch').first()
      await swatch.hover();await swatch.locator('[data-reason]').click()
      // A field without its own background falls back to the browser's cool gray at night.
      const fields=await u.locator('.reason-fields:visible textarea').evaluateAll((all,code)=>all.map(n=>eval(code).rgba(getComputedStyle(n).backgroundColor)),meter)
      assert.ok(fields.length);for(const [r,,blue] of fields)assert.ok(r>blue,'field '+[r,blue])
      await shot(p,'colors-'+mode)
      assert.deepEqual(bad,[])
      const marks=await u.evaluate((n,code)=>{
        const m=eval(code),one=n.shadowRoot.querySelector('.selected'),s=getComputedStyle(one)
        const probe=document.createElement('i');probe.className='band';n.shadowRoot.querySelector('.overlay').append(probe)
        const alpha=m.rgba(getComputedStyle(probe).backgroundColor)[3];probe.remove()
        return {line:s.outlineColor,paper:m.ratio(m.rgba(s.outlineColor),[255,255,255]),halo:s.boxShadow.includes('255, 255, 255'),alpha}
      },meter)
      // The outline sits on the visitor's page, so it looks the same in both modes.
      assert.equal(marks.line,'rgb(104, 63, 58)');assert.ok(marks.paper>=4.5);assert.ok(marks.halo);assert.ok(marks.alpha<90)
      assert.deepEqual(errors,[])
    }finally{await p.close()}
  })
  // The welcome and review screens with their script held back, so nothing moves while we look.
  await run('ColorWelcome',async()=>{
    const p=await b.newPage()
    try{
      await p.route('**/*',r=>r.request().isNavigationRequest()?r.fulfill({contentType:'text/html',body:readFileSync('packages/server/client/index.html','utf8')}):r.abort())
      for(const mode of ['light','dark']){
        await p.goto('http://lab.test/')
        await p.evaluate(mode=>{
          const $=s=>document.querySelector(s)
          document.documentElement.lang='zh-CN';document.body.dataset.mode=mode;$('main').hidden=false
          $('#target').placeholder='Folder or address';$('form button').textContent='Open';$('h3').textContent='Recent'
          $('main').append(Object.assign(document.createElement('button'),{textContent:'/work/site'}))
          $('h2').textContent='Review';$('#review').innerHTML='<strong>index.html</strong><p>One change</p>'
          $('#confirm').textContent='Write';$('#cancel').textContent='Cancel'
        },mode)
        assert.ok(await p.getByText('Recent').isVisible())
        await shot(p,'welcome-'+mode);assert.deepEqual(await p.evaluate(weak('document.body')),[])
        await p.locator('dialog').evaluate(n=>n.showModal())
        await shot(p,'review-'+mode);assert.deepEqual(await p.evaluate(weak('document.querySelector("dialog")')),[])
      }
    }finally{await p.close()}
  })
}
