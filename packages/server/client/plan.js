// The browser can count actual matches. The writer independently checks the
// file, declaration boundaries and allowed values before touching source.
function origin(doc,el,property,width){
  const hits=[]
  let unknown=false,important=false
  const view=doc.defaultView
  function walk(rules,file,media=''){
    for(const rule of rules){
      if(rule.media&&rule.cssRules){
        if(view.matchMedia(rule.conditionText).matches)walk(rule.cssRules,file,media?'nested':rule.conditionText)
      }else if(rule.selectorText){
        const selector=rule.selectorText
        if(!rule.style.getPropertyValue(property)||!el.matches(selector))continue
        if(rule.style.getPropertyPriority(property))important=true
        hits.push({file,selector,media,unique:doc.querySelectorAll(selector).length===1})
      }else if(rule.styleSheet||rule.cssRules)unknown=true
    }
  }
  for(const sheet of doc.styleSheets){
    if(sheet.disabled||sheet.media.mediaText&&!view.matchMedia(sheet.media.mediaText).matches)continue
    try{walk(sheet.cssRules,sheet.href?decodeURIComponent(new URL(sheet.href).pathname.slice(1)):null,sheet.media.mediaText?'sheet':'')}
    catch{unknown=true}
  }
  if(important||el.style.getPropertyPriority(property))return {blocked:'important'}
  if(el.style.getPropertyValue(property))return width==='wide'?{}:{blocked:'inline'}
  const possible=hits.filter(h=>width==='wide'||h.media)
  if(!unknown&&possible.length===1&&possible[0].unique)return possible[0]
  return {}
}
export function annotate(s,doc){
  if(s.variant!=='default'||doc.versionName)return doc
  const rows=doc.elements.filter(r=>!s.paint.missing.has(r.selector)&&!r.property.startsWith('text.')&&
    !['annotation','image','alt','placeholder','display'].includes(r.property)&&s.byId.get(r.selector)?.el)
  if(!rows.length)return doc
  const elements=new Map()
  for(const r of rows){
    const n=s.byId.get(r.selector),el=n.el
    if(r.property.startsWith('filter.')&&(!n.asset||n.asset.target!==el||n.asset.split||n.asset.pseudo||n.asset.vars))continue
    const key=r.property.startsWith('filter.')?'filter':['x','y'].includes(r.property)?'translate':r.property
    const values=key==='effects'?r.layer==='self'&&r.styleValues:{[key]:['filter','translate'].includes(key)?el.style.getPropertyValue(key):r.to}
    if(values)elements.set(r,{el,values:{...values}})
  }
  try{
    s.paint.restore()
    for(const [row,{el,values}] of elements){
      const style=s.doc.defaultView.getComputedStyle(el)
      if(['x','y','width','height'].includes(row.property)&&style.display==='inline')values.display='inline-block'
      if(['width','height'].includes(row.property)&&style.boxSizing!=='border-box')values['box-sizing']='border-box'
      row.plan={tag:el.localName,values,rules:{}}
      for(const k in values)row.plan.rules[k]=origin(s.doc,el,k,s.viewport)
    }
  }finally{s.paint.render(s.draft.rows)}
  return doc
}
