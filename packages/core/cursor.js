export function pointer(ctx){
  const {doc,ui}=ctx
  const win=doc.defaultView
  const controller=new AbortController()
  const opts={capture:true,signal:controller.signal}
  let space=false,pan,moving=false,hover
  const sheet=doc.createElement('style')
  sheet.dataset.labCursor=''

  const root=':is(html,#lab-cursor):is(html,#lab-cursor)'
  sheet.textContent=root+' [data-wysiwai-hover]{cursor:move!important}'+
    ['move','grab','grabbing'].map(mode=>{
      const selector=root+'[data-lab-motion="'+mode+'"]'
      return selector+','+selector+' *{cursor:'+mode+'!important}'
    }).join('')
  doc.head.append(sheet)
  const saved=new Map()
  function clear(){
    for(const [el,value] of saved)el.style.setProperty('cursor',value,'important')
    saved.clear()
    hover?.removeAttribute('data-wysiwai-hover')
    hover=null
    doc.documentElement.removeAttribute('data-lab-motion')
  }
  function update(target){
    const cursor=pan?'grabbing':space?'grab':moving?'move':''
    const local=target&&ctx.picked.some(el=>el.contains(target))?target:null
    if(!cursor&&hover===local&&!doc.documentElement.hasAttribute('data-lab-motion'))return
    clear()
    if(ctx.preview||ctx.folded)return
    if(!cursor&&!local)return
    hover=local
    if(local)local.setAttribute('data-wysiwai-hover','')
    if(cursor)doc.documentElement.setAttribute('data-lab-motion',cursor)
    const targets=cursor?[...doc.querySelectorAll('[style*="cursor"]')]:[local]
    for(const el of targets){
      if(el.style.getPropertyPriority('cursor')!=='important')continue
      saved.set(el,el.style.cursor)
      el.style.setProperty('cursor',cursor||'move','important')
    }
  }
  function reset(){
    space=moving=false
    pan=null
    ui.canvas.removeAttribute('data-panning')
    clear()
  }
  function press(e){
    if(e.code!=='Space'||e.isComposing||ctx.preview||ctx.folded||ui.root.querySelector('dialog[open]'))return
    if(e.composedPath()[0]?.matches?.('input,textarea,select,button,summary,a,[role=button],[contenteditable=true]'))return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(space||moving)return
    space=true
    ui.canvas.dataset.panning='grab'
    update()
  }
  function down(e){
    if(!space||e.button!==0)return
    e.stopImmediatePropagation()
    e.preventDefault()
    pan={...ui.nav.dimensions(),x:e.screenX,y:e.screenY}
    const source=e.view===win?doc.documentElement:ui.canvas
    source.setPointerCapture(e.pointerId)
    ui.canvas.dataset.panning='grabbing'
    update()
  }
  function move(e){
    if(pan){
      e.stopImmediatePropagation()
      ui.nav.pan(pan.left+(pan.x-e.screenX)/pan.s,pan.top+(pan.y-e.screenY)/pan.s)
    }else if(!moving&&!space&&e.view===win&&!e.buttons)update(e.target)
  }
  for(const w of [win,window]){
    w.addEventListener('keydown',press,opts)
    w.addEventListener('keyup',e=>{
      if(e.code!=='Space'||!space)return
      space=false
      if(!pan)reset()
    },opts)
    w.addEventListener('pointermove',move,opts)
    for(const type of ['pointerup','pointercancel'])w.addEventListener(type,()=>{
      if(!pan)return
      pan=null
      if(!space)reset()
      else{ui.canvas.dataset.panning='grab';update()}
    },opts)
  }
  window.addEventListener('blur',()=>{if(space||pan)reset()},opts)
  for(const w of [win,ui.canvas])w.addEventListener('pointerdown',down,opts)
  return {
    clear,reset,update,
    beforeRender(){if(saved.size)clear()},
    afterRender(){if(moving&&!doc.documentElement.hasAttribute('data-lab-motion'))update()},
    drag(on){
      moving=on
      update()
    },
    dispose(){
      controller.abort()
      reset()
      sheet.remove()
    }
  }
}
