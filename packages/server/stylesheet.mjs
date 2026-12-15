import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {resolveFile} from './policy.mjs'

const marker='/* WysiWAI responsive styles v1 */\n'
function sheet({root,page,originals,attribute}){
  for(const link of page?.nodes||[]){
    if(link.tag!=='link'||attribute(link,'rel')?.value!=='stylesheet')continue
    const file=attribute(link,'href')?.value
    if(!/^showflat(?:-\d+)?\.css$/.test(file)||!originals?.has(file))continue
    const before=readFileSync(resolveFile(root,file))
    if(before.toString().startsWith(marker)&&Buffer.from(before.toString()).equals(before))return {file,before}
  }
  let file='showflat.css'
  for(let i=1;existsSync(join(root,file));i++)file='showflat-'+i+'.css'
  return {file,before:null}
}
export function ranges(points=[]){
  const cuts=points.filter(Number.isFinite)
  const nearest=(low,high,base)=>cuts.filter(x=>x>=low&&x<high).sort((a,b)=>Math.abs(a-base)-Math.abs(b-base))[0]??base
  const phone=nearest(390,768,600),tablet=nearest(768,1281,900)
  return {'390':'(max-width: '+phone+'px)','768':'(min-width: '+(phone+1)+'px) and (max-width: '+tablet+'px)'}
}
export function stylesheet(options){
  const {page,edits,attribute,files,html}=options
  const {file,before}=sheet(options)
  const lines=(before?.toString()||marker).trimEnd().split('\n')
  const anchors=new Map(),changes=new Map()
  let serial=0
  function anchor(node){
    if(anchors.has(node))return anchors.get(node)
    const existing=attribute(node,'data-wysiwai')?.value
    if(existing&&/^[\w-]+$/.test(existing)&&page.nodes.filter(n=>attribute(n,'data-wysiwai')?.value===existing).length===1)return existing
    if(/\sdata-wysiwai(?:[\s=>])/i.test(node.raw))return
    let name
    do{name='a'+(++serial)}while(html.includes(name)||before?.includes('"'+name+'"'))
    anchors.set(node,name)
    return name
  }
  function add(node,id,viewport,media,props){
    if(!before&&(!page.head||page.nodes.some(n=>n.tag==='base')))return 'head'
    const name=id||anchor(node)
    if(!name)return 'target'
    // :is matches every element here, but gives the anchor ID specificity.
    const selector=(id?'#'+id:'[data-wysiwai="'+name+'"]')+':is(*,#wysiwai)'
    const key='/* '+viewport+' */ @media '+media+' { '+selector+' { '
    if(!changes.has(key))changes.set(key,new Map())
    for(const [property,value] of props)changes.get(key).set(property,value)
  }
  function flush(){
    if(!changes.size)return
    for(const [node,name] of anchors){
      const at=node.start+node.raw.replace(/\/?>$/,'').length
      edits.push({start:at,end:at,value:' data-wysiwai="'+name+'"'})
    }
    for(const [prefix,map] of changes){
      for(const [key,value] of map){
        const start=prefix+key+': '
        const line=start+value+'; } }'
        const i=lines.findIndex(l=>l.startsWith(start)&&l.endsWith('; } }'))
        if(i<0&&prefix.startsWith('/* wide */'))lines.splice(1,0,line)
        else if(i<0)lines.push(line)
        else lines[i]=line
      }
    }
    files.push({file,before,after:lines.join('\n')+'\n'})
    if(!before)edits.push({start:page.head,end:page.head,value:'<link rel="stylesheet" href="'+file+'">\n'})
  }
  function owns(node,id){
    const name=id||attribute(node,'data-wysiwai')?.value
    return name&&before?.includes((id?'#'+id:'[data-wysiwai="'+name+'"]')+':is(*,#wysiwai)')
  }
  return {add,flush,file,owns}
}
