import test from 'node:test'
import assert from 'node:assert/strict'
import {selector,resolve} from '../packages/core/recognize/selector.js'
import {groupTree} from '../packages/core/recognize/grouping.js'
import {isTransparent} from '../packages/core/recognize/visibility.js'
import {normalize} from '../packages/core/config.js'
import {correction,applyCorrections,loadCorrections,saveCorrections} from '../packages/core/recognize/corrections.js'
import {fingerprint} from '../packages/core/recognize/identity.js'

globalThis.CSS ||= {escape:value=>value}

function fakeElement(localName,root,parent=null){
  const el={
    localName,parentElement:parent,id:'',children:[],attrs:{},
    getRootNode:()=>root,
    ownerDocument:root.doc||root,
    hasAttribute(name){return name in this.attrs},
    getAttribute(name){return this.attrs[name]??null},
    get previousElementSibling(){return null},
    get childElementCount(){return this.children.length},
    get textContent(){return ''},
    get isConnected(){return true},
    matches:()=>false,
    getBoundingClientRect(){return {left:0,top:0,right:10,bottom:10,width:10,height:10}}
  }
  return el
}

test('selector numbers every same-tag sibling, not just the first two',()=>{
  const root={querySelectorAll:s=>s==='#sample'?[section]:[]}
  const doc={defaultView:{}}
  root.doc=doc
  const section=fakeElement('section',root)
  section.id='sample'
  const items=[0,1,2,3].map(()=>fakeElement('b',root,section))
  items.forEach((el,i)=>{
    Object.defineProperty(el,'previousElementSibling',{get:()=>items[i-1]||null})
  })
  assert.equal(selector(items[2]),'#sample > b:nth-of-type(3)')
  assert.equal(selector(items[3]),'#sample > b:nth-of-type(4)')
})

test('selector resolves open shadow roots and same-origin frames',()=>{
  const span=fakeElement('span',{querySelectorAll:()=>[],doc:{defaultView:{}}})
  const shadow={querySelectorAll:()=>[],querySelector:s=>s==='span'?span:null}
  const host=fakeElement('div',{querySelectorAll:s=>s==='#host'?[host]:[],doc:{defaultView:{}}})
  host.id='host'
  const doc={querySelector:s=>s==='#host'?host:null,defaultView:{}}
  host.ownerDocument=doc
  host.getRootNode=()=>doc
  host.shadowRoot=shadow
  span.getRootNode=()=>shadow
  span.ownerDocument=doc
  shadow.host=host
  assert.match(selector(span),/ >>> span/)
  assert.equal(resolve(doc,'#host >>> span'),span)
})

test('transparent color parsing does not treat black as transparent',()=>{
  assert.equal(isTransparent('rgb(0, 0, 0)'),false)
  assert.equal(isTransparent('rgba(0, 0, 0, 0)'),true)
  assert.equal(isTransparent('rgba(255, 255, 255, 1)'),false)
})

test('recognition defaults to next and opts back into classic',()=>{
  assert.equal(normalize({}).recognition,'next')
  assert.equal(normalize({recognition:'classic'}).recognition,'classic')
})

function box(left,top,width=100,height=20){
  return {left,top,right:left+width,bottom:top+height,width,height,x:left,y:top}
}

function fakeNode(type,left,top,width,height){
  const el=fakeElement('div',{querySelectorAll:()=>[],doc:{defaultView:{}}})
  el.getBoundingClientRect=()=>box(left,top,width,height)
  return {el,type,children:[],virtual:false,text:type==='text',name:type,search:'',leaf:true,painted:true}
}

test('grouping joins a heading and its nearby description',()=>{
  const roots=[fakeNode('text',0,0,200,24),fakeNode('text',0,32,180,20)]
  const grouped=groupTree(roots)
  assert.equal(grouped.length,1)
  assert.equal(grouped[0].virtual,true)
  assert.equal(grouped[0].children.length,2)
})

test('grouping leaves long repeated lists flat',()=>{
  const roots=Array.from({length:100},(_,i)=>fakeNode('text',0,i*30,100,20))
  const grouped=groupTree(roots)
  assert.equal(grouped.length,100)
  assert.ok(grouped.every(n=>!n.virtual))
})

test('corrections persist, apply by stable selector, and flag stale matches',()=>{
  const root={querySelectorAll:s=>s==='#target'?[el]:[]}
  const doc={defaultView:{}}
  root.doc=doc
  const el=fakeElement('button',root)
  el.id='target'
  el.getRootNode=()=>root
  el.ownerDocument=doc
  const node={el,type:'button',text:true,children:[],virtual:false}
  const nodes=new Map([[el,node]])
  const mark=fingerprint(el)
  const record=correction({action:'type',selector:'#target',fingerprint:mark,type:'text',page:'p',createdAt:1})
  const storage=new Map()
  assert.equal(saveCorrections({setItem:(k,v)=>storage.set(k,v)}, 'p', [record]),true)
  const loaded=loadCorrections({getItem:k=>storage.get(k)},'p')
  assert.equal(loaded.length,1)
  const result=applyCorrections(nodes,loaded)
  assert.equal(result.review.length,0)
  assert.equal(node.type,'text')
  assert.equal(node.text,true)
  const stale=applyCorrections(nodes,[{...record,fingerprint:'stale'}])
  assert.equal(stale.review[0].reason,'fingerprint')
  const missing=applyCorrections(nodes,[{...record,selector:'#missing'}])
  assert.equal(missing.review[0].reason,'missing')
})
