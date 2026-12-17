import {room} from './swatches/room.js'
import {trText} from './locales/index.js'
import {make,div,btn,icon,group} from './ui.js'
import {ancestors} from './recognize/layers.js'
import {words} from './recognize/text.js'
import {px} from './export.js'

export function navigatorPanel(ctx){
  const {ui,model,config}=ctx
  const tabs=make('nav')
  const list=div('scroll')
  const input=make('input',{type:'search'})
  const search=div('search',icon('search'),input)
  const meter=div('limits')
  const expanded=new Set()
  const more=new Set()
  const rows=new Map()
  let lastSelected=[]
  const closed=new Set()
  const layerTab=btn(trText('navigatorLayers'),()=>activate(false))
  const varsTab=btn(trText('exportVariables'),()=>activate(true))
  const history=btn(trText('navigatorVersions'),()=>activate('history'))
  varsTab.title=trText('setdress')
  const colors=btn(trText('swatches'),()=>activate('room'))
  varsTab.textContent=trText('deskVars')
  colors.textContent=trText('deskWall')
  tabs.append(layerTab,varsTab,history,colors)
  ui.leftContent.replaceChildren(tabs,search,meter,list)
  let variables=false
  function activate(on,initial=false){
    ctx.swatchOpen=on==='room'
    ctx.navTab=variables=on
    input.value=''
    input.placeholder=input.ariaLabel=on?trText('navigatorFindVariables'):trText('navigatorFindLayers')
    layerTab.setAttribute('aria-pressed',String(!on))
    varsTab.setAttribute('aria-pressed',String(on===true))
    history.setAttribute('aria-pressed',String(on==='history'))
    colors.setAttribute('aria-pressed',String(on==='room'))
    search.hidden=on==='history'||on==='room'
    if(!initial)render(true)
  }
  function limits(){
    const sets=model.counts()
    const labels={color:trText('commandsColor'),accent:trText('navigatorAccent'),fontSize:trText('arrangeFontSize'),space:trText('arrangeGap'),radius:trText('commandsRadius')}
    for(const [id,set] of Object.entries(sets)){
      const max=config.limits[id]
      const over=max!=null && set.size>max
      meter.append(make('span',{className:over?'warn':''},labels[id]+' '+set.size+(max!=null?'/'+max:'')))
    }
  }
  function tokens(q){
    limits()
    for(const g of model.groups){
      const items=[...model.tokens.values()].filter(t=>t.group.id===g.id &&
        [t.name,t.note,t.label,g.label].join(' ').toLowerCase().includes(q))
      if(!items.length)continue
      const section=group(g.label,!!q || !list.childElementCount || items.includes(ctx.token))
      for(const t of items){
        const value=px(model.value(t),model.rootPx)
        const row=btn(t.label,()=>{
          ctx.selectToken(t)
          ctx.selection.flash(t.uses)
        },null,false)
        row.className='token'
        row.title=[t.name,t.note].filter(Boolean).join(' · ')
        row.setAttribute('aria-pressed',String(t===ctx.token))
        row.append(make('span',{className:'truncate'},t.label),
          make('small',{className:'truncate'},value.startsWith('url(')?trText('navigatorImage'):value),
          make('b',{},t.uses.size+trText('navigatorUses',t.uses.size)))
        section.append(row)
      }
      list.append(section)
    }
  }
  function layers(q,reveal,scrollBefore){
    const hits=new Set()
    if(q)for(const node of ctx.nodes.values()){
      if((node.name+' '+(node.search||'')).toLowerCase().includes(q))for(const p of ancestors(node))hits.add(p)
    }
    const last=ctx.units.at(-1)
    if(reveal)for(const n of ancestors(last).slice(0,-1)){
      expanded.add(n.el)
      closed.delete(n.el)
    }
    let current
    function visit(n,depth){
      if(q && !hits.has(n))return
      const open=q || expanded.has(n.el) || (!depth && !closed.has(n.el))
      const row=div('layer')
      row.style.setProperty('--indent',Math.min(depth,6)*12+'px')
      row.setAttribute('role','treeitem')
      row.setAttribute('aria-level',depth+1)
      row.setAttribute('aria-selected',ctx.units.includes(n))
      row.oncontextmenu=e=>ctx.menu(e,n)
      row.onpointerenter=()=>ctx.selection.hover(n)
      row.onpointerleave=()=>ctx.selection.hover(null)
      const arrow=btn((open?trText('navigatorCollapse'):trText('navigatorExpand'))+n.name,()=>{
        if(open){
          closed.add(n.el)
          expanded.delete(n.el)
        }else{
          expanded.add(n.el)
          closed.delete(n.el)
        }
        render()
      },open?'down':'next',false)
      arrow.className='arrow'
      if(!n.children.length || q)arrow.style.visibility='hidden'
      if(n.children.length)row.setAttribute('aria-expanded',String(!!open))
      const heading=!n.virtual&&!n.configured&&n.type==='box'&&n.el.querySelector('h1,h2,h3,h4,h5,h6,strong')
      const title=heading&&words(heading)
      const display=title?trText('deskCard')+' · '+title:n.name
      const name=btn(display,e=>{
        ctx.pick(n,e.shiftKey || e.metaKey || e.ctrlKey,true)
        const target=n.virtual?n.members[0]:n.el
        target.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
        ctx.selection.hover(null)
      },n.virtual?'group':n.type,false)
      name.className='name'
      if(n.virtual)name.ondblclick=()=>ctx.rename(n)
      name.append(make('span',{},display))
      row.append(arrow,name)
      ctx.layers.controls(row,name,n)
      list.append(row)
      rows.set(n,row)
      if(n===last)current=row
      if(!open)return
      const limit=!q&&!more.has(n.el)&&n.children.length>120
      for(const [i,child] of ctx.layers.ordered(n.children).entries()){
        if(!limit||i<60||ancestors(last).includes(child))visit(child,depth+1)
      }
      if(limit)list.append(btn(trText('navigatorShowAll')+n.children.length+trText('arrangeItems'),()=>{more.add(n.el);render()}))
    }
    const roots=ctx.layers.ordered(ctx.roots)
    if(!q&&roots.length>300&&roots.every(n=>n.children.length===0)){
      const h=28
      const total=roots.length*h
      const top=div('spacer')
      const bottom=div('spacer')
      let start=-1
      function draw(y){
        const offset=Math.max(0,Math.floor(y/h)-16)
        if(offset===start)return
        start=offset
        const end=Math.min(roots.length,start+Math.ceil(list.clientHeight/h)+32)
        const scroll=list.scrollTop
        list.replaceChildren(top)
        top.style.height=start*h+'px'
        rows.clear()
        for(let i=start;i<end;i++)visit(roots[i],0)
        bottom.style.height=total-end*h+'px'
        list.append(bottom)
        list.scrollTop=scroll
      }
      const at=roots.indexOf(last)
      const y=reveal&&at>=0?Math.max(0,h*at-list.clientHeight/2):scrollBefore
      draw(y)
      list.scrollTop=y
      list.onscroll=()=>draw(list.scrollTop)
      return
    }
    for(const n of roots)visit(n,0)
    if(reveal && current)current.scrollIntoView({block:'nearest'})
  }
  function render(reveal=false){
    list.onscroll=null
    const y=list.scrollTop
    meter.hidden=variables!==true
    rows.clear()
    lastSelected=ctx.units.slice()
    meter.replaceChildren()
    list.replaceChildren()
    list.role=variables?'list':'tree'
    const q=input.value.trim().toLowerCase()
    if(variables==='history')ctx.revisions.render(list)
    else if(variables==='room')room(ctx,list)
    else if(variables)tokens(q)
    else layers(q,reveal,y)
    if(!list.childElementCount)list.append(div('empty',q?trText('navigatorNoMatches'):variables?trText('navigatorNoVariables'):trText('navigatorNoVisibleLayers')))
    if(!reveal || variables)list.scrollTop=y
  }
  input.oninput=()=>render(true)
  activate(ctx.navTab??false,true)
  return {render,reveal(keepSearch){
    const resetSearch=!keepSearch&&input.value
    if(!keepSearch)input.value=''
    if(variables)return activate(false)
    if(resetSearch||ctx.units.some(n=>!rows.has(n)))return render(true)
    const current=rows.get(ctx.units.at(-1))
    const viewport=list.getBoundingClientRect()
    const bounds=current?.getBoundingClientRect()
    for(const n of new Set([...lastSelected,...ctx.units])){
      const row=rows.get(n)
      if(!row)continue
      const selected=String(ctx.units.includes(n))
      if(row.getAttribute('aria-selected')!==selected)row.setAttribute('aria-selected',selected)
    }
    lastSelected=ctx.units.slice()
    if(bounds&&(bounds.top<viewport.top||bounds.bottom>viewport.bottom)){
      current.scrollIntoView({block:'nearest'})
    }
  }}
}
