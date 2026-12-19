import {make} from './ui.js'

export function mirror(title){
  const frame=make('iframe',{title,tabIndex:-1})
  frame.inert=true
  frame.setAttribute('aria-hidden','true')
  frame.style.pointerEvents='none'
  return frame
}

export function snapshot(doc){
  const page=doc.documentElement.cloneNode(true)
  page.removeAttribute('data-lab-motion')
  const stripAttrs=el=>{
    for(const attr of el.getAttributeNames()){
      if(attr.startsWith('on')||attr==='autofocus')el.removeAttribute(attr)
      else if(/^(?:href|src|xlink:href|action|formaction)$/i.test(attr)&&/^\s*javascript:/i.test(el.getAttribute(attr)||''))el.removeAttribute(attr)
    }
  }
  stripAttrs(page)
  for(const el of page.querySelectorAll('script,iframe,object,embed,base,meta[http-equiv],link:not([rel=stylesheet]),[data-lab-cursor]'))el.remove()
  for(const n of page.querySelectorAll('*')){
    stripAttrs(n)
    if(n.localName==='img')n.loading='eager'
  }
  const base=doc.createElement('base')
  base.href=doc.baseURI
  const csp=doc.createElement('meta')
  csp.httpEquiv='Content-Security-Policy'
  csp.content="script-src 'none'"
  let head=page.querySelector('head')
  if(!head){head=doc.createElement('head');page.prepend(head)}
  head.prepend(csp,base)
  return page
}
export function fill(frame,page){
  const dest=frame.contentDocument
  if(!dest)return
  dest.replaceChild(dest.importNode(page,true),dest.documentElement)
  const style=dest.createElement('style')
  style.textContent='html,body,*{scroll-behavior:auto!important;scrollbar-width:none!important;animation-play-state:paused!important;transition:none!important}'
  ;(dest.head||dest.documentElement).append(style)
  return dest
}
