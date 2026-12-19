import assert from 'node:assert/strict'
import {fixture} from './local.mjs'
import {symlinkSync} from 'node:fs'
import {join} from 'node:path'
export async function check(id){
  const {permit,resolveFile,pageAction,worker,developmentURL}=await import('../packages/server/policy.mjs')
  const origin='http://127.0.0.1:3000'
  const h={host:new URL(origin).host,origin,'x-showflat':'example'}
  assert.ok(permit(h,origin,'example'))
  const field={Host:'host',Origin:'origin',Key:'x-showflat'}[id]
  if(field)return assert.equal(permit({...h,[field]:'invalid'},origin,'example'),false)
  if(id==='PageWrite'){
    assert.ok(pageAction('cache'))
    for(const action of ['write','confirm','undo','open'])assert.equal(pageAction(action),false)
    return
  }
  if(id==='External'){
    assert.ok(developmentURL('http://localhost:4000'))
    assert.throws(()=>developmentURL('https://example.org'))
    return
  }
  if(id==='ServiceWorker')return assert.ok(worker({'sec-fetch-dest':'serviceworker'}))
  const t=fixture()
  try{
    assert.equal(resolveFile(t.root,'index.html'),t.page)
    if(id==='Symlink')symlinkSync(t.page,join(t.root,'alias'))
    const input={Traversal:'../index.html',Absolute:t.page,Symlink:'alias',Case:'Index.html',Encoding:'%2efolder',Dot:'.config'}[id]
    assert.throws(()=>resolveFile(t.root,input))
  }finally{t.remove()}
}
