import {trText} from './locales/index.js'
import {union,align,neighbors,measure,coversText} from './guides.js'
import {geometry,layoutRows,extent} from './apply.js'
import {hit,enclosed,selector} from './recognize/layers.js'
import {div,track} from './ui.js'

const coords=(x,y)=>({left:x+'px',top:y+'px'})
const directions=['nw','n','ne','e','se','s','sw','w']
const multi=e=>e.shiftKey || e.metaKey || e.ctrlKey
const inside=(r,x,y)=>x>=r.left && y>=r.top && x<=r.right && y<=r.bottom

export function selection(ctx){
  const {doc,ui}=ctx
  const {overlay,frame,canvas}=ui
  const win=doc.defaultView
  const controller=new AbortController()
  const opts={capture:true,signal:controller.signal}
  let hover=null, band=null, guides=[], flashes=[], flashTimer, active=false
  let measureTimer,disabled=false,cancelDrag,again
  let hoverFrame=0
  let guideX=0,guideY=0,labelSpot
  const show=(lines,ms=1400)=>{
    clearTimeout(measureTimer)
    guideX=win.scrollX
    guideY=win.scrollY
    guides=lines
    paint()
    measureTimer=setTimeout(()=>{guides=[];paint()},ms)
  }
  const scale=()=>frame.getBoundingClientRect().width/win.innerWidth
  function paint(){
    overlay.replaceChildren()
    if(ctx.preview || ctx.folded || !win.innerWidth)return
    const screen=canvas.getBoundingClientRect()
    const view=frame.getBoundingClientRect()
    const s=scale()
    const x=v=>view.left-screen.left+v*s
    const y=v=>view.top-screen.top+v*s
    function put(cls,left,top,text){
      const item=div(cls,text)
      Object.assign(item.style,coords(left,top))
      overlay.append(item)
      return item
    }
    function outline(cls,r){
      const box=put(cls,x(r.left),y(r.top))
      box.style.width=(r.right-r.left)*s+'px'
      box.style.height=(r.bottom-r.top)*s+'px'
      return box
    }
    for(const el of ctx.proposals?.marks()||[])outline('proposal-mark',el.getBoundingClientRect()).append(div('proposal-tag',trText('aiMark')))
    if(band)outline('band',band)
    for(const el of flashes)outline('flash',el.getBoundingClientRect())
    if(hover?.el.isConnected && !ctx.picked.includes(hover.el) && !active){
      const r=hover.el.getBoundingClientRect()
      outline('outline',r)
      put('tag',Math.max(0,x(r.left)),Math.max(0,y(r.top)-20),hover.name)
    }
    const rects=ctx.picked.map(el=>el.getBoundingClientRect())
    if(!rects.length)return
    for(const r of rects)outline('selected',r)
    const box=union(rects)
    if(rects.length>1)outline('outline',box)
    const side=rects.length>1?Infinity:Math.min(box.width,box.height)*s
    const gap=side<48?6:0
    const only=ctx.picked.length===1&&ctx.nodes.get(ctx.picked[0])?.type==='text'&&box.width*s>=48
    for(const dir of directions){
      const wing=only&&/^[ew]$/.test(dir)
      if(!wing&&(side<16||gap&&dir.length===1))continue
      const lx=dir.includes('w')?box.left:dir.includes('e')?box.right:box.left+box.width/2
      const ty=dir.includes('n')?box.top:dir.includes('s')?box.bottom:box.top+box.height/2
      const dx=dir.includes('w')?-gap:dir.includes('e')?gap:0
      const dy=dir.includes('n')?-gap:dir.includes('s')?gap:0
      const handle=put('handle',x(lx)+dx,y(ty)+dy)
      handle.dataset.handle=dir
      handle.title=trText('selectionDragToResize')
      handle.style.cursor=dir+'-resize'
    }

    const self={left:x(box.left)-6,top:y(box.top)-6,right:x(box.right)+6,bottom:y(box.bottom)+6}

    const taken=rects.map(r=>({left:x(r.left)-6,top:y(r.top)-6,right:x(r.right)+6,bottom:y(r.bottom)+6}))
    const clash=r=>r.left<0||r.top<0||r.right>screen.width||r.bottom>screen.height||
      taken.some(t=>r.left<t.right&&t.left<r.right&&r.top<t.bottom&&t.top<r.bottom)
    function place(item,spots){
      const w=item.offsetWidth,h=item.offsetHeight
      for(const [l,t] of spots){
        const r={left:l,top:t,right:l+w,bottom:t+h}
        if(clash(r))continue
        Object.assign(item.style,coords(l,t))
        taken.push(r)
        return true
      }
      item.remove()
      return false
    }

    const equal=guides.filter(g=>g.kind==='equal')
    const drawn=guides.filter(g=>g.kind!=='near'||!equal.some(e=>e.vertical===g.vertical&&Math.abs(e.start-g.start)<.6&&Math.abs(e.end-g.end)<.6))
    for(const g of drawn){
      const left=x((g.vertical?g.dest:g.start)+guideX-win.scrollX)
      const top=y((g.vertical?g.start:g.dest)+guideY-win.scrollY)
      const length=(g.end-g.start)*s
      const line=put('guide '+g.kind,left,top)
      line.style.width=(g.vertical?1:length)+'px'
      line.style.height=(g.vertical?length:1)+'px'
      if(g.distance==null)continue
      const tag=put('distance '+g.kind,0,0,g.distance+' px')
      tag.dataset.px=g.distance
      const w=tag.offsetWidth,h=tag.offsetHeight

      const atStart=g.vertical?Math.abs(top-self.top-6)<2||Math.abs(top-self.bottom+6)<2:Math.abs(left-self.left-6)<2||Math.abs(left-self.right+6)<2
      const spots=g.vertical
        ?[[left+4,top+length/2-h/2],[left-4-w,top+length/2-h/2],atStart?[left-w/2,top+length+4]:[left-w/2,top-h-4]]
        :[[left+length/2-w/2,top-h-3],[left+length/2-w/2,top+3],atStart?[left+length+4,top-h/2]:[left-w-4,top-h/2]]
      place(tag,spots)
    }
    if(!hover || active || ctx.picked.includes(hover.el)){
      const {width,height}=ctx.picked.length===1?extent(ctx.picked[0]):box
      const size=Math.round(width)+' × '+Math.round(height)
      const text=ctx.picked.length>1?ctx.picked.length+trText('selectionItems')+size:size
      const tag=put('tag',0,0,text)
      const below=y(box.bottom)+8,above=y(box.top)-tag.offsetHeight-8
      const end=x(box.right)-tag.offsetWidth
      const start=x(box.left),top=y(box.top),gap=8
      const spots=guides.length?[[start,below],[end,below],[start,above],[end,above]]:[[start,above],[end,above],[start,below],[end,below]]
      if(!active&&!guides.length){
        const w=tag.offsetWidth,h=tag.offsetHeight
        const free=([l,t])=>!clash({left:l,top:t,right:l+w,bottom:t+h})&&!coversText(doc,(l-x(0))/s,(t-y(0))/s,w/s,h/s)
        // One click paints several times over, so the same question is only asked once.
        const key=[ctx.nodes.size,win.scrollX,win.scrollY,s,w,start,end,above,below].join()
        if(labelSpot?.key!==key)labelSpot={key,open:[...spots,[x(box.right)+gap,top],[start-w-gap,top]].find(free)}
        if(labelSpot.open)spots.unshift(labelSpot.open)
      }
      const ok=place(tag,spots)
      if(!ok&&!guides.length)put('tag',Math.max(0,x(box.left)),Math.max(0,y(box.top)-24),text)
    }
  }
  function flash(els){
    flashes=[...els]
    clearTimeout(flashTimer)
    paint()
    flashTimer=setTimeout(()=>{
      flashes=[]
      paint()
    },1150)
  }
  function starts(){
    return ctx.picked.map(el=>({node:ctx.nodes.get(el),start:geometry(el,ctx.draft.rows)}))
  }
  const moved=(list,dx,dy)=>list.flatMap(({node,start})=>layoutRows(node,start,{x:start.x+dx,y:start.y+dy}))
  function resize(e){
    const dir=e.target.dataset.handle
    if(!dir)return
    const group=starts()
    const s=scale()
    let edits=[]
    active=true
    // Words follow the width of their box and the box grows to fit them. Only the top and bottom set a height.
    const loose=/[ew]/.test(dir)?group.flatMap(({node})=>ctx.text.unbreak(node)):[]
    const fits=node=>dir.length===2&&node.type==='text'&&!node.painted
    const tall=group.filter(({node})=>fits(node)).flatMap(({node})=>ctx.draft.rows.filter(r=>r.property==='height'&&r.selector===selector(node.el)).map(r=>({...r,to:null})))
    track(e,ev=>{
      const dx=Math.round((ev.clientX-e.clientX)/s)
      const dy=Math.round((ev.clientY-e.clientY)/s)
      edits=group.flatMap(({node,start})=>{
        const props={}
        if(/[ew]/.test(dir))props.width=Math.max(1,start.width+(dir.includes('w')?-dx:dx))
        if(/[ns]/.test(dir)&&!fits(node))props.height=Math.max(1,start.height+(dir.includes('n')?-dy:dy))
        if(dir.includes('w'))props.x=start.x+start.width-props.width
        if(dir.includes('n')&&props.height)props.y=start.y+start.height-props.height
        return layoutRows(node,start,props)
      }).concat(dx?loose:[],tall)
      ctx.tryEdits(edits)
    },()=>{
      active=false
      ctx.cursor.drag(false)
      ctx.commit(edits)
      if(loose.length&&edits.includes(loose[0]))ui.tell(trText('flowed'))
    })
  }

  function down(e){
    if(ctx.preview || ctx.folded || e.button!==0)return
    e.preventDefault()
    e.stopImmediatePropagation()
    if(hoverFrame)win.cancelAnimationFrame(hoverFrame)
    hoverFrame=0
    if(ui.root.activeElement!==frame)ui.root.activeElement?.blur()
    const x=e.clientX,y=e.clientY
    const node=ctx.resolve(hit(doc,ctx.nodes,x,y,e.altKey),e.altKey)
    if(node&&!ctx.layers.allowed(node))return
    const marks=ctx.rulers.marks()
    const locks=[]
    clearTimeout(measureTimer)
    const add=multi(e)
    const held=!add && ctx.picked.some(el=>inside(el.getBoundingClientRect(),x,y)&&(!node||(node.virtual?node.members.includes(el):node.el===el||el.contains(node.el))))
    const drag=held || node && (node.leaf || e.altKey || ctx.units.includes(node))
    const before=ctx.units
    let group,box,peers,edits=[]
    let dragged=false
    hover=null
    active=true
    doc.documentElement.setPointerCapture(e.pointerId)
    function change(ev){
      const dx=Math.round(ev.clientX-x)
      const dy=Math.round(ev.clientY-y)
      if(!dragged && Math.hypot(dx,dy)*scale()<3)return
      if(!dragged && drag){
        if(!held && !ctx.units.includes(node))ctx.select(add?[...before,node]:[node])
        ctx.cursor.drag(true)
        group=starts()
        box=union(ctx.picked.map(el=>el.getBoundingClientRect()))
        peers=neighbors(ctx.picked,ctx)
      }
      dragged=true
      if(drag){
        again=()=>change(ev)
        const snap=disabled?{dx,dy,lines:[]}:align(box,peers,dx,dy,4/scale(),locks,marks)
        const actual={left:box.left+snap.dx,right:box.right+snap.dx,top:box.top+snap.dy,bottom:box.bottom+snap.dy}
        guideX=win.scrollX
        guideY=win.scrollY
        guides=[...measure(actual,peers),...snap.lines]
        edits=moved(group,snap.dx,snap.dy)
        ctx.tryEdits(edits)
      }else{
        band={left:Math.min(x,ev.clientX),top:Math.min(y,ev.clientY),right:Math.max(x,ev.clientX),bottom:Math.max(y,ev.clientY)}
        paint()
      }
    }
    cancelDrag=()=>up({type:'pointercancel'})
    function up(ev){
      again=cancelDrag=null
      win.removeEventListener('pointermove',change,true)
      win.removeEventListener('pointerup',up,true)
      win.removeEventListener('pointercancel',up,true)
      active=false
      ctx.cursor.drag(false)
      const snapped=guides.some(g=>g.kind==='equal'||g.kind==='align')
      guides=[]
      const area=band
      band=null
      if(ev.type==='pointercancel')ctx.commit([])
      else if(area)ctx.select([...(add?before:[]),...enclosed(ctx.nodes,area)])
      else if(dragged)ctx.commit(edits,null,snapped?trText('selectionMoveSnap'):trText('selectionMove'))
      else{
        if(window!==window.top)win.focus()
        ctx.pick(node,add)
        ctx.cursor.update(e.target)
      }
    }
    win.addEventListener('pointermove',change,opts)
    win.addEventListener('pointerup',up,opts)
    win.addEventListener('pointercancel',up,opts)
  }
  function key(e){
    const target=e.composedPath()[0]
    if(target?.closest?.('.split')||e.key==='Enter'&&target?.matches?.('button,summary'))return
    if(ui.root.querySelector(".settings:not([hidden])")||e.composedPath()[0]?.matches?.("[data-settings]"))return
    if(ui.root.querySelector('dialog[open]') || ctx.folded || ctx.preview || e.composedPath()[0]?.matches?.('input,textarea,select,.crop,[contenteditable=true]'))return
    if(e.isComposing)return
    if(e.key.toLowerCase()==='d'&&!e.ctrlKey&&!e.metaKey){disabled=true;again?.();return}
    if(e.altKey&&!e.ctrlKey&&!e.metaKey)return
    const step=e.shiftKey?10:1
    const shift={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}[e.key]
    const cmd=e.ctrlKey || e.metaKey
    if(e.key==='Enter'&&ctx.units.length===1&&ctx.text.begin(ctx.units[0])){}
    else if(cancelDrag&&e.key==='Escape')cancelDrag()
    else if(cmd && e.key.toLowerCase()==='z')ctx.history(e.shiftKey?'redo':'undo')
    else if(cmd && e.key.toLowerCase()==='y')ctx.history('redo')
    else if(e.key==='Escape'&&ctx.commands.drop()){}
    else if(e.key==='Escape')ctx.pick(ctx.units.at(-1)?.parent,false,true)
    else if(shift && ctx.picked.length){
      ctx.commit(moved(starts(),...shift),null,trText('selectionNudge'),e.repeat)
      show(measure(union(ctx.picked.map(el=>el.getBoundingClientRect())),neighbors(ctx.picked,ctx)))
    }
    else if(ctx.commands.key(e)!==false){}
    else if(ctx.order.key(e)!==false){}
    else if(ctx.arrange.key(e)!==false){}
    else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  win.addEventListener('pointerdown',down,opts)
  win.addEventListener('pointermove',e=>{
    if(active || ctx.preview || ctx.folded)return
    const next=ctx.resolve(hit(doc,ctx.nodes,e.clientX,e.clientY,false),e.altKey)
    if(e.altKey&&next&&ctx.picked.length){
      show(measure(union(ctx.picked.map(el=>el.getBoundingClientRect())),[next.el.getBoundingClientRect()],true),60000)
    }
    if(next!==hover){
      hover=next
      if(!hoverFrame)hoverFrame=win.requestAnimationFrame(()=>{
        hoverFrame=0
        if(!active)paint()
      })
    }
  },opts)
  win.addEventListener('mouseout',e=>{
    if(!e.relatedTarget && !active){
      hover=null
      paint()
    }
  },opts)
  win.addEventListener('contextmenu',e=>ctx.menu(e,hit(doc,ctx.nodes,e.clientX,e.clientY,false)),opts)
  win.addEventListener('dblclick',e=>{
    if(ctx.preview||ctx.folded)return
    const n=hit(doc,ctx.nodes,e.clientX,e.clientY,false)
    if(!n)return
    if(ctx.units[0]?.virtual)return ctx.enter(n)
    if(n.type==='image'&&ctx.images.begin(n))return
    if(!ctx.text.begin(n,e)&&!ctx.images.begin(n))ctx.enter(n)
  },opts)
  for(const w of [win,window])w.addEventListener('keyup',e=>{
    if(e.key==='Alt')show([],0)
    if(e.key.toLowerCase()==='d'){disabled=false;again?.()}
  },opts)
  for(const event of ['click','auxclick','dblclick','dragstart','submit']){
    win.addEventListener(event,e=>{
      if(ctx.preview || ctx.folded)return
      e.stopImmediatePropagation()
      e.preventDefault()
    },opts)
  }
  for(const w of [win,window])w.addEventListener('keydown',key,opts)
  win.addEventListener('scroll',paint,opts)
  canvas.addEventListener('scroll',paint,opts)
  overlay.addEventListener('pointerdown',resize,opts)
  return {paint,flash,show,busy:()=>active,hover:n=>{hover=n;paint()},dispose(){
    win.cancelAnimationFrame(hoverFrame)
    controller.abort()
    clearTimeout(measureTimer)
    clearTimeout(flashTimer)
  }}
}
