import assert from 'node:assert/strict'
import {mkdtempDisposableSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {demo} from './examples.mjs'
export async function foundation(b,run){
  await run('identity',async()=>{
    const {p,f}=await demo(b)
    try{
      await f.locator('#title').click()
      const [before,after]=await p.evaluate(async()=>{
        const {elementRow}=await import('/packages/core/apply.js')
        const n=wysiwai.session.units[0]
        const a=elementRow(n,'color','', '', 'red')
        n.el.firstChild.data='Different'
        return [a.fingerprint,elementRow(n,'width','', '', '1px').fingerprint]
      })
      assert.equal(before,after)
    }finally{await p.close()}
  })
  await run('rebuild',async()=>{
    const {p,f}=await demo(b)
    try{
      await f.locator('li span').first().click()
      await p.keyboard.press('ArrowRight')
      await f.evaluate(()=>{
        const list=document.querySelector('ul')
        list.prepend(list.lastElementChild)
        list.replaceWith(list.cloneNode(true))
      })
      await p.waitForTimeout(300)
      assert.equal(await p.evaluate(()=>wysiwai.session.picked[0].parentNode.dataset.key),'stop1')
      await f.evaluate(()=>document.querySelector('li').dataset.key='stop1')
      await p.evaluate(()=>wysiwai.refresh())
      assert.equal(await p.evaluate(()=>wysiwai.session.paint.missing.size),1)
      assert.equal(await f.locator('li span[style]').count(),0)
    }finally{await p.close()}
  })
  await run('protocol',async()=>{
    const {upgrade,source}=await import('../packages/protocol/index.js')
    const doc=upgrade({schemaVersion:2,elements:[],variables:[]})
    for(const field of ['annotation','proposal','baseRevision','revision'])assert.ok(field in doc)
    assert.deepEqual(upgrade(doc),doc)
    assert.throws(()=>upgrade({...doc,schemaVersion:999}))
    assert.throws(()=>upgrade({...doc,elements:[{}]}))
    for(const kind of ['folder','devserver','url'])assert.equal(source(kind,'index.html').kind,kind)
    assert.throws(()=>source('unknown','file'))
  })
  await run('crash',async()=>{
    const {recover,transact,undo}=await import('../packages/server/journal.mjs')
    const tmp=mkdtempDisposableSync('.evidence/recover-')
    try{
      const file=tmp.path+'/index.html'
      writeFileSync(file,'A')
      const edits=[{file:'index.html',before:'A',after:'B'},{file:'new.png',before:null,after:'test'}]
      const child=spawnSync(process.execPath,['--input-type=module','-e',`
        import {transact} from './packages/server/journal.mjs'
        transact(process.argv[1],JSON.parse(process.argv[2]),i=>{if(i===1)process.kill(process.pid,'SIGKILL')})`,tmp.path,JSON.stringify(edits)])
      assert.equal(child.signal,'SIGKILL',child.stderr.toString())
      assert.equal(readFileSync(file,'utf8'),'B')
      recover(tmp.path)
      assert.equal(readFileSync(file,'utf8'),'A')
      const id=transact(tmp.path,edits)
      assert.equal(readFileSync(file,'utf8'),'B')
      undo(tmp.path,id)
      undo(tmp.path,id)
      assert.equal(readFileSync(file,'utf8'),'A')
      assert.ok(!existsSync(tmp.path+'/new.png'))
      assert.throws(()=>transact(tmp.path,[{file:'../bad',before:null,after:'x'}]))
      return {killed:child.signal,reverted:2}
    }finally{tmp.remove()}
  })
}
