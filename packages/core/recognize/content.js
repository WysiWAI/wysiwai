import {boxVisible,paintVisible,visibleText,visiblePseudo} from './visibility.js'
import {words} from './text.js'
import {graphic,labelOf} from './graphics.js'

const blocks='address,article,aside,blockquote,div,dl,fieldset,figure,footer,form,h1,h2,h3,h4,h5,h6,header,hr,main,nav,ol,p,pre,section,table,ul,li'
const structural='tr,td,th,tbody,thead,tfoot,caption'
const interactive='button,input,textarea,select,summary,[role=button],[role=tab],[role=menuitem]'

function hasPaintedChild(rec){
  return rec.children.some(meaningfulChild)
}

export function overlayLink(rec,byElement){
  if(rec.tag!=='a'||!rec.el.hasAttribute('href'))return null
  if(!['absolute','fixed'].includes(rec.style.position))return null
  if(visibleText(rec,byElement)||graphic(rec,byElement))return null
  if(paintVisible(rec))return null
  if(rec.children.some(c=>boxVisible(c)&&(paintVisible(c)||visibleText(c,byElement))))return null
  const parent=rec.parent
  if(!parent||!boxVisible(parent))return null
  const area=rec.box.width*rec.box.height
  const parentArea=parent.box.width*parent.box.height
  return area>=parentArea*.5?parent:null
}

export function button(rec,byElement){
  if(!boxVisible(rec)||rec.display==='contents')return false
  const form=rec.el.matches('input,textarea,select')
  const deepText=current=>current.children.some(child=>visibleText(child,byElement)||deepText(child))
  const visual=visibleText(rec,byElement)||graphic(rec,byElement)||paintVisible(rec)||
    form&&(rec.el.getAttribute('placeholder')||rec.el.value)||
    rec.el.matches(interactive)&&deepText(rec)
  if(!visual)return false
  if(rec.tag==='label'&&!rec.el.querySelector('input,textarea,select,button'))return true
  if(rec.el.matches(interactive))return true
  if(rec.el.getAttribute('role')==='link'&&rec.el.hasAttribute('href'))return true
  if(rec.tag==='a'&&rec.el.hasAttribute('href')){
    if(rec.el.querySelector('div,p,section,article,header,footer,nav,ul,ol,table,img,svg,video,canvas,picture,h1,h2,h3,h4,h5,h6'))return false
    if(rec.display==='inline'){
      const parent=rec.parent
      const outside=parent&&parent.el.textContent.trim()!==rec.el.textContent.trim()
      if(outside)return false
    }
    return true
  }
  const clickable=rec.el.hasAttribute('onclick')||rec.style.cursor==='pointer'&&rec.parent?.style.cursor!=='pointer'
  if(!clickable||!visibleText(rec,byElement))return false
  return !rec.children.some(c=>c.tag==='div'||c.tag==='p'||c.el.matches(blocks))
}

export function box(rec,byElement,configured){
  if(!boxVisible(rec))return false
  if(rec.display==='contents'){
    const role=rec.el.getAttribute('role')
    return !!(rec.el.hasAttribute('aria-label')||role&&!['none','presentation'].includes(role))
  }
  if(configured)return true
  if(rec.tag==='table')return paintVisible(rec)
  if(rec.tag==='iframe')return true
  if(rec.el.getAttribute('role')==='listitem')return paintVisible(rec)||rec.children.filter(boxVisible).length>1
  if(rec.tag==='li')return paintVisible(rec)
  if(rec.el.getAttribute('role')==='list'||rec.el.getAttribute('role')==='listbox')return paintVisible(rec)
  if(rec.tag==='ul'||rec.tag==='ol'){
    const markers=rec.style.listStyleType!=='none'&&rec.children.some(child=>child.display==='list-item'&&boxVisible(child))
    return paintVisible(rec)||markers
  }
  if(rec.tag==='article'&&!rec.parent){
    const padded=['Top','Right','Bottom','Left'].some(side=>parseFloat(rec.style['padding'+side])>0)
    if(padded)return true
  }
  if(rec.tag==='td'||rec.tag==='th')return paintVisible(rec)
  if(rec.tag==='tr'||rec.el.matches(structural))return paintVisible(rec)
  if(['flex','inline-flex'].includes(rec.display)&&!rec.el.matches('article,section,nav,header,aside,footer,main')){
    const kids=rec.children.filter(boxVisible)
    const controls=kids.length>=2&&kids.every(c=>c.el.matches('a,button,input,select,textarea,[role=button],[role=tab]')||c.el.hasAttribute('onclick')||c.style.cursor==='pointer')
    const content=kids.some(c=>!c.el.matches(blocks)&&!paintVisible(c))
    if(kids.length>=2&&!controls&&content)return true
  }
  return paintVisible(rec)
}

export function classify(rec,observation,textRoots,configured){
  if(!boxVisible(rec)&&rec.display!=='contents')return null
  if(rec.tag==='iframe'){
    let sameOrigin=false
    try{sameOrigin=!!rec.el.contentDocument?.body}catch{}
    return sameOrigin?{type:'box',name:labelOf(rec,observation.byElement),search:rec.el.title||''}:{type:'image'}
  }
  if(overlayLink(rec,observation.byElement))return {type:'overlay'}
  if(button(rec,observation.byElement)){
    const own=rec.el.getAttribute('aria-label')||rec.el.getAttribute('alt')||rec.el.title
    const pseudo=['::before','::after'].map(p=>visiblePseudo(rec,p,observation.byElement)).find(p=>p&&/[\p{L}\p{N}]/u.test(p.content))?.content
    const text=rec.el.matches('input,textarea,select')?rec.el.getAttribute('aria-label')||rec.el.placeholder||rec.el.value||rec.el.getAttribute('alt'):words(rec.el)
    return {type:'button',text:pseudo&&!text.trim()?pseudo:text,name:own||undefined}
  }
  const art=graphic(rec,observation.byElement)
  if(art?.kind==='image')return {type:'image',label:art.label}
  if(textRoots.has(rec))return {type:'text'}
  if(art?.kind==='text')return {type:'text'}
  if(box(rec,observation.byElement,configured))return {type:'box'}
  return null
}