import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {open} from './browser.mjs'
import {exercise} from './sequences.mjs'

const groupPage=`<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:40px;font:16px/1.4 sans-serif}
section{width:360px;padding:20px}
h1{font-size:40px;margin:0 0 12px}
p{font-size:16px;margin:0 0 12px}
button{font-size:16px}
</style></head><body>
<section id="hero"><h1 id="title">Old title</h1><p id="sub">A supporting line</p><button id="go">Go</button></section>
</body></html>`

export async function feedback(b,run){
  await run('FeedbackGroupNames',()=>exercise(b,async({e,u,change})=>{
    const groupId=await e.evaluate(()=>{
      const s=wysiwai.session
      const node=s.nodes.get(s.doc.getElementById('title'))
      const groups=[]
      for(let n=node?.parent;n;n=n.parent)if(n.virtual)groups.push({id:n.id,name:n.name})
      return groups.find(g=>g.name.includes('Old title'))?.id
    })
    assert.ok(groupId,'No automatic group took its name from the heading')
    await change('title','New title')
    assert.match(await e.evaluate(id=>wysiwai.session.byId.get(id)?.name,groupId),/^New title · /)
    const layers=await u.locator('.left').innerText()
    assert.match(layers,/New title · /)
    assert.doesNotMatch(layers,/Old title · /)
    assert.match(await u.locator('.crumbs').innerText(),/New title · /)

    await e.evaluate(id=>wysiwai.session.rename(wysiwai.session.byId.get(id)),groupId)
    const name=u.locator('input[aria-label="Group name"]')
    await name.fill('Pinned')
    await name.press('Enter')
    await change('title','Third title')
    assert.equal(await e.evaluate(id=>wysiwai.session.byId.get(id)?.name,groupId),'Pinned')
    assert.match(await u.locator('.left').innerText(),/Pinned/)
  },groupPage))

}
