import {trText as t} from '../locales/index.js'
import {make,div} from '../ui.js'
const layout=1
const clean=s=>s.replace(/[\r\n`<>]/g,' ')
// Both files carry this mark, so a copy that was edited or exported on another day can be told apart.
function source(items,notes){
  const text=JSON.stringify([items.map(g=>[g.name,g.value]),notes.map(({target:{places,...target},why,avoid})=>[target,why,avoid])])
  let a=0xdeadbeef,b=0x41c6ce57
  for(const c of text){
    const n=c.codePointAt(0)
    a=Math.imul(a^n,2654435761);b=Math.imul(b^n,1597334677)
  }
  return (a>>>0).toString(36).padStart(7,'0')+(b>>>0).toString(36).padStart(7,'0')
}
const stamp=(items,notes)=>`showflat layout ${layout}, source ${source(items,notes)}. Measured values. Change them in the editor and export again.`
export const tokens=(items,notes=[])=>'/* '+stamp(items,notes)+' */\n:root {\n'+items.map(g=>`  ${g.name}: ${g.value};`).join('\n')+'\n}\n'
export function design(items,notes=[],{pairs=new Map(),gone=[]}={}){
  const yaml=['---','version: alpha','name: Measured styles']
  const sections=new Map(['Overview','Colors','Typography','Layout','Elevation & Depth','Shapes','Components',"Do's and Don'ts"].map(k=>[k,[]]))
  const components=new Map(),why=new Map(),limits=[]
  const told=(name,{why:reason,avoid}={})=>{
    if(avoid)limits.push(`- Don't: ${clean(avoid)} (${name})`)
    return reason?['  - Why: '+clean(reason)]:[]
  }
  for(const [label,kinds] of Object.entries({colors:['Color'],typography:['Font','Size'],rounded:['Radius'],spacing:['Space']})){
    const group=items.filter(g=>kinds.includes(g.kind)&&(!['rounded','spacing'].includes(label)||/^\d+(\.\d+)?px$/.test(g.value)))
    if(!group.length)continue
    yaml.push(label+':')
    for(const g of group){
      const name=JSON.stringify(g.name.slice(2)),value=JSON.stringify(g.value)
      if(label==='typography')yaml.push(`  ${name}:`,`    ${g.kind==='Font'?'fontFamily':'fontSize'}: ${value}`)
      else yaml.push(`  ${name}: ${value}`)
    }
  }
  const whole=notes.find(e=>e.target.type==='page')
  if(whole?.why)sections.get('Overview').push(clean(whole.why))
  told('whole page',{avoid:whole?.avoid})
  for(const g of items){
    const uses=[]
    for(const [el,u] of g.uses){
      const description=clean(u.selector)+' ('+u.props.join(', ')+(g.kind==='Font'?', weight '+u.weight:'')+')'
      uses.push(description)
      if(el.matches('button,[role=button],article,[class*=card]')){
        if(!components.has(u.selector))components.set(u.selector,[])
        components.get(u.selector).push(u.props.join('/')+' '+clean(g.value))
      }
    }
    const title={Color:'Colors',Font:'Typography',Size:'Typography',Space:'Layout',Radius:'Shapes',Shadow:'Elevation & Depth'}[g.kind]
    sections.get(title).push(`- \`${g.name}\` = \`${clean(g.value)}\` · ${uses.length} · ${uses.join(', ')}`,...told('`'+g.name+'`',pairs.get(g)))
  }
  for(const e of notes)if(e.target.type==='part'){
    const name=e.target.selector
    if(!components.has(name))components.set(name,[])
    why.set(name,told(clean(name),e))
  }
  for(const [s,v] of components)sections.get('Components').push(`- ${[clean(s),...v.length?[v.join(', ')]:[]].join(' · ')}`,...why.get(s)||[])
  for(const {target,...e} of gone){
    const name=`\`${clean(target.value)}\`, no longer on the page`
    if(e.avoid)told(name,{avoid:e.avoid})
    if(e.why)limits.push(`- Past choice: ${clean(e.why)} (${name})`)
  }
  if(limits.length){
    sections.get("Do's and Don'ts").push(...limits)
    sections.get('Overview').push(...sections.get('Overview').length?['']:[],`Limits are listed under Do's and Don'ts (${limits.length}). Read them before changing a value.`)
  }
  const body=[...sections].filter(([,rows])=>rows.length)
  return [...yaml,'---','','<!-- '+stamp(items,notes)+' -->','',...body.flatMap(([k,rows])=>['## '+k,'',...rows,''])].join('\n')
}
function parts(s){
  const result=new Map()
  for(const [i,block] of s.split(/(?=^## )/m).entries()){
    const trimmed=block.trimEnd()
    if(!trimmed)continue
    let key=trimmed.startsWith('## ')?trimmed.split('\n')[0]:(i?'Section':'YAML')
    while(result.has(key))key+='*'
    result.set(key,trimmed)
  }
  return result
}
export function reconcile(box,old,next,chosen){
  box.replaceChildren()
  if(!old)return ()=>next
  const a=parts(old),b=parts(next),choices=[]
  for(const k of new Set([...a.keys(),...b.keys()])){
    const before=a.get(k)||'',after=b.get(k)||''
    const initial=chosen?.has(k)?chosen.get(k):!before
    const check=make('input',{type:'checkbox',checked:initial})
    check.onchange=()=>{chosen?.set(k,check.checked)}
    choices.push(()=>check.checked?after:before)
    if(before===after)continue
    const row=div('diff',make('strong',{},k),div('',t('swKeep')),make('pre',{},before),make('label',{},check,t('swNew')),make('pre',{},after))
    row.dataset.diff='';box.append(row)
  }
  return ()=>choices.map(f=>f()).filter(Boolean).join('\n\n')+'\n'
}
