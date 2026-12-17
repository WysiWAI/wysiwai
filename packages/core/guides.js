export function union(boxes){
  const left=Math.min(...boxes.map(r=>r.left))
  const right=Math.max(...boxes.map(r=>r.right))
  const top=Math.min(...boxes.map(r=>r.top))
  const bottom=Math.max(...boxes.map(r=>r.bottom))
  return {left,right,top,bottom,width:right-left,height:bottom-top}
}

export const axes=[['left','right','top','bottom','width'],['top','bottom','left','right','height']]
export function container(items){
  let parent=items[0].parentElement
  while(parent && !items.every(el=>parent.contains(el)))parent=parent.parentElement
  while(parent && !parent.clientWidth)parent=parent.parentElement
  return parent||items[0].ownerDocument.documentElement
}
export function parentBox(items){
  const el=container(items)
  const r=el.getBoundingClientRect()
  const left=r.left+el.clientLeft,top=r.top+el.clientTop
  return {left,top,width:el.clientWidth,height:el.clientHeight,right:left+el.clientWidth,bottom:top+el.clientHeight,parent:true}
}
export function neighbors(items,ctx){
  const targets=new Set()
  for(const item of items){
    for(const el of item.parentElement.children)targets.add(el)
    const node=ctx.nodes.get(item)
    const parent=node?.parent?.virtual?node.parent.parent:node?.parent
    for(const n of parent?.children||ctx.roots)if(!n.virtual)targets.add(n.el)
  }
  return [parentBox(items),...[...targets].filter(el=>!items.some(it=>it.contains(el)||el.contains(it)) &&
    el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && !el.matches('wysiwai-paper'))
    .map(el=>el.getBoundingClientRect()).filter(r=>r.width&&r.height)]
}
const near=(a,b,c,d)=>Math.min(a[d],b[d])-Math.max(a[c],b[c])
function segment(axis,start,end,pos,kind='near'){
  return {vertical:axis===1,start:Math.min(start,end),end:Math.max(start,end),dest:pos,
    distance:Math.round((end-start)*10)/10,kind}
}
export function measure(box,peers,pair=false){
  const lines=[]
  axes.forEach(([a,b,c,d],axis)=>{
    const middle=(box[c]+box[d])/2

    const p=peers.find(x=>x.parent)
    const nearby=peers.filter(x=>!x.parent&&(pair||near(box,x,c,d)>0))
    for(const before of [true,false]){
      const dist=x=>before?box[a]-x[b]:x[a]-box[b]
      const x=nearby.filter(x=>dist(x)>=0)
        .sort((l,r)=>dist(l)-dist(r)||near(box,r,c,d)-near(box,l,c,d))[0]
      if(!x){
        const edge=p&&(before?segment(axis,p[a],box[a],middle,'parent'):segment(axis,box[b],p[b],middle,'parent'))
        if(edge&&edge.distance>.5)lines.push(edge)
        continue
      }
      const pos=(Math.max(x[c],box[c])+Math.min(x[d],box[d]))/2
      lines.push(before?segment(axis,x[b],box[a],pos):segment(axis,box[b],x[a],pos))
    }
    const peer=nearby[0]
    if(pair&&peer&&near(box,peer,a,b)>0){
      if(peer[a]<=box[a]&&peer[b]>=box[b])lines.push(segment(axis,peer[a],box[a],middle),segment(axis,box[b],peer[b],middle))
      else lines.push(segment(axis,Math.min(box[b],peer[b]),Math.max(box[a],peer[a]),middle,'overlap'))
    }
  })
  return lines
}
function translated(r,x,y){
  return {left:r.left+x,right:r.right+x,top:r.top+y,bottom:r.bottom+y,width:r.width,height:r.height}
}
function candidates(box,peers,axis,radius){
  const [a,b,c,d]=axes[axis]
  const result=[]
  const seen=new Set()
  const marks=x=>[x[a],(x[a]+x[b])/2,x[b]]
  const origin=marks(box)
  for(const r of peers){
    if(r[b]<box[a]-radius||r[a]>box[b]+radius)continue
    marks(r).forEach((dest,i)=>origin.forEach((src,j)=>{
      if(Math.abs(dest-src)>radius||(i===1)!==(j===1))return
      const key=(i===j?'same':'edge')+(dest-src)
      if(seen.has(key))return
      seen.add(key)
      result.push({diff:dest-src,rank:i===j?0:2,lines:[{vertical:!axis,start:Math.min(box[c],r[c]),end:Math.max(box[d],r[d]),dest,kind:'align'}]})
    }))
  }
  const side=peers.filter(r=>!r.parent&&near(box,r,c,d)>0)
  const l=side.filter(x=>x[b]<=box[a]).sort((x,y)=>y[b]-x[b])
  const r=side.filter(x=>x[a]>=box[b]).sort((x,y)=>x[a]-y[a])
  function gap(one,two,three,diff){
    const lo=Math.max(one[c],two[c],three[c])
    const hi=Math.min(one[d],two[d],three[d])
    if(lo>=hi)return
    const pos=(lo+hi)/2
    result.push({diff,rank:1,lines:[segment(axis,one[b],two[a],pos,'equal'),segment(axis,two[b],three[a],pos,'equal')]})
  }
  if(l.length&&r.length)gap(l[0],box,r[0],(r[0][a]-box[b]-box[a]+l[0][b])/2)
  if(l[1]&&l[0][a]>=l[1][b])gap(l[1],l[0],box,l[0][a]-l[1][b]-box[a]+l[0][b])
  if(r[1]&&r[1][a]>=r[0][b])gap(box,r[0],r[1],r[0][a]-box[b]-r[1][a]+r[0][b])
  return result.sort((x,y)=>Math.abs(x.diff)-Math.abs(y.diff)||x.rank-y.rank)
}
export function align(box,peers,dx,dy,threshold=3,locks=[],marks=[]){
  const target=translated(box,dx,dy)
  const delta=[dx,dy]
  for(const i of [0,1]){
    const options=candidates(target,peers,i,threshold*1.5)
    const locked=options.find(o=>Math.abs(delta[i]+o.diff-locks[i])<.01&&Math.abs(o.diff)<=threshold*1.5)
    const [a,b]=axes[i]
    const manual=marks.filter(m=>m.axis===i).flatMap(({dest})=>
      [target[a],(target[a]+target[b])/2,target[b]].map(origin=>({diff:dest-origin})))
      .filter(m=>Math.abs(m.diff)<=threshold).sort((a,b)=>Math.abs(a.diff)-Math.abs(b.diff))
    const pick=manual[0]||locked||options.find(x=>Math.abs(x.diff)<=threshold)
    locks[i]=pick?delta[i]+pick.diff:null
    if(pick)delta[i]+=pick.diff
  }
  const end=translated(box,...delta)
  const lines=[]
  for(const i of [0,1]){
    const settled=candidates(end,peers,i,.02).filter(x=>Math.abs(x.diff)<.02)
    for(const rank of [0,1]){
      const match=settled.find(x=>Number(x.rank===1)===rank)
      if(match)lines.push(...match.lines)
    }
  }
  return {dx:delta[0],dy:delta[1],lines}
}
export function gaps(boxes,axis){
  const [a,b,c,d,size]=axes[axis]
  const list=[...boxes].sort((x,y)=>x[a]-y[a]||x[b]-y[b])
  const values=list.slice(1).map((x,i)=>x[a]-list[i][b])
  const space=(list.at(-1)[b]-list[0][a]-list.reduce((s,x)=>s+x[size],0))/(list.length-1)
  const lines=list.slice(1).map((x,i)=>segment(axis,list[i][b],x[a],(x[c]+x[d])/2,'equal'))
  return {list,values,space,lines}
}

// Does a label of this size, in page coordinates, sit on top of someone's words?
export function coversText(doc,left,top,width,height){
  const seen=new Set()
  for(const h of [0,.5,1])for(const v of [0,.5,1]){
    const el=doc.elementFromPoint(left+width*h,top+height*v)
    if(el)seen.add(el)
  }
  for(const el of seen)for(const node of el.childNodes){
    if(node.nodeType!==3||!node.data.trim())continue
    const range=doc.createRange()
    range.selectNodeContents(node)
    for(const r of range.getClientRects())if(left<r.right&&r.left<left+width&&top<r.bottom&&r.top<top+height)return true
  }
  return false
}
