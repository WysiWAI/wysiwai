import {match} from './core/recognize/identity.js'
import {material} from './core/materials.js'
import {dimensions,extent} from './core/apply.js'
// The browser can count actual matches. The writer independently checks the
// file, declaration boundaries and allowed values before touching source.
function familyOf(prop){
  if(prop==='padding'||prop.startsWith('padding-'))return 'padding'
  if(prop==='margin'||prop.startsWith('margin-'))return 'margin'
  if(prop.startsWith('border-')&&prop.endsWith('-width'))return 'border-width'
  if(prop.startsWith('border-')&&prop.endsWith('-color'))return 'border-color'
  return prop
}
function origin(doc,el,property,width){
  const hits=[]
  let unknown=false,important=false,responsive=false
  const view=doc.defaultView,fam=familyOf(property)
  function walk(rules,file,media='',active=true){
    for(const rule of rules){
      if(rule.media&&rule.cssRules){
        const ok=active&&view.matchMedia(rule.conditionText).matches
        walk(rule.cssRules,file,media?'nested':rule.conditionText,ok)
      }else if(rule.selectorText){
        const selector=rule.selectorText
        if(!el.matches(selector))continue
        if(!active){
          for(let i=0;i<rule.style.length;i++)if(familyOf(rule.style[i])===fam){responsive=true;break}
          continue
        }
        if(!rule.style.getPropertyValue(property))continue
        if(rule.style.getPropertyPriority(property))important=true
        hits.push({file,selector,media,unique:doc.querySelectorAll(selector).length===1})
      }else if(rule.styleSheet||rule.cssRules)unknown=true
    }
  }
  for(const sheet of doc.styleSheets){
    if(sheet.disabled)continue
    const sheetActive=!sheet.media.mediaText||view.matchMedia(sheet.media.mediaText).matches
    try{walk(sheet.cssRules,sheet.href?decodeURIComponent(new URL(sheet.href).pathname.slice(1)):null,sheet.media.mediaText?'sheet':'',sheetActive)}
    catch{unknown=true}
  }
  if(important||el.style.getPropertyPriority(property))return {blocked:'important'}
  if(el.style.getPropertyValue(property))return width==='wide'?{responsive}:{blocked:'inline'}
  const possible=hits.filter(h=>width==='wide'||h.media)
  if(!unknown&&possible.length===1&&possible[0].unique)return {...possible[0],responsive}
  return responsive?{responsive}:{}
}
function breakpoints(doc){
  const points=new Set()
  function walk(rules){
    for(const rule of rules){
      if(rule.media){
        for(const [,type,n] of rule.conditionText.matchAll(/(max|min)-width:\s*(\d+)px/gi))points.add(Number(n)-(type==='min'?1:0))
      }
      if(rule.cssRules)walk(rule.cssRules)
    }
  }
  for(const sheet of doc.styleSheets)try{if(!sheet.disabled)walk(sheet.cssRules)}catch{}
  return [...points]
}
// Measure the actual canvas synchronously without disposing the session,
// replacing its draft history or moving focus to another viewport.
function measure(s,views,visit){
  const frame=s.ui.frame,win=s.doc.defaultView
  const {width}=frame.style,{scrollX,scrollY}=win
  try{
    s.paint.restore()
    for(const v of views){
      frame.style.width=(v.viewport==='wide'?window.innerWidth:Number(v.viewport))+'px'
      v.width=win.innerWidth
      visit(v,win)
      s.paint.restore()
    }
  }finally{
    frame.style.width=width
    s.paint.render(s.draft.rows)
    win.scrollTo({left:scrollX,top:scrollY,behavior:'instant'})
  }
}
export function annotate(s,doc){
  if(doc.versionName)return doc
  doc.points=breakpoints(s.doc)
  measure(s,[doc,...doc.otherViews],(v,win)=>{
    if(v.variant!=='default')return
    const key='wysiwai:'+JSON.stringify([s.page,v.viewport+'@'+v.variant])
    if(v!==doc)v.revision=Number(s.storage.getItem(key+':revision')||0)
    const plans=[]
    for(const r of v.elements){
      const el=match(s.doc,r)
      if(!el){r.review=true;continue}
      if(r.name===r.selector)r.name=s.nodes.get(el)?.name||el.textContent.trim().slice(0,32).replace(/[\uD800-\uDBFF]$/,'')||el.localName
      if(v.viewport==='wide')delete r.review
      if(r.property.startsWith('text.')||['annotation','image','alt','placeholder','display'].includes(r.property))continue
      const asset=r.property.startsWith('filter.')&&material(el,s.config)
      if(r.property.startsWith('filter.')&&(!asset||asset.target!==el||asset.split||asset.pseudo||asset.vars))continue
      const k=asset?'filter':['x','y'].includes(r.property)?'translate':r.property
      const values=k==='effects'?r.layer==='self'&&r.styleValues:{[k]:r.to}
      if(!values)continue
      const style=win.getComputedStyle(el)
      const from=style.getPropertyValue(k)
      if(from&&!['translate','filter','width','height'].includes(k))r.from=from
      r.plan={tag:el.localName,values:{...values},rules:{},expected:{}}
      if(['x','y','width','height'].includes(r.property)&&style.display==='inline')r.plan.values.display='inline-block'
      if(['width','height'].includes(r.property))Object.assign(r.plan.values,dimensions(el,r.property,r.to))
      for(const prop in r.plan.values)r.plan.rules[prop]=origin(s.doc,el,prop,v.viewport)
      plans.push([r,el])
    }
    s.paint.render([...v.variables,...v.elements])
    for(const [row,el] of plans){
      const {plan,property}=row
      if(['width','height'].includes(property)&&Math.abs(extent(el)[property]-parseFloat(row.to))>.1){
        row.review=true
        delete row.plan
        continue
      }
      const cs=win.getComputedStyle(el)
      for(const prop in plan.values){
        plan.expected[prop]=cs.getPropertyValue(prop)
        if(['width','height','translate','filter','backdrop-filter'].includes(prop))plan.values[prop]=el.style.getPropertyValue(prop)||plan.expected[prop]
      }
    }
  })
  return doc
}
export function verify(s,checks){
  const failed=[]
  const views=[...new Set(checks.map(c=>c.viewport))].map(viewport=>({viewport}))
  measure(s,views,({viewport},win)=>{
    checks.forEach(({viewport:width,selector,expected,identity},index)=>{
      if(width!==viewport)return
      let el=null
      try{el=s.doc.querySelector(selector)}catch{}
      if(!el&&identity)el=match(s.doc,{selector,identity})
      if(!el||Object.entries(expected).some(([k,v])=>win.getComputedStyle(el).getPropertyValue(k)!==v))failed.push(index)
    })
  })
  return {failed}
}
