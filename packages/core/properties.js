import {swatches} from './palette.js'
import {trText,labelId} from './locales/index.js'
import {make,btn,div,group,options,track,icon} from './ui.js'
import {layoutRows,geometry,css,elementRow,round} from './apply.js'
import {effects} from './effects/panel.js'
import {describe} from './effects/model.js'
import {notes} from './notes.js'
import {filters,readFilters} from './materials.js'
import {ancestors} from './recognize/layers.js'
import {variableRow,padding} from './variables.js'
import {px} from './export.js'

import {numeric,scrub} from './fields.js'
function position(ctx,groupNode){
  const items=ctx.picked.map(el=>({node:ctx.nodes.get(el),start:geometry(el,ctx.draft.rows)}))
  const last=items.at(-1).start
  const grid=div('coords')
  for(const [prop,label] of Object.entries({x:'X',y:'Y',width:'W',height:'H'})){
    const size=prop==='width'||prop==='height'
    const edits=v=>items.flatMap(({node,start})=>layoutRows(node,start,{[prop]:size?v:start[prop]+v-last[prop]}))
    const field=numeric(label,last[prop],v=>ctx.commit(edits(v)),size?{min:1}:{})
    if(items.some(o=>o.start[prop]!==last[prop])){
      field.value=''
      field.placeholder=trText('propertiesMixed')
    }
    const grip=make('span',{title:trText('propertiesDragToAdjustPixels')},label)
    grip.onpointerdown=e=>{
      track(e,ev=>{
        field.value=Math.max(size?1:-Infinity,round(last[prop]+(ev.clientX-e.clientX)*(ev.shiftKey?10:1)))
        ctx.tryEdits(edits(Number(field.value)))
      },()=>ctx.commit(edits(Number(field.value))))
    }
    grid.append(make('label',{},grip,field))
  }
  groupNode.append(grid)
}
function channels(value){
  const rgb=/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(value)
  if(rgb)return [...rgb.slice(1,4).map(Number),Math.round(Number(rgb[4]??1)*255)]
  const context=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  context.fillStyle=value
  context.fillRect(0,0,1,1)
  return context.getImageData(0,0,1,1).data
}
function colorControls(label,value,change){
  const swatch=make('input',{type:'color',ariaLabel:label+trText('propertiesPickColor')})
  const [r,g,b,a]=channels(value)
  swatch.value='#'+[r,g,b].map(n=>n.toString(16).padStart(2,'0')).join('')
  const text=make('input',{ariaLabel:label,value:a===255?swatch.value:value})
  text.onchange=()=>change(text.value)
  text.onkeydown=e=>{if(e.key==='Enter')text.blur()}
  swatch.oninput=()=>{text.value=swatch.value+(a<255?a.toString(16).padStart(2,'0'):'')}
  swatch.onchange=()=>change(text.value)
  return div('value',swatch,text)
}
const metrics=new Map()
function fonts(config,label,value,change){
  const clean=v=>v.replace(/["'\s]/g,'').toLowerCase()
  let context
  const width=family=>{
    if(!metrics.has(family)){
      context ||= document.createElement('canvas').getContext('2d')
      context.font='32px '+family
      metrics.set(family,context.measureText(trText('propertiesWmi')).width)
    }
    return metrics.get(family)
  }
  const available=family=>['monospace','serif','sans-serif'].some(base=>width(family+','+base)!==width(base))
  const candidates=config.fonts.length?config.fonts:[...new Set([...value.split(','),...[...document.fonts].map(f=>f.family)])]
    .map(v=>({name:v.trim().replaceAll('"',''),value:v.trim()}))
  const items=candidates.map(f=>({...f,font:f.value}))
  const match=items.find(f=>clean(f.value)===clean(value))
  if(!match)items.unshift({name:trText('propertiesCurrent')+value.split(',')[0].replaceAll('"',''),value,font:value})
  if(!config.fonts.length)items.push({name:trText('propertiesSerif'),value:'serif',font:'serif'},{name:trText('propertiesSansSerif'),value:'sans-serif',font:'sans-serif'})
  const current=match||items[0]
  const select=options(label,[current],current.value,change)
  const filter=()=>{
    const menu=options(label,items,current.value,change)
    select.replaceChildren(...menu.children)
    select.value=current.value
    for(const option of [...select.options]){
      if(!option.selected&&!available(option.value.split(',')[0]))option.remove()
    }
    select.onfocus=select.onpointerdown=null
  }
  select.onfocus=select.onpointerdown=filter
  select.style.fontFamily=value
  return select
}

export function properties(ctx){
  const {ui,model,draft}=ctx
  const scopes=new Map()
  const folds=ctx.folds??=new Map()
  const scroller=div('scroll')
  const pane=document.createDocumentFragment()
  let scrollOffset=0
  scroller.onscroll=()=>{scrollOffset=scroller.scrollTop}
  const tabs=make('nav')
  const propsTab=btn(trText('propertiesProperties'),()=>show(false))
  const editsTab=btn(trText('propertiesChangeList'),()=>show(true))
  editsTab.title=trText('baste')
  tabs.append(propsTab,editsTab)
  ui.rightContent.replaceChildren(tabs,scroller)
  let changes=false
  function show(on){
    changes=on
    render(true)
  }
  function section(name){
    const id=labelId(name)||name
    const common=['groupsText','propertiesPositionAndSize','effects','configArtwork'].includes(id)||ctx.picked.length>1||ctx.units[0]?.virtual
    const el=group(name,folds.get(id)??common)
    el.ontoggle=()=>{if(el.isConnected)folds.set(id,el.open)}
    pane.append(el)
    return el
  }
  function breadcrumb(node){
    const trail=div('crumbs')
    trail.ariaLabel=trText('propertiesBreadcrumbs')
    trail.append(btn(ctx.title,()=>ctx.select([])))
    for(const n of ancestors(node))trail.append('›',btn(n.name,()=>ctx.pick(n)))
    pane.append(trail)
    return trail
  }
  function field(parent,node,key,label,value,t,kind='size'){
    const source=div('source')
    const scopeKey=key+'|'+t?.name
    const shared=!!t && (scopes.get(scopeKey) ?? false)
    const isFilter=key.startsWith('filter.')
    const control=div('row',make('span',{},label))
    const wrapper=div('field',control)
    parent.append(wrapper)
    if(!t&&!isFilter){
      const local=make('small',{className:'local'},trText('propertiesLocal'))
      local.title=trText('propertiesOnlyThisElementCan')
      wrapper.append(local)
    }
    if(t){
      const verify=()=>{
        model.verify(t,node,key)
        const total=trText('propertiesTotal')+t.uses.size+trText('navigatorUses',t.uses.size)
        badge.querySelector('.total').textContent=total
        badge.ariaLabel=t.label+trText('propertiesTotalAlt')+t.uses.size+trText('navigatorUses',t.uses.size)
        scope.options[1].textContent=trText('propertiesEditAll')+t.uses.size+trText('propertiesUses',t.uses.size)
      }
      const badge=btn(t.label+trText('propertiesTotalAlt')+t.uses.size+trText('navigatorUses',t.uses.size),()=>{
        verify()
        ctx.selection.flash(t.uses)
        const list=div('uses')
        for(const el of t.uses){
          const target=ctx.nodes.get(el)
          if(target)list.append(btn(target.name+' · '+label,()=>{
            ctx.pick(target)
            el.scrollIntoView({block:'center',behavior:'instant'})
          }))
        }
        const old=wrapper.querySelector('.uses')
        if(old)old.remove()
        else wrapper.append(list)
      },null,false)
      badge.title=t.name+trText('propertiesHighlightUses')
      badge.append(make('span',{className:'truncate'},t.label),make('span',{className:'total'},trText('propertiesTotal')+t.uses.size+trText('navigatorUses',t.uses.size)))
      const scope=options(label+trText('propertiesScope'),[
        {value:'one',name:trText('propertiesThisOne')},
        {value:'all',name:trText('propertiesEditAll')+t.uses.size+trText('propertiesUses',t.uses.size)}
      ],shared?'all':'one',v=>{
        if(v==='all')verify()
        scopes.set(scopeKey,v==='all')
        if(v==='all')ctx.selection.flash(t.uses)
        render()
      })
      scope.onpointerdown=()=>{verify();ctx.selection.flash(t.uses)}
      scope.onfocus=scope.onpointerdown
      source.append(badge,scope)
      wrapper.append(source)
    }
    const n=Number.parseFloat(value)
    function edit(v){
      if(!shared)return elementRow(node,key,label,value,String(v))
      const old=model.value(t)
      let next=String(v)
      if(next.endsWith('px')){
        const num=parseFloat(next)
        if(old.endsWith('rem'))next=Number((num/model.rootPx).toFixed(6))+'rem'
        else if(old.endsWith('em') && n)next=Number((num*parseFloat(old)/n).toFixed(6))+'em'
        else if(key==='line-height' && /^[\d.]+$/.test(old))next=Number((num/parseFloat(css(node.el).fontSize)).toFixed(5))+''
      }
      return variableRow(t,next)
    }
    const commit=v=>{
      if(!isFilter && !CSS.supports(key,String(v))){
        ui.tell(trText('propertiesCannotApply')+label+trText('propertiesValue'))
        render()
        return
      }
      const row=edit(v)
      const edits=[row]
      if(shared)edits.push({...elementRow(node,key,label,value,null)})
      ctx.commit(edits)
      if(shared)ctx.selection.flash(t.uses)
    }
    if(isFilter){
      const hue=key.endsWith('.hue')
      const range={min:hue?-180:0,max:hue?180:2,step:hue?1:.01}
      const box=numeric(label,n,commit,range)
      const slider=make('input',{type:'range',ariaLabel:label+trText('propertiesSlider'),value:n,...range})
      slider.oninput=()=>{
        box.value=slider.value
        ctx.tryEdits([edit(slider.value)])
      }
      slider.onchange=()=>commit(slider.value)
      box.oninput=()=>{slider.value=box.value}
      scrub(control.firstChild,box,v=>{slider.value=v;ctx.tryEdits([edit(v)])},commit)
      control.append(div('value',slider,box))
    }else if(kind==='font')control.append(fonts(ctx.config,label,value,commit))
    else if(kind==='color'){
      control.append(colorControls(label,value,commit))
      wrapper.append(swatches(ctx,commit))
    }
    else if(kind==='text'){
      const input=make('input',{value,ariaLabel:label,onchange:()=>commit(input.value)})
      input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
      control.append(input)
    }else{
      const unit=kind==='weight'?'':'px'
      const number=Number.isFinite(n)?round(n):0
      const box=numeric(label,number,v=>commit(v+unit))
      if(!Number.isFinite(n)){
        box.value=''
        box.placeholder=trText('propertiesAuto')
      }
      if(Number.isFinite(n)){
        const grip=control.firstChild
        grip.title=trText('propertiesDragToAdjust')
        grip.onpointerdown=e=>{
          track(e,ev=>{
            const v=round(number+(ev.clientX-e.clientX)*(ev.shiftKey?10:1))
            if(!CSS.supports(key,v+unit))return
            box.value=v
            ctx.tryEdits([edit(v+unit)])
          },()=>commit(box.value+unit))
        }
      }
      control.append(div('value',box,make('small',{},unit)))
    }
  }
  function inspect(node){
    const {el,asset}=node
    const cs=css(el)
    const note=notes(ctx,node,breadcrumb(node))
    const images=ctx.images.panel(node)
    if(images)pane.append(images)
    const add=(section,key,label,kind)=>field(section,node,key,label,cs.getPropertyValue(key),model.get(el,key),kind)
    if(el.textContent.trim() || el.matches('input,textarea,img,picture')){
      const text=section(trText('groupsText'))
      ctx.text.panel(text,node)
      if(!el.matches('img,picture')){
      add(text,'font-family',trText('commandsFont'),'font')
      add(text,'font-size',trText('arrangeFontSize'))
      add(text,'font-weight',trText('commandsWeight'),'weight')
      add(text,'line-height',trText('commandsLineHeight'))
      add(text,'letter-spacing',trText('commandsTracking'))
      add(text,'color',trText('commandsColor'),'color')
      }
    }
    position(ctx,section(trText('propertiesPositionAndSize')))

    effects(ctx,node,section)
    pane.append(note)
    if(asset?.reason)section(trText('configArtwork')).append(make('small',{},asset.reason))
    else if(asset){
      const group=section(trText('configArtwork'))
      const values=readFilters(asset)
      const rows=[]
      for(const [key,label] of filters()){
        const t=model.tokens.get(asset.vars?.[key])
        const prop='filter.'+key
        field(group,node,prop,label,values[key],t)
        rows.push(elementRow(node,prop,label,values[key],null))
        if(t && scopes.get(prop+'|'+t.name))rows.push(variableRow(t,null))
      }
      const reset=btn(trText('propertiesReset'),()=>ctx.commit(rows),'reset')
      reset.className='reset'
      reset.title=trText('propertiesResetAllFourFilters')
      group.append(reset)
    }
    if(padding.some(k=>parseFloat(cs.getPropertyValue(k)))){
      const pad=section(trText('propertiesPadding'))
      padding.forEach((k,i)=>add(pad,k,[trText('propertiesTop'),trText('propertiesRight'),trText('propertiesBottom'),trText('arrangeLeft')][i]))
    }
    const radius=parseFloat(cs.borderRadius)
    const fill=cs.backgroundColor!=='rgba(0, 0, 0, 0)'
    if(radius || fill){
      const surface=section(trText('propertiesAppearance'))
      if(radius)add(surface,'border-radius',trText('commandsRadius'))
      if(fill)add(surface,'background-color',trText('commandsFill'),'color')
    }
  }
  function variable(t){
    const box=section(t.label)
    const value=model.value(t)
    const change=v=>ctx.commit([variableRow(t,v)])
    const kind=t.group.kind
    box.append(make('small',{},t.name+' · '+t.uses.size+trText('navigatorUses',t.uses.size)))
    if(t.group.id==='fontFamily')box.append(fonts(ctx.config,trText('commandsFont'),value,change))
    else if(kind==='color')box.append(colorControls(trText('commandsColor'),value,change),swatches(ctx,change))
    else if(/^-?[\d.]+rem$/.test(value))box.append(numeric(trText('propertiesPixels'),parseFloat(px(value,model.rootPx)),v=>change(Number((v/model.rootPx).toFixed(6))+'rem')),' px')
    else{
      const input=make('input',{value,ariaLabel:t.label,onchange:()=>change(input.value)})
      input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
      box.append(input)
    }
    box.append(btn(trText('propertiesReset'),()=>change(null),'reset'))
    for(const el of t.uses){
      const n=ctx.nodes.get(el)
      if(n) pane.append(btn(n.name,()=>{
        ctx.pick(n)
        el.scrollIntoView({block:'center',behavior:'instant'})
      }))
    }
  }
  function list(){
    if(ctx.legacy)pane.append(btn(ctx.config.importLabel,ctx.legacy))
    if(!draft.rows.length)pane.append(div('empty',trText('propertiesNoChangesInThis')))
    for(const row of draft.rows){
      const status=ctx.paint.missing.has(row.selector)?trText('review'):row.variable&&ctx.model.tokens.get(row.variable)?.original===row.to?trText('propertiesApplied'):''
      const hidden=draft.rows.some(r=>r.selector===row.selector&&r.status==='pending')
      const state=row.status==='pending'?trText('pending')+' · ':
        hidden&&row.property==='annotation'?trText('hiddenNote')+' · ':''
      const label=status+state+row.name+' · '+row.label
      const before=row.property==='effects'?describe(row.from):row.group?trText('propertiesGroup'):px(row.from,model.rootPx)
      const after=row.property==='effects'?describe(row.to):row.group?row.name:px(row.to,model.rootPx)
      const desc=div('',(row.variable?trText('propertiesVariable'):trText('propertiesElement'))+label,make('small',{},before+' → '+after))
      desc.title=row.selector
      desc.tabIndex=0
      desc.role='button'
      desc.ariaLabel=trText('orderPosition')+row.name
      desc.onclick=()=>{
        const token=row.variable&&[...model.tokens.values()].find(t=>t.scope===row.selector&&t.name===row.variable)
        const el=token?[...token.uses][0]:null
        const target=el?ctx.nodes.get(el):ctx.byId.get(row.selector)
        if(!target||ctx.paint.missing.has(row.selector))return ui.tell(trText('propertiesOriginalObjectUnavailableCheck'))
        if(!ctx.layers.allowed(target))return ui.tell(trText('propertiesUnlockOrRevealThis'))
        ctx.pick(target)
        const items=token?[...token.uses]:ctx.picked
        items[0]?.scrollIntoView({block:'center',inline:'center',behavior:'instant'})
        ctx.selection.flash(items)
      }
      desc.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')desc.click()}
      pane.append(div('change',desc,btn(trText('propertiesRevert')+label,()=>{
        draft.remove(row)
        ctx.refresh()
      },'reset',false)))
    }
  }
  function render(reset=false){
    const oldTop=scrollOffset
    propsTab.setAttribute('aria-pressed',String(!changes))
    editsTab.setAttribute('aria-pressed',String(changes))
    editsTab.textContent=trText('propertiesChanges')+draft.rows.length
    if(changes)list()
    else if(ctx.token)variable(ctx.token)
    else if(ctx.picked.length>1||ctx.units[0]?.virtual){
      if(ctx.units.length===1)breadcrumb(ctx.units[0])
      pane.append(div('crumbs',trText('propertiesSelected')+ctx.picked.length+trText('propertiesLayers')))
      position(ctx,section(trText('propertiesPositionAndSize')))
      ctx.arrange.controls(section)
      ctx.arrange.suggest(section)
    }else if(ctx.picked.length)inspect(ctx.nodes.get(ctx.picked[0]))
    else pane.append(div('empty',icon('cursor'),make('strong',{},ctx.preview?trText('propertiesPreview'):trText('propertiesSelectALayer')),
      ctx.preview?trText('propertiesInteractWithThePage'):trText('propertiesClickTextImagesOr')))
    if(!changes&&!ctx.token&&ctx.picked.length===1&&!ctx.units[0]?.virtual){
      ctx.arrange.suggest(section)
      ctx.arrange.controls(section)
    }
    scroller.replaceChildren(pane)
    if(oldTop)scroller.scrollTop=scrollOffset=reset?0:oldTop
  }
  return {render,show,select(){
    scopes.clear()
    show(false)
  }}
}
