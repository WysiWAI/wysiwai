import {members} from './groups.js'
import {layoutRows,geometry,elementRow} from './apply.js'
import {axes,gaps,parentBox,union,container} from './guides.js'
import {btn,div,make,options} from './ui.js'
import {px} from './export.js'

const directions=['左对齐','水平居中','右对齐','顶对齐','垂直居中','底对齐']
const shortcuts='LCRTMB'
const marks=(r,[a,b],i)=>[r[a],(r[a]+r[b])/2,r[b]][i]
const pos=(el,rows)=>geometry(el,rows)
function alignIcon(i){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox','0 0 24 24')
  const path=document.createElementNS(svg.namespaceURI,'path')
  const x=[4,12,20][i%3]
  const start=w=>x-(i%3)*w/2
  path.setAttribute('d','M'+x+' 2v20M'+start(14)+' 6h14v3h-14zM'+start(8)+' 15h8v3h-8z')
  if(i>=3)path.setAttribute('transform','matrix(0,1,1,0,0,0)')
  svg.append(path)
  return svg
}
export function arrangement(ctx){
  const {ui}=ctx
  let parent=false,axis=0
  const boxes=(items=ctx.units)=>items.map(n=>({...union([n.el.getBoundingClientRect()]),n}))
  function edits(n,i,delta){
    const k=i?'y':'x'
    return members(n).flatMap(el=>{
      const start=pos(el,ctx.draft.rows)
      return layoutRows(ctx.nodes.get(el),start,{[k]:start[k]+delta})
    })
  }
  function align(i,items=ctx.units,suggest=false){
    if(!items.length || (!parent && items.length<2))return
    const list=boxes(items)
    const ref=parent&&!suggest?parentBox(ctx.picked):union(list)
    const axis=i<3?0:1
    const at=r=>marks(r,axes[axis],i%3)
    ctx.commit(list.flatMap(r=>edits(r.n,axis,at(ref)-at(r))),null,
      (suggest?'建议 · ':'')+directions[i]+(parent&&!suggest?' · 父容器':' · 选区'))
    ui.tell(directions[i]+' · '+list.length+' 项')
  }
  function distribute(i,fixed,items=ctx.units,suggest=false){
    if(items.length<(fixed==null?3:2))return ui.tell('请多选几个对象')
    const {list,space}=gaps(boxes(items),i)
    const step=fixed??space
    if(!Number.isFinite(step)||step<0)return ui.tell('空间不足，请在整理间距中填入非负数值')
    const [a,b]=axes[i]
    let cursor=list[0][a]
    const rows=list.flatMap(r=>{
      const offset=cursor-r[a]
      cursor+=r[b]-r[a]+step
      return Math.abs(offset)<.001?[]:edits(r.n,i,offset)
    })
    const name=(suggest?'建议 · ':'')+(i?'纵向':'横向')+(fixed==null?'等距分布':'整理间距')+' · '+Number(step.toFixed(2))+' px'
    ctx.commit(rows,null,name)
    ui.tell(name)
    ctx.selection.show(gaps(boxes(items),i).lines,3500)
  }
  function suggest(section){
    const nodes=ctx.units.length===1&&ctx.units[0].children.length>1?ctx.units[0].children:ctx.units
    const list=boxes(nodes)
    const buttons=[]
    const add=(name,run,els)=>{const b=btn(name,run);b.onmouseenter=()=>ctx.selection.flash(els);buttons.push(b)}
    const els=nodes.flatMap(members)
    if(list.length>1){
      for(const i of [0,1]){
        const [a,b,c,d]=axes[i]
        const coords=list.map(r=>r[a])
        const error=Math.max(...coords)-Math.min(...coords)
        if(error>=.95&&error<=3.01)add((i?'顶':'左')+'边差 '+Math.round(error)+' px · 一键对齐',()=>align(i*3,nodes,true),els)
        if(list.length<3 || Math.max(...list.map(x=>x[c]))>=Math.min(...list.map(x=>x[d])))continue
        const {values}=gaps(list,i)
        const sorted=values.slice().sort((a,b)=>a-b)
        let mid=sorted[Math.floor(sorted.length/2)]
        const steps=levels('space')
        const near=steps.sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid))[0]
        if(Math.abs(near-mid)<=1)mid=near
        if(sorted[0]>=0&&sorted.at(-1)-sorted[0]>.5&&values.every(x=>Math.abs(x-mid)<=2)){
          add(values.map(x=>Math.round(x)).join('/')+' · 统一成 '+Number(mid.toFixed(1)),()=>distribute(i,mid,nodes,true),els)
        }
      }
    }
    const sizes=levels('fontSize')
    const text=els.filter(el=>ctx.nodes.get(el)?.text)
    if(text.length){
      const values=new Set(text.map(el=>parseFloat(el.ownerDocument.defaultView.getComputedStyle(el).fontSize)))
      const size=[...values][0]
      if(values.size===1&&!sizes.includes(size)){
        for(const v of [sizes.filter(x=>x<size).at(-1),sizes.find(x=>x>size)].filter(Boolean)){
          add('字号 '+size+' → '+v+' px',()=>ctx.commit(text.map(el=>elementRow(ctx.nodes.get(el),'font-size','字号',size+'px',v+'px')),null,'建议 · 字号'),text)
        }
      }
    }
    if(buttons.length)section('建议').append(...buttons)
  }
  function levels(id){
    const nums=[...ctx.model.tokens.values()].filter(t=>t.group.id===id).map(t=>px(ctx.model.value(t),ctx.model.rootPx))
      .filter(v=>/^[\d.]+px$/.test(v)).map(parseFloat)
    return [...new Set(nums)].sort((a,b)=>a-b)
  }
  function controls(section){
    const n=ctx.units.length
    if(!n)return
    const box=section('排列')
    const ref=options('对齐到',[{value:'selection',name:'对齐到选区'},{value:'parent',name:'对齐到父容器'}],parent?'parent':'selection',v=>{
      parent=v==='parent'
      ctx.props.render()
      if(parent)ctx.selection.flash([container(ctx.picked)])
    })
    const actions=div('actions',ref)
    if(n>1)actions.append(btn('编组',ctx.group))
    if(n===1&&ctx.units[0].virtual)actions.append(btn('改组名',()=>ctx.rename()),btn('取消编组',ctx.ungroup))
    const icons=div('icons')
    directions.forEach((name,i)=>{
      const b=btn(name,()=>align(i),null,false)
      b.disabled=n<2&&!parent
      b.title=name+' · '+shortcuts[i]
      b.append(alignIcon(i))
      icons.append(b)
    })
    box.append(actions,icons,ctx.order.buttons())
    if(n<2)return
    const buttons=div('actions')
    for(const i of [0,1]){
      const b=btn((i?'纵':'横')+'向分布',()=>distribute(i))
      b.disabled=n<3
      b.title=n<3?'至少选择三项':b.ariaLabel+' · '+(i?'V':'H')
      buttons.append(b)
    }
    const input=make('input',{type:'number',ariaLabel:'间距',min:0,step:'any',value:12})
    const apply=()=>input.value&&distribute(axis,+input.value)
    input.onkeydown=e=>{if(e.key==='Enter')apply()}
    box.append(buttons,div('actions',options('间距方向',[{name:'横向',value:'0'},{name:'纵向',value:'1'}],String(axis),v=>axis=+v),input,btn('整理间距',apply)))
  }
  function key(e){
    const cmd=e.ctrlKey||e.metaKey
    const k=e.key.toUpperCase()
    if(cmd&&k==='G')return e.shiftKey?ctx.ungroup():ctx.group()
    if(cmd&&k==='A')return ctx.select((ctx.units.at(-1)?.parent?.children||ctx.roots))
    if(cmd)return false
    if(k==='F2')return ctx.rename()
    if(shortcuts.includes(k)&&k.length===1)return align(shortcuts.indexOf(k))
    if(k==='H'||k==='V')return distribute(k==='H'?0:1)
    if(k==='P'){parent=!parent;ctx.props.render();return}
    if(k==='S')return ui.root.querySelector('[aria-label="间距"]')?.select()
    if(e.shiftKey&&['Digit1','Digit0'].includes(e.code)){
      ui.zoom.value=e.code==='Digit1'?'fit':'100%'
      ui.fit()
      return
    }
    return false
  }
  return {key,controls,suggest,menu:()=>ctx.units.length<2?[]:[
    ...directions.map((n,i)=>[n,()=>align(i)]),
    ['横向分布',()=>distribute(0)],['纵向分布',()=>distribute(1)],['整理间距',()=>key({key:'s'})]]}
}
