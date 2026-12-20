const inset=8,gap=12
const clamp=(n,low,high)=>Math.max(low,Math.min(n,high))

export function enableDrag(root,button,panel,title){
  let gesture,moved=false
  function place(x,y,group){
    const {width,height}=button.getBoundingClientRect()
    x=clamp(x,inset,innerWidth-width-inset)
    y=clamp(y,inset,innerHeight-height-inset)
    Object.assign(root.style,{left:x+'px',top:y+'px',bottom:'auto'})

    // The face can travel all the way to an edge. Only the panel changes sides.
    const above=group?group.panel.y<group.face.y:y+height/2>innerHeight/2
    const available=(above?y:innerHeight-y-height)-gap-inset
    const offset=(height+gap)+'px'
    panel.style.top=above?'auto':offset
    panel.style.bottom=above?offset:'auto'
    // Growing a scrollable panel mid-drag would leave its title pinned to the edge.
    const limit=group?.clipped?Math.min(group.panel.height,available):available
    panel.style.maxHeight=Math.max(0,limit)+'px'
    panel.style.left=group?(group.panel.x-group.face.x)+'px':
      'min(0px, calc(100vw - '+(x+inset)+'px - var(--wow-width)))'
  }
  function start(e){
    if(gesture||!e.isPrimary||e.button!==0)return
    moved=false
    const handle=e.currentTarget
    const face=button.getBoundingClientRect()
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,face,clipped:panel.scrollHeight>panel.clientHeight,
      panel:handle===title?panel.getBoundingClientRect():null}
    handle.setPointerCapture(e.pointerId)
  }
  function move(e){
    if(gesture?.id!==e.pointerId)return
    let dx=e.clientX-gesture.x,dy=e.clientY-gesture.y
    if(!moved&&Math.hypot(dx,dy)<4)return
    moved=true
    root.classList.add('dragging')
    const {face,panel:box}=gesture
    if(box){
      // Dragging the title moves the two pieces together without flipping.
      dx=clamp(dx,inset-Math.min(box.left,face.left),innerWidth-inset-Math.max(box.right,face.right))
      dy=clamp(dy,inset-Math.min(box.top,face.top),innerHeight-inset-Math.max(box.bottom,face.bottom))
    }
    place(face.x+dx,face.y+dy,box?gesture:null)
  }
  function finish(e){
    if(gesture?.id!==e.pointerId)return
    gesture=null
    root.classList.remove('dragging')
  }
  for(const handle of [button,title]){
    handle.addEventListener('pointerdown',start)
    handle.addEventListener('pointermove',move)
    for(const type of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(type,finish)
  }
  button.addEventListener('click',e=>{
    if(moved&&e.detail>0){
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  },true)
  window.addEventListener('resize',()=>{
    if(root.hidden||!root.style.top)return
    const {x,y}=root.getBoundingClientRect()
    place(x,y)
  })
}
