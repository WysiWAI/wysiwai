import {upgrade} from '../protocol/index.js'
export const px=(v,root)=>/^-?[\d.]+rem$/.test(v) ? Number((parseFloat(v)*root).toFixed(3))+'px' : v

export function report(page,viewport,rows,root){
  const variables=rows.filter(r=>r.variable)
  const elements=rows.filter(r=>!r.variable&&!r.group)
  const groups=rows.filter(r=>r.group).map(r=>({id:r.selector,...JSON.parse(r.to)}))
  const operations=[...new Set(rows.map(r=>r.action).filter(Boolean))]
  const lines=['# '+page+' · 改动单','',viewport==='wide'?'宽屏原宽':viewport+'px','']
  for(const [group,items] of [['设计变量',variables],['元素',elements]]){
    lines.push('## '+group+'（'+items.length+' 项）','')
    for(const r of items){
      const where=r.variable || r.selector
      lines.push('- '+r.name+' · '+r.label+'　'+px(r.from,root)+' → '+px(r.to,root)+'　`'+where+'`')
    }
    lines.push('')
  }
  if(groups.length)lines.push('## 设计分组（仅样板间）',...groups.map(g=>'- '+(g.name||'拆分自动组')+' · '+(g.members?.length||0)+' 项'))
  if(operations.length)lines.push('## 操作',...operations.map(op=>'- '+op))
  return {markdown:lines.join('\n'),json:JSON.stringify(upgrade({schemaVersion:3,page,viewport,variables,elements,groups,operations,revision:rows.length}),null,2)}
}

export function download(name,text,type){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}))
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
}
