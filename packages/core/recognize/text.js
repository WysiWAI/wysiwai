import {visibleTextNodes,visiblePseudo,boxVisible,paintVisible,paintDeclared} from './visibility.js'

const compact=s=>String(s??'').replace(/\s+/g,' ').trim()
const blocks='address,article,aside,blockquote,div,dl,fieldset,figcaption,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hr,main,nav,ol,p,pre,section,table,ul,li'
const controls='button,input,textarea,select,summary,a[role=button],[role=button],[role=tab]'
const separators=/^[\s|｜/\\·•・—–\-–—,，、:：;；]+$/u

// Words that sit apart on the page need a space in their name. Inline pieces of one word do not.
const apart=(outer,display)=>/flex|grid/.test(outer)||!/^(inline|contents|ruby)/.test(display)?' ':''
export function words(el,limit=200){
  let text=''
  const style=n=>n.ownerDocument.defaultView.getComputedStyle(n).display
  function walk(node,outer){
    for(const child of node.childNodes){
      if(text.length>limit)return
      if(child.nodeType===3)text+=child.data
      if(child.nodeType!==1||child.matches('script,style,template'))continue
      if(child.localName==='br'){text+=' ';continue}
      const display=style(child)
      if(display==='none')continue
      const gap=apart(outer,display)
      text+=gap
      walk(child,display)
      text+=gap
    }
  }
  if(el)walk(el,style(el))
  return compact(text)
}

function ownVisibleText(rec){
  return visibleTextNodes(rec)
}

function flowChild(rec){
  if(!rec||rec.display==='contents')return true
  if(rec.el.matches(controls))return false
  if(rec.el.matches('img,svg,video,canvas,picture,iframe'))return false
  if(rec.el.matches(blocks))return false
  if(['block','flow-root','flex','grid','list-item','table','table-row','table-cell'].includes(rec.display))return false
  if(paintVisible(rec)||paintDeclared(rec))return false
  if(rec.display==='inline-block'){
    const pad=parseFloat(rec.style.paddingLeft)+parseFloat(rec.style.paddingRight)+
      parseFloat(rec.style.borderTopWidth)+parseFloat(rec.style.borderBottomWidth)
    if(pad>0)return false
  }
  const link=rec.tag==='a'&&rec.el.hasAttribute('href')&&rec.display==='inline'
  if(!link && (rec.el.hasAttribute('onclick')||rec.style.cursor==='pointer'&&rec.parent?.style.cursor!=='pointer'))return false
  return true
}

function canFlow(parent,byElement){
  if(!parent||parent.tag==='body'||parent.tag==='html')return false
  if(parent.el.matches('td,th'))return false
  if(/flex|grid/.test(parent.display))return false
  if(parent.el.matches(controls)&&parent.el.querySelector(':scope > br'))return false
  const direct=[...parent.el.childNodes].filter(n=>n.nodeType===3&&n.data.trim())
  const prose=direct.some(n=>!separators.test(compact(n.data)))
  const interactive=[...parent.el.children].some(child=>child.matches('a[href],button,input,select,textarea,summary,[role=button],[role=tab]')||child.hasAttribute('onclick'))
  if(interactive&&!prose)return false
  for(const child of parent.el.children){
    const rec=byElement.get(child)
    if(rec&&!boxVisible(rec))continue
    if(!flowChild(rec))return false
  }
  return true
}

function flowRoot(rec,byElement){
  let root=rec
  for(let parent=byElement.get(root.el.parentElement);canFlow(parent,byElement);parent=byElement.get(root.el.parentElement)){
    root=parent
  }
  return root
}

function pseudoText(rec,byElement){
  const values=[]
  for(const pseudo of ['::before','::after']){
    const p=visiblePseudo(rec,pseudo,byElement)
    if(p&&/[\p{L}\p{N}]/u.test(p.content))values.push([pseudo,p.content])
  }
  return values
}

function collect(rec,byElement,parts,elements){
  for(const node of rec.el.childNodes){
    if(node.nodeType===3){
      if(ownVisibleText(rec).includes(node)){
        parts.push(node.data)
        elements.add(node.parentElement)
      }else if(!node.data.trim())parts.push(' ')
      continue
    }
    if(node.nodeType!==1)continue
    if(node.localName==='br')parts.push(' ')
    const child=byElement.get(node)
    if(!child||!boxVisible(child))continue
    const gap=apart(rec.display,child.display)
    parts.push(gap)
    collect(child,byElement,parts,elements)
    parts.push(gap)
  }
}

export function visibleStringExcept(rec,byElement,skip){
  const parts=[]
  function walk(current){
    const pseudos=pseudoText(current,byElement)
    const before=pseudos.find(([p])=>p==='::before')
    if(before)parts.push(before[1])
    for(const node of current.el.childNodes){
      if(node.nodeType===3){
        if(ownVisibleText(current).includes(node))parts.push(node.data)
        else if(!node.data.trim())parts.push(' ')
        continue
      }
      if(node.nodeType!==1)continue
      const child=byElement.get(node)
      if(node.localName==='br')parts.push(' ')
      if(!child||!boxVisible(child)||skip(child))continue
      const gap=apart(current.display,child.display)
      parts.push(gap)
      walk(child)
      parts.push(gap)
    }
    const after=pseudos.find(([p])=>p==='::after')
    if(after)parts.push(after[1])
  }
  walk(rec)
  return compact(parts.join(''))
}

export const visibleString=(rec,byElement)=>visibleStringExcept(rec,byElement,()=>false)

export function textPlan(observation){
  const {records,byElement}=observation
  const planned=new Map()
  const add=(rec,piece)=>{
    const root=flowRoot(rec,byElement)
    if(!planned.has(root))planned.set(root,[])
    planned.get(root).push([rec,piece])
  }
  for(const rec of records){
    const own=ownVisibleText(rec)
    for(const node of own)add(rec,node)
    if(!own.length)for(const [pseudo,content] of pseudoText(rec,byElement))add(rec,{pseudo,content})
  }
  const result=[]
  for(const [root,pieces] of planned){
    if(!boxVisible(root))continue
    const elements=new Set()
    let text=''
    if(pieces.length===1&&pieces[0][0]===root&&pieces[0][1]?.nodeType===3){
      text=compact(pieces[0][1].data)
      elements.add(root.el)
    }else{
      const parts=[]
      const pseudo=pieces.some(([,piece])=>piece?.pseudo)?pseudoText(root,byElement):[]
      const before=pseudo.find(([p])=>p==='::before')
      if(before)parts.push(before[1])
      collect(root,byElement,parts,elements)
      const after=pseudo.find(([p])=>p==='::after')
      if(after)parts.push(after[1])
      text=compact(parts.join(''))
    }
    if(!text)continue
    if(!/[\p{L}\p{N}]/u.test(text))continue
    if(separators.test(text)&&text.length<=4)continue
    for(const [rec,piece] of pieces){
      elements.add(rec.el)
      if(piece?.el)elements.add(piece.el)
    }
    result.push({root,rec:root,text,fragments:pieces,textElements:[...elements]})
  }
  return result
}