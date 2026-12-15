import {btn,div,make,options} from './ui.js'
import {preference,trText} from './locales/index.js'

export function settings(app,frame,translate){
  const media=matchMedia('(prefers-color-scheme: dark)')
  let theme='auto'
  try{theme=localStorage.getItem('wysiwai.theme')||theme}catch{}
  function apply(){
    const system=media.matches?'dark':'light'
    frame.style.colorScheme=system
    app.dataset.mode=theme==='auto'?system:theme
  }
  media.addEventListener('change',apply)
  apply()
  const panel=div('settings')
  panel.hidden=true
  const toggle=btn('',()=>open(panel.hidden),'gear',false)
  toggle.dataset.settings=''
  function open(on){
    panel.hidden=!on
    toggle.setAttribute('aria-expanded',String(on))
    if(on)panel.style.top=toggle.getBoundingClientRect().bottom+6+'px'
  }
  open(false)
  const labels=[]
  function row(key,items,value,change){
    const caption=make('span')
    const select=options('',items.map(([value])=>({value})),value,change)
    select.dataset[key]=''
    labels.push(()=>{
      select.ariaLabel=select.title=caption.textContent=trText(key)
      items.forEach(([,id],i)=>select.options[i].textContent=trText(id))
    })
    panel.append(make('label',{},caption,select))
  }
  function refresh(){
    toggle.title=toggle.ariaLabel=trText('settings')
    labels.forEach(fn=>fn())
  }
  row('language',[['auto','system'],['zh-CN','chinese'],['en','english']],preference(),next=>{
    translate(next)
    refresh()
  })
  row('theme',[['auto','system'],['light','light'],['dark','dark']],theme,next=>{
    theme=next
    try{localStorage.setItem('wysiwai.theme',theme)}catch{}
    apply()
  })
  refresh()
  const el=div('preferences',toggle,panel)
  for(const select of panel.querySelectorAll("select"))select.addEventListener("change",()=>select.focus())
  el.onkeydown=e=>{
    if(e.key==='Escape'&&!panel.hidden){
      e.stopPropagation()
      open(false)
      toggle.focus()
    }
  }
  el.onfocusout=e=>{if(!el.contains(e.relatedTarget))open(false)}
  const outside=e=>{if(!el.contains(e.target))open(false)}
  app.addEventListener('pointerdown',outside,true)
  const systemLanguage=()=>{if(preference()==='auto')translate('auto')}
  window.addEventListener('languagechange',systemLanguage)
  return {el,dispose(){
    window.removeEventListener('languagechange',systemLanguage)
    media.removeEventListener('change',apply)
  }}
}
