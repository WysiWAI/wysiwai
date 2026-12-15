import {writeFileSync,readFileSync,mkdtempDisposableSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
export const sha=data=>createHash('sha256').update(data).digest('hex')
export function fixture(html,fn){
  const tmp=mkdtempDisposableSync('.evidence/html-')
  try{
    const path=tmp.path+'/index.html'
    writeFileSync(path,html)
    return fn(tmp.path,()=>readFileSync(path,'utf8'),{digest:sha(html)})
  }finally{tmp.remove()}
}
export async function markup(b,run){
  await run('T6',async()=>{
    const {applyStatic}=await import('../packages/server/static.mjs')
    const {undo}=await import('../packages/server/journal.mjs')
    const html='<button id="go"><i></i>Start</button><p>Same</p><p>Same</p><img id="cat" alt="Cat">'
    fixture(html,(root,read,options)=>{
      const to='<a & "b">'
      const elements=[{selector:'#go',property:'text.1',from:'Start',to},
        {selector:'p',property:'text.0',from:'Same',to},{selector:'#cat',property:'alt',from:'Cat',to}]
      const {id,manual}=applyStatic(root,'index.html',{elements},options)
      assert.equal(manual.length,1)
      assert.equal(read(),html.replace('Start','&lt;a &amp; &quot;b&quot;&gt;').replace('Cat','&lt;a &amp; &quot;b&quot;&gt;'))
      assert.throws(()=>applyStatic(root,'index.html',{elements},options))
      undo(root,id)
      assert.equal(read(),html)
      assert.equal(applyStatic(root,'index.html',{elements},{...options,mode:'devserver'}).manual.length,3)
    })
  })
}
