import assert from 'node:assert/strict'
import {exercise} from './sequences.mjs'

export async function refresh(b,run){
  const test=(name,fn)=>run(name,()=>exercise(b,fn))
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
    await p.frameLocator('#editor').locator('.layer').first().waitFor({timeout:15000})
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
    await p.frameLocator('#editor').locator('.layer').first().waitFor({timeout:15000})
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
    await p.frameLocator('#editor').locator('.layer').first().waitFor({timeout:15000})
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
    await p.frameLocator('#editor').locator('.layer').first().waitFor({timeout:15000})
    const text=await canvas.locator('#plain').innerText()
    const where=async()=>JSON.stringify({
      shell:await p.evaluate(()=>sessionStorage.seen),
      editor:await p.frameLocator('#editor').locator('body').evaluate(()=>sessionStorage.seen),
      server:await p.evaluate(async()=>JSON.stringify((await (await fetch('/info',{method:'POST',headers:{'x-showflat':sessionStorage.keyValue},body:'null'})).json()).cache?.store||{}).includes('Saved'))})
    assert.equal(text,'Saved',text==='Saved'?'':await where().catch(err=>err.message))
  })
  await test('ChainRefreshLost',async({p,e,pick,fill})=>{
    // The shell never sees this cache message, so only the editor's unacknowledged copy can survive.
    await pick('plain')
    await new Promise(z=>setTimeout(z,400))
    // Swallow the editor's cache messages on their way out; a listener in the shell cannot reliably run first.
    await e.evaluate(()=>{const real=parent;window.parent={postMessage:(m,o)=>m?.action==='cache'||real.postMessage(m,o)}})
    await fill('Content','Saved')
    await new Promise(z=>setTimeout(z,400))
    await p.reload()
    const canvas=p.frameLocator('#editor').frameLocator('[name=wysiwai-canvas]')
    await p.frameLocator('#editor').locator('.layer').first().waitFor({timeout:15000})
    assert.equal(await canvas.locator('#plain').innerText(),'Saved')
  })
}
