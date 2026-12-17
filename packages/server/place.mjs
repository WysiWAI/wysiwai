// Finds the tag in the HTML file that a selector from the open page points at.
// A path has to lead to the same tag with the same label and words, or nothing is found.
export function place(page,row,{attribute,decode}){
  const owner=id=>{const found=page.nodes.filter(n=>attribute(n,'id')?.value===id);return found.length===1?found[0]:null}
  const alone=/^#([a-z_][\w-]*)$/i.exec(row.selector)?.[1]
  if(alone)return owner(alone)
  let node=null
  for(const part of row.selector.split(' > ')){
    const id=/^#([a-z_][\w-]*)$/i.exec(part)?.[1],step=/^([a-z][\w-]*):nth-of-type\((\d+)\)$/.exec(part)
    if(!node&&id)node=owner(id)
    else if(step&&(node||step[1]==='body'))node=page.nodes.filter(n=>n.tag===step[1]&&(!node||n.parent===node))[step[2]-1]
    else return null
    if(!node)return null
  }
  const words=page.text.filter(n=>n.start>node.start&&n.end<=node.end).map(n=>decode(n.raw)).join('').trim().replace(/\s+/g,' ').slice(0,80)
  const label=attribute(node,'aria-label')?.value||attribute(node,'alt')?.value||''
  return row.fingerprint===[node.tag,label,words].join('|')?node:null
}
