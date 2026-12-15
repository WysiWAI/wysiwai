import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

export const dir = dirname(fileURLToPath(import.meta.url))
export const root = resolve(dir, '..')
export async function logic(){
  const {Draft} = await import('../packages/core/draft.js')
  const {align} = await import('../packages/core/guides.js')
  const {report} = await import('../packages/core/export.js')
  const {sources} = await import('../packages/core/variables.js')
  const db = new Map()
  const storage = {
    setItem:(k,v)=>db.set(k,v),getItem:k=>db.get(k),removeItem:k=>db.delete(k)
  }
  const fresh = (vp='wide',page='a')=>new Draft(storage,page,vp)
  const s=fresh()
  const a={selector:'.a',name:'标题',property:'x',label:'横移',from:'0px',to:'40px'}
  s.commit([a])
  assert.equal(fresh().rows[0].to,'40px')
  assert.equal(fresh('390').rows.length+fresh('wide','b').rows.length,0)
  s.commit([{...a,from:'40px',to:'50px'}])
  assert.equal(s.rows[0].from,'0px')
  s.undo()
  assert.deepEqual(s.rows,[a])
  s.redo()
  const v={selector:':root',variable:'--fs-h',property:'--fs-h',name:'标题',label:'字号',from:'1rem',to:'1.25rem'}
  s.commit([v])
  const {markdown,json}=report('示例','wide',s.rows,16)
  assert.match(markdown,/16px.*20px/)
  assert.match(markdown,/0px.*50px/)
  assert.deepEqual(JSON.parse(json).variables,[v])
  assert.equal(JSON.parse(json).elements.length,1)
  s.remove(v)
  assert.equal(s.rows.length,1)
  s.clear()
  assert.deepEqual([...db.keys()],[s.key+':revision'])
  assert.equal(fresh().revision,s.revision)
  s.undo()
  assert.equal(s.rows[0].to,'50px')
  s.commit([{...a,to:'0px'}])
  assert.equal(s.rows.length,0)
  assert.equal(s.canRedo,false)
  console.log('草稿隔离、合并、撤销、重做、逐项还原、清空、中文与 JSON 通过')
  const box={left:10,top:10,right:30,bottom:30}
  const peer={left:80,top:50,right:100,bottom:70}
  const snap=align(box,[peer],49,40)
  assert.equal(snap.dx,50)
  assert.equal(snap.dy,40)
  assert.equal(snap.lines.length,2)
  assert.equal(align(box,[peer],40,0).dx,40)
  console.log('边线、中线、吸附阈值通过')
  const font=sources('font: var(--weight-regular) var(--text-section)/var(--lh-title) var(--font-display); color:var(--ink)')
  assert.equal(font['font-size'],'--text-section')
  assert.equal(font['font-family'],'--font-display')
  assert.equal(font['line-height'],'--lh-title')
  assert.equal(font.color,'--ink')
  assert.equal(sources('font-size: var(--x);font: 12px serif;')['font-size'],'-')
  assert.equal(sources('padding:var(--a) var(--b)')['padding-right'],'--b')
  console.log('font 简写、覆盖、内距拆分通过')
}
