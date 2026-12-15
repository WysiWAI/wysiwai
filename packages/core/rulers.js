import {trText} from './locales/index.js'
import {div,make,track} from './ui.js'

export function rulers(ctx){
  const {canvas,nav,rule}=ctx.ui
  const main=div('rulers')
  canvas.append(main)
  const bars=['x','y'].map(axis=>div('ruler-'+axis))
  const lines=[]
  let visible=rule.getAttribute('aria-pressed')==='true'
  const axes=['left','top']
  function origin(){
    const {win,b,s}=nav.dimensions()
    const a=canvas.getBoundingClientRect()
    return {s,start:[b.left-a.left-win.scrollX*s,b.top-a.top-win.scrollY*s]}
  }
  function draw(){
    main.hidden=!visible||ctx.folded||ctx.preview
    if(main.hidden)return
    const {s,start}=origin()
    bars.forEach((bar,i)=>{
      const step=[5,10,20,50,100,200,500,1000,2000].find(v=>v*s>=44)||5000
      const length=i?canvas.clientHeight:canvas.clientWidth
      const tick=step*s/5
      bar.style.backgroundSize=i?'100% '+tick+'px':tick+'px 100%'
      bar.style.backgroundPosition=i?'0 '+start[i]+'px':start[i]+'px 0'
      const ticks=[]
      for(let v=Math.ceil((16-start[i])/(step*s))*step;v*s+start[i]<length;v+=step){
        const mark=make('span',{},String(v))
        mark.style[axes[i]]=start[i]+v*s+'px'
        ticks.push(mark)
      }
      bar.replaceChildren(...ticks)
    })
    for(const {el,i,pos} of lines)el.style[axes[i]]=start[i]+pos*s+'px'
  }
  function drag(e,line){
    if(e.button!==0)return
    function place(ev){
      const {s,start}=origin()
      const r=canvas.getBoundingClientRect()
      const {el,i}=line
      line.pos=Math.round(((i?ev.clientY-r.y:ev.clientX-r.x)-start[i])/s)
      el.style[axes[i]]=start[i]+line.pos*s+'px'
      el.title=line.pos+trText('rulersPxDoubleClickTo')
    }
    place(e)
    track(e,place,save)
  }
  const key=ctx.draft.key+':guides'
  function save(){
    try{ctx.storage.setItem(key,JSON.stringify(lines.map(({i,pos})=>({i,pos}))))}
    catch{ctx.ui.tell(trText('rulersGuidesCouldNotBe'))}
  }
  function add(i,pos){
    const el=div('manual-guide '+(i?'horizontal':'vertical'))
    const line={el,i,pos}
    lines.push(line)
    main.append(el)
    el.onpointerdown=ev=>drag(ev,line)
    el.ondblclick=()=>{lines.splice(lines.indexOf(line),1);el.remove();save()}
    return line
  }
  try{
    for(const {i,pos} of JSON.parse(ctx.storage.getItem(key)||'[]')){
      if(![0,1].includes(i)||!Number.isFinite(pos))throw Error()
      add(i,pos)
    }
  }catch{ctx.ui.tell(trText('rulersCheckGuides'))}
  for(const [j,bar] of bars.entries()){
    main.append(bar)
    bar.title=trText('rulersDragOutA')+(j?trText('rulersVertical'):trText('arrangeHorizontalAlt'))+trText('rulersGuide')
    bar.onpointerdown=e=>{
      if(e.button!==0)return
      drag(e,add(1-j,0))
    }
  }
  rule.onclick=()=>{
    visible=!visible
    rule.setAttribute('aria-pressed',String(visible))
    draw()
  }
  function marks(){
    if(!visible)return []
    const {win}=nav.dimensions()
    return lines.map(({i,pos})=>({axis:i,dest:pos-(i?win.scrollY:win.scrollX)}))
  }
  draw()
  return {draw,marks,dispose(){main.remove();rule.onclick=null}}
}
