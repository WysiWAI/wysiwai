import {trText} from './locales/index.js'
import {describe} from './effects/model.js'
import {upgrade} from './protocol.js'
export const px=(v,root)=>/^-?[\d.]+rem$/.test(v) ? Number((parseFloat(v)*root).toFixed(3))+'px' : v

export function report(page,viewport,rows,root){
  const variables=rows.filter(r=>r.variable)
  const elements=rows.filter(r=>!r.variable&&!r.group)
  const annotation=elements.filter(r=>r.property==='annotation').map(r=>({
    selector:r.selector,text:r.to,identity:r.identity,review:!!r.review,
    hidden:elements.some(e=>e.selector===r.selector&&e.status==='pending')
  }))
  const groups=rows.filter(r=>r.group).map(r=>({id:r.selector,...JSON.parse(r.to)}))
  const operations=[...new Set(rows.map(r=>r.action).filter(Boolean))]
  const lines=['# '+page+trText('exportChanges'),'',viewport==='wide'?trText('exportFullWidth'):viewport+'px','']
  for(const [group,items] of [[trText('exportVariables'),variables],[trText('exportElements'),elements]]){
    lines.push('## '+group+trText('itemOpen')+items.length+trText('exportItems',items.length),'')
    for(const r of items){
      const where=r.variable || r.selector
      if(r.property==='effects'){
        lines.push('- '+r.name+' · '+r.label+'　'+describe(r.from)+' → '+describe(r.to)+'　'+where)
        continue
      }
      lines.push('- '+r.name+' · '+(r.status==='pending'?trText('pending')+' · ':'')+r.label+'　'+px(r.from,root)+' → '+px(r.to,root)+'　`'+where+'`')
    }
    lines.push('')
  }
  if(groups.length)lines.push(trText('exportEditorGroups'),...groups.map(g=>'- '+(g.name||trText('exportSplitAutomaticGroup'))+' · '+(g.members?.length||0)+trText('arrangeItems',g.members?.length)))
  if(operations.length)lines.push(trText('exportOperations'),...operations.map(op=>'- '+op))
  return {markdown:lines.join('\n'),json:JSON.stringify(upgrade({schemaVersion:3,page,viewport,variables,elements,annotation,groups,operations,revision:0}),null,2)}
}

export function download(name,text,type){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}))
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
