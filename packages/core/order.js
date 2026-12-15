import {trText} from './locales/index.js'




import {css,elementRow} from './apply.js'
import {members} from './groups.js'
import {make} from './ui.js'

const verbs=()=>[
  [trText('orderBringToFront'),'front','M5 4h14M12 20V8m-5 5 5-5 5 5','⌥⌘]'],
  [trText('orderBringForward'),'forward','M12 20V6m-5 5 5-5 5 5','⌘]'],
  [trText('orderSendBackward'),'backward','M12 4v14m-5-5 5 5 5-5','⌘['],
  [trText('orderSendToBack'),'back','M12 4v12m-5-5 5 5 5-5M5 20h14','⌥⌘[']
]
const flexy=el=>/flex|grid/.test(css(el.parentElement).display)
const applies=el=>css(el).position!=='static'||flexy(el)
const zOf=el=>applies(el)&&css(el).zIndex!=='auto'?parseInt(css(el).zIndex)||0:0

function lifted(el){
  const cs=css(el)
  return cs.position!=='static'||cs.translate!=='none'||cs.transform!=='none'||cs.rotate!=='none'||cs.scale!=='none'||
    +cs.opacity<1||cs.filter!=='none'||(flexy(el)&&cs.zIndex!=='auto')?1:0
}
const overlap=(a,b)=>a.left<b.right-.5&&b.left<a.right-.5&&a.top<b.bottom-.5&&b.top<a.bottom-.5

function unsafe(el){
  for(const d of el.querySelectorAll('*')){
    const p=css(d).position
    if(p==='absolute'&&d.offsetParent&&!el.contains(d.offsetParent)&&d.offsetParent!==el)return true
  }
  return false
}

export function ordering(ctx){
  const name=el=>ctx.nodes.get(el)?.name||el.textContent.trim().slice(0,12)||el.localName
  function plan(kind,drop){
    const chosen=[...new Set((drop?[drop.source]:ctx.units).flatMap(members))].filter(el=>el.parentElement)
    if(!chosen.length)return null
    const byParent=new Map()
    for(const el of chosen){
      if(!byParent.has(el.parentElement))byParent.set(el.parentElement,[])
      byParent.get(el.parentElement).push(el)
    }
    const edits=[],notes=[]
    let changed=false
    for(const [parent,picked] of byParent){
      const kids=[...parent.children].filter(el=>el.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true})!==false&&
        !el.matches('wysiwai-paper'))
      const boxes=new Map(kids.map(el=>[el,el.getBoundingClientRect()]))
      const group=picked.filter(el=>boxes.has(el))
      for(let grew=true;grew;){
        grew=false
        for(const el of kids)if(!group.includes(el)&&group.some(g=>overlap(boxes.get(g),boxes.get(el)))){group.push(el);grew=true}
      }
      if(group.length<2){notes.push('「'+name(picked[0])+trText('orderHasNoOverlaps'));continue}
      const index=new Map(kids.map((el,i)=>[el,i]))
      const key=el=>[zOf(el),lifted(el),index.get(el)]
      const order=group.slice().sort((a,b)=>{const x=key(a),y=key(b);return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]})
      const next=order.slice()
      const mine=el=>picked.includes(el)
      if(drop){
        if(!next.includes(drop.target)){notes.push(trText('orderDragBetweenOverlappingLayers'));continue}
        next.splice(next.indexOf(drop.source.el),1)
        next.splice(next.indexOf(drop.target)+Number(drop.above),0,drop.source.el)
      }else if(kind==='front')next.splice(0,next.length,...order.filter(el=>!mine(el)),...order.filter(mine))
      else if(kind==='back')next.splice(0,next.length,...order.filter(mine),...order.filter(el=>!mine(el)))
      else if(kind==='forward'){
        for(let i=next.length-2;i>=0;i--)if(mine(next[i])&&!mine(next[i+1]))[next[i],next[i+1]]=[next[i+1],next[i]]
      }else for(let i=1;i<next.length;i++)if(mine(next[i])&&!mine(next[i-1]))[next[i],next[i-1]]=[next[i-1],next[i]]
      if(next.every((el,i)=>el===order[i])){
        notes.push('「'+name(picked[0])+trText('orderIsAlreadyAtThe')+(kind==='front'||kind==='forward'?trText('orderFront'):trText('orderBack')))
        continue
      }
      if(next.some(el=>ctx.nodes.has(el)&&!ctx.layers.allowed(ctx.nodes.get(el)))){notes.push(trText('orderUnlockOverlappingLayersFirst'));continue}
      const blocked=next.find(el=>!applies(el)&&unsafe(el))
      if(blocked){notes.push('「'+name(blocked)+trText('orderContainsExternallyPositionedObjects'));continue}
      changed=true
      next.forEach((el,i)=>{
        const node=ctx.nodes.get(el)||{el,name:name(el)}
        if(!applies(el))edits.push(elementRow(node,'position',trText('orderPosition'),'static','relative'))
        edits.push(elementRow(node,'z-index',trText('orderStack'),css(el).zIndex,String(i+1)))
      })
    }
    return {edits,notes,changed}
  }
  function run(kind,drop){
    const verb=drop?trText('orderReorder'):verbs().find(v=>v[1]===kind)[0]
    const result=plan(kind,drop)
    if(!result)return
    if(result.changed)ctx.commit(result.edits,null,verb)
    ctx.ui.tell(result.notes.length?result.notes.join('；'):verb)
  }
  function buttons(){
    const box=make('div',{className:'icons',role:'group',ariaLabel:trText('orderStack')})
    for(const [label,kind,d,keys] of verbs()){
      const b=make('button',{type:'button',title:label+' · '+keys,ariaLabel:label,onclick:()=>run(kind)})
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
      svg.setAttribute('viewBox','0 0 24 24')
      svg.setAttribute('aria-hidden','true')
      const path=document.createElementNS(svg.namespaceURI,'path')
      path.setAttribute('d',d)
      svg.append(path)
      b.append(svg)
      box.append(b)
    }
    return box
  }
  function key(e){
    if(!(e.metaKey||e.ctrlKey)||!['BracketRight','BracketLeft'].includes(e.code)||!ctx.units.length)return false
    const up=e.code==='BracketRight'
    run(e.altKey?(up?'front':'back'):(up?'forward':'backward'))
  }
  return {run,buttons,key,menu:()=>ctx.units.length?verbs().map(([label,kind])=>[label,()=>run(kind)]):[]}
}
