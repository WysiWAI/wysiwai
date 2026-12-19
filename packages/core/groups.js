import {trText} from './locales/index.js'
import {identity} from './recognize/identity.js'
import {selector,ancestors} from './recognize/layers.js'
import {union} from './guides.js'
import {btn,div,make} from './ui.js'

export const members=n=>n.virtual?n.members:[n.el]
export const key=n=>n.virtual?n.id:selector(n.el)
const row=(id,name,data)=>({selector:id,name,group:true,label:trText('groupsGroup'),property:'group',from:'',to:data?JSON.stringify(data):null})

function virtual(id,name,children,parent,auto){
  const items=children.flatMap(members)
  const el={
    get isConnected(){return items.every(x=>x.isConnected)},
    getBoundingClientRect(){return union(items.map(x=>x.getBoundingClientRect()))}
  }
  const n={id,el,name,virtual:true,type:'box',members:items,parent,children,auto,leaf:true}
  for(const child of children)child.parent=n
  return n
}

function clusters(list,limit){
  const groups=[]
  let run=[]
  let axis
  function flush(){
    if(run.length>1)groups.push(run)
    run=[]
    axis=null
  }
  for(const item of list){
    const prev=run.at(-1)
    if(prev){
      const a=prev.el.getBoundingClientRect()
      const b=item.el.getBoundingClientRect()
      const across=(k,h)=>Math.min(a[h],b[h])-Math.max(a[k],b[k])
      const horizontal=b.left>=a.right && b.left-a.right<=limit &&
        across('top','bottom')>=Math.min(a.height,b.height)/2
      const vertical=b.top>=a.bottom && b.top-a.bottom<=limit &&
        across('left','right')>=Math.min(a.width,b.width)/2
      const next=horizontal?'x':vertical?'y':null
      if(!next || axis && axis!==next || prev.type!==item.type)flush()
      else axis=next
    }
    run.push(item)
  }
  flush()
  return groups
}

export function project(ctx){
  const {nodes,roots,draft}=ctx
  const byId=new Map()
  const list=n=>n.parent?.children||roots
  const rows=draft.rows.filter(r=>r.group)
  const stored=new Map(rows.map(r=>[r.selector,JSON.parse(r.to)]))
  for(const n of nodes.values()){
    if(!n.base)n.base={parent:n.parent,children:n.children.slice()}
    n.parent=n.base.parent
    n.children=n.base.children.slice()
    byId.set(key(n),n)
  }
  ctx.baseRoots ||= roots.slice()
  roots.splice(0,roots.length,...ctx.baseRoots)
  // A manual group can temporarily borrow members from automatic groups.
  // Restore their original children before applying the current draft again.
  function register(list,parent){
    const visible=[]
    for(const n of list){
      if(n.virtual){
        n.base??={name:n.name,children:n.children.slice()}
        n.children=n.base.children.slice()
        const group=stored.get(key(n))
        if(group?.split){
          register(n.children,parent)
          visible.push(...n.children)
          continue
        }
        n.name=group?.name||n.base.name
        byId.set(key(n),n)
      }
      n.parent=parent
      register(n.children,n)
      visible.push(n)
    }
    list.splice(0,list.length,...visible)
  }
  register(roots,null)
  if(!ctx.clusters){
    ctx.clusters=[]
    if(ctx.config.recognition==='next'){
      const collect=list=>{
        for(const n of list){
          if(n.virtual&&n.auto)ctx.clusters.push({items:n.children,p:n.parent,id:n.id})
          collect(n.children)
        }
      }
      collect(roots)
    }else for(const p of [null,...nodes.values()]){
      const all=p?p.children:roots
      if(!p || all.length<2 || p.configured || p.el.matches('li,button,ol,ul'))continue
      for(const items of clusters(all,16)){
        ctx.clusters.push({items,p,id:'auto:'+key(items[0])})
      }
    }
  }
  if(ctx.config.recognition!=='next')for(const {items,p,id} of ctx.clusters){
    if(stored.get(id)?.split)continue
    const a=p?p.children:roots
    const name=stored.get(id)?.name||trText('groupsAdjacent')+(items[0].type==='text'?trText('groupsText'):trText('groupsComponent'))+' · '+items.length+trText('arrangeItems')
    const n=virtual(id,name,items,p,true)
    a.splice(a.indexOf(items[0]),items.length,n)
    byId.set(id,n)
  }
  for(const [id,g] of stored){
    if(!g.members)continue
    const items=g.members.map(k=>byId.get(k))
    const anchors=rows.find(r=>r.selector===id)?.anchors
    if(items.some(n=>!n)||anchors?.some(ref=>!byId.has(ref.selector)||identity(byId.get(ref.selector).el).fingerprint!==ref.identity.fingerprint)){
      ctx.paint.missing.add(id)
      continue
    }
    const parent=ancestors(items[0]).slice(0,-1).reverse().find(p=>items.every(n=>ancestors(n).includes(p)))
    const into=parent?.children||roots
    const position=Math.min(...items.map(n=>into.indexOf(ancestors(n).find(x=>into.includes(x)))))
    for(const item of items){
      const a=list(item)
      a.splice(a.indexOf(item),1)
    }
    const n=virtual(id,g.name,items,parent,false)
    into.splice(position,0,n)
    byId.set(id,n)
  }
  function clean(a){
    for(const n of [...a]){
      clean(n.children)
      if(!n.virtual)continue
      n.members.splice(0,n.members.length,...n.children.flatMap(members))
      if(!n.members.length){a.splice(a.indexOf(n),1);byId.delete(n.id)}
    }
  }
  clean(roots)
  ctx.byId=byId
}

export function grouping(ctx){
  const {ui}=ctx
  const popup=div('popup')
  popup.hidden=true
  ui.app.append(popup)
  const hide=()=>{popup.hidden=true}
  const anchor=(x,y)=>{
    popup.hidden=false
    popup.style.left=Math.max(0,Math.min(innerWidth-popup.offsetWidth-8,x))+'px'
    popup.style.top=Math.max(0,Math.min(innerHeight-popup.offsetHeight-8,y))+'px'
  }
  const close=e=>{if(!e.composedPath().includes(popup))hide()}
  const onEscape=e=>{if(e.key==='Escape'&&!popup.hidden){e.preventDefault();e.stopImmediatePropagation();hide()}}
  ui.root.addEventListener('pointerdown',close,true)
  ctx.doc.addEventListener('pointerdown',close,true)
  window.addEventListener('keydown',onEscape,true)
  const data=n=>JSON.parse(ctx.draft.rows.find(r=>r.selector===n.id)?.to||'{}')
  ctx.group=()=>{
    if(ctx.units.length<2)return
    let i=0
    while(ctx.draft.rows.some(r=>r.selector==='group:'+i))i++
    const id='group:'+i
    const name=trText('groupsGroupAlt')+(1+ctx.draft.rows.filter(r=>r.group).length)
    ctx.commit([row(id,name,{name,members:ctx.units.map(key)})],[id])
  }
  ctx.ungroup=()=>{
    const n=ctx.units.at(-1)
    if(!n?.virtual)return
    const edits=[row(n.id,n.name,n.auto?{split:true}:null)]
    const keys=n.children.map(key)
    if(n.parent?.virtual && !n.parent.auto){
      const parent=n.parent
      const g=data(parent)
      g.members=g.members.flatMap(id=>id===n.id?keys:[id])
      edits.push(row(parent.id,parent.name,g))
    }
    ctx.commit(edits,keys)
  }
  ctx.rename=(n=ctx.units.at(-1))=>{
    if(!n?.virtual)return
    const field=make('input',{ariaLabel:trText('groupsGroupName'),value:n.name})
    const save=()=>{
      const name=field.value.trim()
      if(name)ctx.commit([row(n.id,name,{...data(n),name})],[n.id])
      hide()
    }
    field.onkeydown=e=>{
      if(e.isComposing||e.keyCode===229)return
      if(e.key==='Enter')save()
      if(e.key==='Escape')hide()
    }
    popup.replaceChildren(field,btn(trText('groupsOk'),save))
    anchor(innerWidth/2-100,innerHeight/2-32)
    field.select()
  }
  ctx.menu=(e,node)=>{
    if(ctx.preview||ctx.folded)return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(node&&!ctx.picked.includes(node.el)&&!ctx.units.includes(node))ctx.pick(node,false,true)
    const items=[]
    if(ctx.units.length>=2)items.push([trText('arrangeGroup'),ctx.group])
    if(ctx.units.at(-1)?.virtual)items.push([trText('arrangeUngroup'),ctx.ungroup],[trText('arrangeRenameGroup'),()=>ctx.rename()])
    items.push(...ctx.commands.menu(),...ctx.arrange.menu(),...ctx.order.menu(),[trText('groupsUndo'),()=>ctx.history('undo')])
    popup.replaceChildren(...items.map(([label,fn])=>btn(label,()=>{hide();fn()})))
    const r=e.view===window?null:ui.frame.getBoundingClientRect()
    const s=r?r.width/ctx.doc.defaultView.innerWidth:1
    anchor((r?.left||0)+e.clientX*s,(r?.top||0)+e.clientY*s)
    popup.querySelector('button')?.focus()
  }
  return ()=>{popup.remove();ui.root.removeEventListener('pointerdown',close,true);ctx.doc.removeEventListener('pointerdown',close,true);window.removeEventListener('keydown',onEscape,true)}
}
