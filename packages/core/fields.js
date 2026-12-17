import {trText} from './locales/index.js'
import {make,track} from './ui.js'
import {round} from './apply.js'

export function numeric(label,value,change,extra={}){
  const box=make('input',{type:'number',ariaLabel:label,step:'any',value,...extra})
  let pending=false
  const update=()=>{
    pending=false
    if(!box.value || !box.checkValidity())box.value=value
    else if(value===''||+box.value!==+value)change(Number(box.value))
  }
  box.onchange=update
  box.onblur=()=>{if(pending)update()}
  box.onkeydown=e=>{
    if(e.key==='Enter'){box.blur();return}
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return
    e.preventDefault()
    const step=(e.key==='ArrowUp'?1:-1)*(Number(extra.step)||1)*(e.shiftKey?10:1)
    box.value=round(Math.max(extra.min??-Infinity,Math.min(extra.max??Infinity,+box.value+step)))
    pending=true
    box.dispatchEvent(new Event('input',{bubbles:true}))
  }
  return box
}
export function scrub(label,box,preview,commit){
  label.title=trText('fieldsDragToAdjustHold')
  label.onpointerdown=e=>{
    const start=Number(box.value)
    const step=Number(box.step)||1
    track(e,ev=>{
      const v=round(start+(ev.clientX-e.clientX)*step*(ev.shiftKey?10:1))
      box.value=Math.max(box.min||-Infinity,Math.min(box.max||Infinity,v))
      preview(+box.value)
    },()=>commit(+box.value))
  }
}
