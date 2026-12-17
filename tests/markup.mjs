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
  await run('TextPlace',async()=>{
    const {applyStatic}=await import('../packages/server/static.mjs')
    const html='<html><body><h1 id="title">Latte</h1><article id="one"><h3>Latte</h3><b>$4</b></article><article id="two"><h3>Mocha &amp; co</h3><b>$4</b><i>x</i><i>x</i></article><p>Same</p><p>Same</p><p>a<br>a</p></body></html>'
    const row=(selector,from,to,fingerprint,property='text.0')=>({selector,property,from,to,fingerprint,tag:fingerprint.split('|')[0]})
    fixture(html,(root,read,options)=>{
      const second='body:nth-of-type(1) > p:nth-of-type(2)'
      const good=[row('#title','Latte','Iced','h1||Latte'),row('#one > h3:nth-of-type(1)','Latte','Flat white','h3||Latte'),
        row('#two > b:nth-of-type(1)','$4','$5','b||$4'),row('#two > h3:nth-of-type(1)','Mocha & co','Mocha','h3||Mocha & co'),row(second,'Same','Other','p||Same')]
      const bad=[row('#one > b:nth-of-type(1)','$4','$9','b||$7'),row('#two > i:nth-of-type(3)','x','y','i||x'),row('body:nth-of-type(1) > p:nth-of-type(3)','a','b','p||aa')]
      const {manual}=applyStatic(root,'index.html',{elements:[...good,...bad]},options)
      assert.deepEqual(manual.map(r=>r.selector),bad.map(r=>r.selector))
      assert.equal(read(),html.replace('<h1 id="title">Latte','<h1 id="title">Iced').replace('<h3>Latte','<h3>Flat white').replace('Mocha &amp; co</h3><b>$4','Mocha</h3><b>$5').replace('<p>Same</p><p>Same','<p>Same</p><p>Other'))
    })
  })
  await run('StylePlace',async()=>{
    const {applyStatic}=await import('../packages/server/static.mjs')
    const html='<html><body><article id="two"><h3>Mocha &amp; co</h3></article></body></html>'
    fixture(html,(root,read,options)=>{
      const elements=[{selector:'#two > h3:nth-of-type(1)',property:'font-size',from:'18px',to:'22px',tag:'h3',fingerprint:'h3||Mocha & co',plan:{tag:'h3',rules:{},values:{'font-size':'22px'}}}]
      const {manual}=applyStatic(root,'index.html',{viewport:'wide',variant:'default',elements},options)
      assert.deepEqual(manual,[]);assert.match(read(),/<h3 style="font-size: 22px">/)
    })
  })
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
