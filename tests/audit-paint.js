

const urlBg=cs=>/url\(/.test(cs.backgroundImage)
const near=(a,b)=>['left','top','width','height'].every(k=>Math.abs(a[k]-b[k])<1.5)
const clsOf=el=>String(el.className?.baseVal??el.className??'')

function paints(el,cs,win){
  const why=[]
  if(cs.backgroundColor!=='rgba(0, 0, 0, 0)')why.push('底色')
  const border=['Top','Right','Bottom','Left'].some(s=>parseFloat(cs['border'+s+'Width'])>0&&cs['border'+s+'Style']!=='none')
  if(border)why.push('边框')
  if(cs.boxShadow!=='none')why.push('阴影')
  if(cs.backgroundImage!=='none')why.push(urlBg(cs)?'背景图':'渐变')
  if(cs.borderImageSource!=='none')why.push('边图')
  if(cs.maskImage&&cs.maskImage!=='none'||cs.webkitMaskImage&&cs.webkitMaskImage!=='none')why.push('镂空图')
  for(const p of ['::before','::after']){
    const c=win.getComputedStyle(el,p)
    if(c.content==='none'||c.content==='normal')continue
    if(c.backgroundImage!=='none'||c.backgroundColor!=='rgba(0, 0, 0, 0)'||c.borderImageSource!=='none')why.push(p+'画面')
  }
  return why
}

function shown(el,win){
  for(let p=el;p;p=p.parentElement){
    if(p.hidden)return false
    const c=win.getComputedStyle(p)
    if(c.display==='none'||c.opacity==='0')return false
  }
  return win.getComputedStyle(el).visibility==='visible'
}

export function looksImage(el,cs){
  if(el.matches('img,svg,picture,canvas,video'))return true
  const mask=cs.maskImage&&cs.maskImage!=='none'||cs.webkitMaskImage&&cs.webkitMaskImage!=='none'
  const text=(el.textContent||'').trim()
  return (urlBg(cs)||mask)&&text.length<=2&&!el.children.length
}

export function audit(session){
  const {nodes,doc}=session
  const win=doc.defaultView

  const art=new Set()
  for(const n of nodes.values())for(const t of [n.asset?.target,...(n.asset?.targets||[])])if(t&&t!==n.el)art.add(t)
  const missing=[],wrong=[]
  for(const el of doc.body.querySelectorAll('*')){
    if(el.closest('wysiwai-paper,[data-wysiwai]'))continue
    const r=el.getBoundingClientRect()
    if(r.width<=2||r.height<=2||!shown(el,win))continue
    const cs=win.getComputedStyle(el)
    const why=paints(el,cs,win)
    const n=nodes.get(el)
    const inArt=[...art].some(a=>a.contains(el))
    if(why.length&&!n&&!inArt){
      let covered=false
      for(let p=el.parentElement;p&&!covered;p=p.parentElement)covered=nodes.has(p)&&near(p.getBoundingClientRect(),r)
      for(const c of el.querySelectorAll('*')){if(covered)break;covered=nodes.has(c)&&near(c.getBoundingClientRect(),r)}
      if(!covered)missing.push({el,tag:el.localName,cls:clsOf(el),why:why.join('+'),size:Math.round(r.width)+'×'+Math.round(r.height),text:(el.textContent||'').trim().replace(/\s+/g,' ').slice(0,12)})
    }
    if(n&&looksImage(el,cs)&&n.type!=='image')wrong.push({el,name:n.name,type:n.type,tag:el.localName,cls:clsOf(el)})
  }

  const buried=[]
  const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT)
  for(let t=walker.nextNode();t;t=walker.nextNode()){
    const words=t.textContent.trim()
    const host=t.parentElement
    if(!words||!host||host.closest('wysiwai-paper,[data-wysiwai],script,style,template')||!shown(host,win))continue
    const range=doc.createRange()
    range.selectNodeContents(t)
    const box=range.getBoundingClientRect()
    if(box.width<=1||box.height<=1)continue
    let owner=host
    while(owner&&!nodes.has(owner))owner=owner.parentElement
    const n=owner&&nodes.get(owner)
    if(!n||!n.leaf&&owner!==host)buried.push({el:host,text:words.slice(0,12),owner:n?.name||'（无）'})
  }
  const kinds={}
  for(const m of missing){
    const k=m.tag+'.'+(m.cls.split(' ')[0]||'')+' ['+m.why+']'
    ;(kinds[k]=kinds[k]||[]).push(m.text||m.size)
  }
  return {
    nodes:nodes.size,missing:missing.length,wrongType:wrong.length,buried:buried.length,
    buriedText:buried.slice(0,12).map(b=>b.text+' → '+b.owner),
    missingKinds:Object.entries(kinds).map(([k,v])=>k+' ×'+v.length+'：'+v.slice(0,3).join('｜')),
    wrongTypes:wrong.map(w=>w.name+'（'+w.type+'，'+w.tag+'.'+(w.cls.split(' ')[0]||'')+'）'),
    items:{missing,wrong,buried}
  }
}
