import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,readdirSync} from 'node:fs'
import {host} from '../packages/server/host.mjs'
import {fixture,ready,svg} from './local.mjs'

export const sheet=`<!doctype html><html><head><meta charset="utf-8"><style>
:root{--color-brand:#345678;--fs-title:1.5rem}
body{margin:44px;font:16px/24px sans-serif}
h1,p,button{width:260px;margin:0 0 24px}
h1{font:var(--fs-title)/34px sans-serif;color:var(--color-brand)}
#box{position:absolute;left:480px;top:70px;background:#fdb;padding:12px;width:180px;height:100px;border-radius:12px}
#scale{transform:scale(.75);transform-origin:0 0}
#inner{width:240px;height:80px;background:lightblue}
#row{display:flex;width:420px}#row p{flex:1}
#plain{line-height:normal}
#cap{min-width:45%;max-width:60%}
#other{position:absolute;left:730px;top:70px;width:120px;color:var(--color-brand)}
</style></head><body>
<h1 id="hero">Two<br>lines</h1>
<p id="source">
  Original
  paragraph
</p>
<button id="wrap"><span>Continue</span></button>
<div id="scale"><p id="inner">Scaled</p></div>
<div id="row"><p id="left">Short</p><p id="right">Long</p></div>
<p id="cap">Minimum</p><p id="plain">Plain</p>
<p id="box">Box</p><p id="other">Unchanged</p>
</body></html>`

export async function exercise(b,fn,html=sheet){
  const t=fixture()
  writeFileSync(t.page,html)
  const app=await host(t.root,{data:t.data})
  let view
  try{
    view=await ready(b,app.url)
    const {p,e,f,u}=view
    p.setDefaultTimeout(3500)
    const errors=[]
    p.on('pageerror',err=>errors.push(err.message))
    p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
    const pick=async id=>{
      await f.locator('#'+id).click({position:{x:10,y:10}})
      assert.equal(await e.evaluate(()=>wysiwai.session.picked[0]?.id),id)
    }
    const field=label=>u.locator('[aria-label="'+label+'"]:is(input,textarea)')
    const fill=async(label,value)=>{
      const input=field(label)
      await input.fill(String(value))
      await input.press('Enter')
    }
    const measure=id=>f.locator('#'+id).evaluate(el=>{
      const {x,y,width,height}=el.getBoundingClientRect()
      return {x,y,width,height,text:el.innerText,color:getComputedStyle(el).color}
    })
    const rows=()=>e.evaluate(()=>wysiwai.session.draft.rows.map(r=>[r.selector,r.property,r.to]))
    const change=async(id,value)=>{
      await f.locator('#'+id).dblclick({position:{x:10,y:10}})
      const editor=u.locator('[data-inline]')
      await editor.fill(value)
      await editor.press('Enter')
    }
    const result=await fn({...view,t,app,rows,pick,field,fill,measure,change,errors})
    assert.deepEqual(errors,[])
    return result
  }finally{await view?.p.close();await app.close();t.remove()}
}

export const random=seed=>n=>{
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  return Math.floor(seed/4294967296*n)
}

export async function sequences(b,run){
  const test=(name,fn)=>run(name,()=>exercise(b,fn))
  for(const seed of [82,156,391])await test('Walk'+seed,v=>walk(v,seed))
  await test('ChainSurface',async({pick,fill,field})=>{
    await pick('box')
    for(const [key,value] of [['Radius',0],['Fill','transparent']]){
      await field(key).evaluate(el=>el.closest('details').open=true)
      await fill(key,value)
      assert.equal(await field(key).count(),1)
    }
  })
  await run('ChainPhoto',()=>exercise(b,async({pick,u,p,f,e,measure})=>{
    await pick('photo')
    const before=await measure('photo')
    const file={name:'new.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg.replace('blue','red'))}
    await u.locator('.image-tools input[type=file]').setInputFiles(file)
    await f.locator('#photo[src^="blob:"]').waitFor()
    await f.locator('#photo').evaluate(n=>n.decode())
    assert.deepEqual(await measure('photo'),before)
    await f.locator('#photo').dblclick()
    await u.locator('.crop').hover()
    await p.mouse.wheel(0,-100)
    await p.keyboard.press('Enter')
    await e.evaluate(()=>{
      wysiwai.session.history('undo')
      wysiwai.session.history('undo')
    })
    const thumb=u.locator('.image-tools img')
    await thumb.evaluate(n=>n.decode())
    assert.match(await thumb.getAttribute('src'),/before.svg$/)
  },sheet.replace('<div id="scale">','<div id="scale"><img id="photo" width="100" height="100" src="before.svg">')))
  await test('ChainTimerTabs',async({p,pick,f,u})=>{
    await pick('box')
    await u.getByRole('button',{name:'Versions',exact:true}).click()
    await u.locator('header [aria-label=Changes]').click()
    await f.evaluate(()=>document.querySelector('#other').firstChild.data='Tick')
    await p.waitForTimeout(350)
    assert.deepEqual(await u.locator('nav button[aria-pressed=true]').allTextContents(),['Versions','Changes · 0'])
  })
  await test('ChainTooSmall',async({pick,fill,measure,u,e,p})=>{
    await pick('box')
    await fill('W',10)
    const width=(await measure('box')).width
    const message=await u.locator('.toast').innerText()
    assert.ok(width===10||message.includes('limits this size'))
    if(width!==10){
      await e.locator('#write').click()
      await p.locator('dialog[open]').waitFor()
      assert.ok(await p.locator('#confirm').isDisabled())
    }
  })
  await test('ChainParallel',async({pick,p,fill,app,t})=>{
    const other=await ready(b,app.url)
    try{
      await pick('plain')
      await fill('Content','First writer')
      await p.waitForTimeout(350)
      await other.f.locator('#box').click()
      await other.u.locator('[aria-label=Content]').fill('Second writer')
      await other.p.keyboard.press('Enter')
      await p.waitForTimeout(450)
      const saved=readdirSync(t.data,{recursive:true,withFileTypes:true})
        .filter(d=>d.isFile()).map(d=>readFileSync(d.parentPath+'/'+d.name,'utf8')).join('')
      assert.ok(saved.includes('Second writer'))
      assert.ok(saved.includes('First writer'))
      assert.match(await other.p.locator('output').innerText(),/backed up/)
    }finally{await other.p.close()}
  })
  await test('ChainCache',async({app,change,p})=>{
    const second=await ready(b,app.url)
    try{
      await change('hero','My new title')
      await p.waitForTimeout(400)
      await second.f.locator('#plain').click()
      await second.p.waitForTimeout(400)
      await p.reload()
      const editor=p.frameLocator('#editor')
      await editor.locator('.layer').first().waitFor()
      assert.equal(await editor.frameLocator('[name=wysiwai-canvas]').locator('#hero').innerText(),'My new title')
    }finally{await second.p.close()}
  })
  await test('ChainOtherAxis',async({pick,fill,measure})=>{
    await pick('box')
    const before=await measure('box')
    await fill('W',250)
    assert.equal((await measure('box')).height,before.height)
  })
  await test('ChainEmphasis',async({f,u})=>{
    await f.locator('#hero').evaluate(n=>n.innerHTML='First<br><em>Second</em>')
    await f.locator('#hero em').dblclick()
    assert.equal(await u.locator('[data-inline]').inputValue(),'Second')
  })
  await test('ChainMixed',async({pick,e,u,measure})=>{
    await pick('box')
    await e.evaluate(()=>{const s=wysiwai.session;s.pick(s.byId.get('#plain'),true)})
    const before=await measure('box')
    await u.locator('.coords label').filter({hasText:'W'}).locator('span').click()
    assert.deepEqual(await measure('box'),before)
  })
  await test('ChainGroupUndo',async({e})=>{
    const state=await e.evaluate(()=>{
      const s=wysiwai.session
      const tree=()=>JSON.stringify(s.roots.map(function collect(n){return [n.id||n.el.id,n.children.map(collect)]}))
      const initial=tree()
      s.select([s.byId.get('#left'),s.byId.get('#plain')])
      s.group()
      s.history('undo')
      return [initial,tree()]
    })
    assert.equal(state[0],state[1])
  })
  await test('ChainChunks',async({e})=>{
    const result=await e.evaluate(async()=>{
      const {execute}=await import('/__wai/canvas.js')
      const s=wysiwai.session
      const el=s.doc.getElementById('plain')
      el.textContent='a'.repeat(399)+'🌍🌎'
      wysiwai.refresh()
      s.pick(s.byId.get('#plain'))
      const ret=await execute(wysiwai,{tool:'selection',args:{}})
      s.reasons.write({type:'page'},{why:'a'.repeat(599)+'🌍'})
      return [ret.items[0].text.isWellFormed(),s.reasons.list()[0].why.isWellFormed()]
    })
    assert.deepEqual(result,[true,true])
  })
  await test('ChainPre',async({f,e,change,measure})=>{
    await f.locator('#plain').evaluate(el=>el.style.whiteSpace='pre-line')
    await e.evaluate(()=>wysiwai.refresh())
    await change('plain','New\nline')
    assert.equal((await measure('plain')).text,'New\nline')
  })
  await test('ChainClampHeight',async({pick,f,fill,measure})=>{
    await f.locator('#box').evaluate(el=>el.style.maxHeight='105px')
    await pick('box')
    await fill('H',150)
    assert.equal((await measure('box')).height,150)
  })
  await test('ChainTranslate',async({f,p,pick,measure})=>{
    await f.locator('#box').evaluate(el=>el.style.translate='calc(20% + 3px) 2px')
    await pick('box')
    const start=await measure('box')
    await p.keyboard.press('ArrowRight')
    assert.equal((await measure('box')).x,start.x+1)
  })
  await test('ChainScrub',async({p,f,u,pick,measure})=>{
    await pick('box')
    const handle=u.locator('.coords label').filter({hasText:'W'}).locator('span')
    await handle.waitFor()
    const grip=await handle.boundingBox()
    await p.mouse.move(grip.x+10,grip.y+10)
    await p.mouse.down()
    await p.mouse.move(grip.x+45,grip.y+10,{steps:4})
    const moved=await measure('box')
    await f.evaluate(()=>document.querySelector('#other').firstChild.data='Tick')
    await p.waitForTimeout(300)
    const held=await measure('box')
    await p.mouse.up()
    assert.deepEqual(held,moved)
    assert.deepEqual(await measure('box'),moved)
  })
  await test('ChainText',async({pick,fill,rows,e,p,t})=>{
    await pick('source')
    await fill('Content','First')
    await fill('Content','Final')
    assert.deepEqual(await rows(),[['#source','text.lines','Final']])
    await e.locator('#write').click()
    await p.locator('dialog[open]').waitFor()
    await p.locator('#confirm').click()
    await p.locator('#undo').waitFor()
    assert.match(readFileSync(t.page,'utf8'),/Final/)
  })
  await test('ChainBlank',async({change,field,fill,measure})=>{
    await change('hero','')
    assert.equal(await field('Content').count(),1)
    await fill('Content','Back')
    assert.equal((await measure('hero')).text,'Back')
  })
  await test('ChainNested',async({change,f,p,e,t})=>{
    await change('wrap','Checkout')
    assert.equal(await f.locator('#wrap span').innerText(),'Checkout')
    await e.locator('#write').click()
    await p.locator('dialog[open]').waitFor()
    await p.locator('#confirm').click()
    await p.locator('#undo').waitFor()
    assert.match(readFileSync(t.page,'utf8'),/<span>Checkout<\/span>/)
  })
  await test('ChainInput',async({pick,field,f,p,measure})=>{
    await pick('plain')
    const input=field('Content')
    await input.fill('Still typing')
    await f.evaluate(()=>document.querySelector('#other').firstChild.data='Tick')
    await p.waitForTimeout(350)
    assert.ok(await input.evaluate(i=>i.matches(':focus')))
    await input.press('Enter')
    assert.equal((await measure('plain')).text,'Still typing')
  })
  await test('ChainScale',async({pick,measure,fill,p})=>{
    await pick('inner')
    const r=await measure('inner')
    await fill('W',210)
    assert.equal((await measure('inner')).width,210)
    await p.keyboard.press('Shift+ArrowRight')
    assert.equal((await measure('inner')).x,r.x+10)
  })
  await test('ChainFlex',async({pick,fill,measure})=>{
    await pick('left')
    await fill('W',500)
    assert.equal((await measure('left')).width,500)
  })
  await test('ChainCap',async({pick,fill,measure})=>{
    await pick('cap')
    await fill('W',210)
    assert.equal((await measure('cap')).width,210)
  })
  await test('ChainZero',async({pick,fill,f})=>{
    await pick('plain')
    await fill('Line height',0)
    assert.equal(await f.locator('#plain').evaluate(n=>getComputedStyle(n).lineHeight),'0px')
  })
  await test('ChainHistory',async({p,pick,rows,u})=>{
    await pick('plain')
    await p.keyboard.press('ArrowRight')
    for(const vp of ['390','768','wide'])await u.locator('[data-vp="'+vp+'"]').click()
    assert.equal((await rows()).length,1)
    await p.keyboard.press('Control+z')
    assert.deepEqual(await rows(),[])
    await p.keyboard.press('Control+Shift+z')
    assert.equal((await rows()).length,1)
  })
  await test('ChainReset',async({e,u,p,rows,pick})=>{
    await pick('plain')
    await p.keyboard.press('ArrowRight')
    await p.keyboard.press('Control+z')
    await e.evaluate(()=>{
      wysiwai.setViewport('390')
      const s=wysiwai.session
      s.pick(s.byId.get('#plain'))
    })
    await p.keyboard.press('ArrowRight')
    await e.evaluate(()=>wysiwai.setViewport('wide'))
    await e.evaluate(()=>wysiwai.session.clear())
    await u.locator('.prompt .primary').click()
    const count=()=>e.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json).otherViews.length)
    assert.equal(await count(),0)
    await p.keyboard.press('Control+z')
    assert.equal(await count(),1)
    assert.deepEqual(await rows(),[])
    await p.keyboard.press('Control+Shift+z')
    assert.equal(await count(),0)
  })
  await test('ChainGroup',async({e})=>{
    const result=await e.evaluate(()=>{
      const s=wysiwai.session
      const ids=()=>[...s.byId.keys()].filter(k=>k.startsWith('next:'))
      const before=ids()
      const id=before.find(k=>s.byId.get(k).members.length>1)
      s.pick(s.byId.get(id))
      s.ungroup()
      const split=!ids().includes(id)
      s.history('undo')
      return {id,split,back:ids().includes(id)}
    })
    assert.ok(result.id&&result.split&&result.back,JSON.stringify(result))
  })
  await test('ChainEmoji',async({change,e})=>{
    await change('plain','abcdefghijklmno🌍 hi')
    const name=await e.evaluate(()=>wysiwai.session.picked.length&&wysiwai.session.units[0].name)
    assert.ok(name.isWellFormed(),JSON.stringify(name))
  })
  await test('ChainRefreshSlow',async({p,pick,fill})=>{
    // The first save answers slowly, so later drafts queue behind it when the page reloads,
    // and the request sent on the way out is lost; the next load must still send them.
    let first=true
    await p.route(u=>new URL(u).pathname==='/cache',async r=>{
      const res=await r.fetch()
      if(first){first=false;await new Promise(z=>setTimeout(z,4000))}
      await r.fulfill({response:res}).catch(()=>{})
    })
    await pick('plain')
    await fill('Content','First')
    await fill('Content','Saved')
    await new Promise(z=>setTimeout(z,400))
    await p.evaluate(()=>{const send=fetch;window.fetch=(u,o)=>u==='/cache'?Promise.reject(Error('lost')):send(u,o)})
    await p.reload()
    const canvas=p.frameLocator('#editor').frameLocator('[name=wysiwai-canvas]')
    await p.frameLocator('#editor').locator('.layer').first().waitFor()
    assert.equal(await canvas.locator('#plain').innerText(),'Saved')
  })
  await test('ChainRefreshInFlight',async({p,pick,fill})=>{
    // A save already on its way is cut off by the reload and never reaches the server.
    await pick('plain')
    await new Promise(z=>setTimeout(z,400))
    let release
    const gate=new Promise(z=>release=z)
    let held=false
    await p.route(u=>new URL(u).pathname==='/cache',async r=>{
      if(held)return r.continue()
      held=true
      await gate
      await r.abort().catch(()=>{})
    })
    await fill('Content','Saved')
    await new Promise(z=>setTimeout(z,400))
    await p.evaluate(()=>{const send=fetch;window.fetch=(u,o)=>u==='/cache'?Promise.reject(Error('lost')):send(u,o)})
    const reload=p.reload()
    await new Promise(z=>setTimeout(z,50))
    release()
    await reload
    await p.unrouteAll({behavior:'ignoreErrors'})
    const canvas=p.frameLocator('#editor').frameLocator('[name=wysiwai-canvas]')
    await p.frameLocator('#editor').locator('.layer').first().waitFor()
    assert.equal(await canvas.locator('#plain').innerText(),'Saved')
  })
  await test('ChainRefreshUnsent',async({p,e,pick,fill})=>{
    // The edit is saved in the editor, which has not handed it to the shell when the reload begins.
    await pick('plain')
    await new Promise(z=>setTimeout(z,400))
    await e.evaluate(()=>{for(let i=setInterval(()=>{},1e6);i>0;i--)clearInterval(i);window.queueMicrotask=()=>{}})
    await fill('Content','Saved')
    await new Promise(z=>setTimeout(z,400))
    await p.reload()
    const canvas=p.frameLocator('#editor').frameLocator('[name=wysiwai-canvas]')
    await p.frameLocator('#editor').locator('.layer').first().waitFor()
    assert.equal(await canvas.locator('#plain').innerText(),'Saved')
  })
  await test('ChainRefresh',async({p,e,pick,fill})=>{
    // Each page notes where the draft stood as it left; read back only if the draft goes missing.
    await p.evaluate(()=>addEventListener('pagehide',()=>{sessionStorage.seen=JSON.stringify({kept:!!sessionStorage.unsentDraft})}))
    await e.evaluate(()=>addEventListener('pagehide',()=>{sessionStorage.seen=JSON.stringify({kept:!!sessionStorage.getItem('wysiwai-unsent'),stored:Object.values(localStorage).some(v=>v.includes('Saved'))})}))
    await pick('plain')
    await fill('Content','Saved')
    await p.reload()
    const canvas=p.frameLocator('#editor').frameLocator('[name=wysiwai-canvas]')
    await p.frameLocator('#editor').locator('.layer').first().waitFor()
    const text=await canvas.locator('#plain').innerText()
    const where=async()=>JSON.stringify({
      shell:await p.evaluate(()=>sessionStorage.seen),
      editor:await p.frameLocator('#editor').locator('body').evaluate(()=>sessionStorage.seen),
      server:await p.evaluate(async()=>JSON.stringify((await (await fetch('/info',{method:'POST',headers:{'x-showflat':sessionStorage.keyValue},body:'null'})).json()).cache?.store||{}).includes('Saved'))})
    assert.equal(text,'Saved',text==='Saved'?'':await where().catch(err=>err.message))
  })

}

export async function walk(v,seed,count=12,more={}){
  const {p,e,f,u,errors,pick,change,fill,rows,measure}=v
  const next=random(seed)
  const trace=[]
  const panel=async(label,value)=>{
    await pick('box')
    await fill(label,value)
  }
  const actions={
    pick:()=>pick('plain'),
    text:()=>change('source','Word '+next(60)+' 🌍'),
    lines:()=>change('hero','Day '+next(60)+'\nNight'),
    right:async()=>{await pick('box');await p.keyboard.press('ArrowRight')},
    width:()=>panel('W',160+next(50)),
    height:()=>panel('H',90+next(28)),
    color:()=>panel('Color',['#773322','#446677'][next(2)]),
    size:()=>panel('Font size',14+next(8)),
    move:()=>panel('X',next(24)),
    undo:()=>e.evaluate(()=>wysiwai.session.history('undo')),
    redo:()=>e.evaluate(()=>wysiwai.session.history('redo')),
    preview:async()=>{
      const button=u.locator('header [aria-label=Preview]')
      await button.click()
      await button.click()
    },
    viewport:async()=>{
      const before=await rows()
      for(const vp of ['390','768','wide'])await u.locator('[data-vp="'+vp+'"]').click()
      assert.deepEqual(await rows(),before)
    },
    ...more
  }
  const list=Object.keys(actions)
  const stable=await measure('other')
  const snapshot=()=>f.evaluate(()=>[...document.querySelectorAll('#hero,#box,#source,#plain,#inner,#other')].map(n=>{
    const r=n.getBoundingClientRect(),s=getComputedStyle(n)
    return [n.id,n.innerHTML,n.getAttribute('style'),r.x,r.y,r.width,r.height,s.color,s.fontSize]
  }))
  const start=await snapshot()
  for(let i=0;i<count;i++){
    const name=list[next(list.length)]
    trace.push(name)
    try{
      await actions[name]()
      if(v.settle)await v.settle(snapshot)
      const check=await e.evaluate(async()=>{
        const s=wysiwai.session,doc=JSON.parse((await wysiwai.exportChanges()).json)
        const a=s.picked[0]?.getBoundingClientRect()
        const frame=s.ui.frame.getBoundingClientRect(),scale=frame.width/s.doc.defaultView.innerWidth
        const box=s.ui.overlay.querySelector('.selected')?.getBoundingClientRect()
        const offset=a&&box?Math.max(Math.abs(frame.left+a.x*scale-box.left),Math.abs(frame.top+a.y*scale-box.top)):0
        const fields=[...s.ui.rightContent.querySelectorAll('.coords input')].map(el=>el.value)
        const error=s.picked.length===1&&fields.length?Math.max(Math.abs(a.width-fields[2]),Math.abs(a.height-fields[3])):0
        return [s.draft.rows.length,doc.elements.length+doc.variables.length+doc.groups.length,
          Number(s.ui.change.textContent.match(/\d+/)[0]),offset,error,s.paint.missing.size]
      })
      assert.equal(check[0],check[1])
      assert.equal(check[0],check[2])
      assert.ok(check[3]<1.1&&check[4]<.1&&!check[5],JSON.stringify(check))
      assert.deepEqual(await measure('other'),stable)
      assert.deepEqual(errors,[])
      assert.doesNotMatch(await u.locator('.toast').innerText(),/Page code/)
    }catch(error){throw Error(seed+' '+trace.join('/')+' '+error.message,{cause:error})}
  }
  const end=await snapshot()
  await p.waitForTimeout(520)
  assert.deepEqual(await snapshot(),end)
  const history=direction=>e.evaluate(d=>{
    const s=wysiwai.session
    for(let i=0;i<100&&s.draft[d==='undo'?'canUndo':'canRedo'];i++)s.history(d)
  },direction)
  // Finish on a committed edit so there is no abandoned redo tail.
  await panel('Y',33)
  const final=await snapshot()
  await history('undo')
  assert.deepEqual(await snapshot(),start,seed+' undo '+trace.join('/'))
  await history('redo')
  assert.deepEqual(await snapshot(),final,seed+' redo '+trace.join('/'))
  return trace
}
