import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {resolveFile} from './policy.mjs'

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const marker='/* WysiWAI responsive styles v1 */\n'
function sheet({root,file:htmlFile,page,originals,attribute}){
  const rel='../'.repeat((htmlFile||'index.html').split('/').length-1)
  for(const link of page?.nodes||[]){
    if(link.tag!=='link'||attribute(link,'rel')?.value!=='stylesheet')continue
    const href=attribute(link,'href')?.value||''
    const file=rel&&href.startsWith(rel)?href.slice(rel.length):href
    if(!/^showflat(?:-\d+)?\.css$/.test(file)||!originals?.has(file))continue
    const before=readFileSync(resolveFile(root,file))
    if(originals.get(file)&&hash(before)!==originals.get(file))throw Error('CSS changed')
    if(before.toString().startsWith(marker)&&Buffer.from(before.toString()).equals(before))return {file,before,rel}
  }
  let file='showflat.css'
  for(let i=1;existsSync(join(root,file));i++)file='showflat-'+i+'.css'
  return {file,before:null,rel}
}
export function ranges(points=[]){
  const cuts=points.filter(Number.isFinite)
  const nearest=(low,high,base)=>cuts.filter(x=>x>=low&&x<high).sort((a,b)=>Math.abs(a-base)-Math.abs(b-base))[0]??base
  const phone=nearest(390,768,600)
  let tablet=nearest(768,1281,900)
  if(tablet-phone<64)tablet=Math.max(900,phone+128)
  return {'390':'(max-width: '+phone+'px)','768':'(min-width: '+(phone+1)+'px) and (max-width: '+tablet+'px)'}
}
export function stylesheet(options){
  const {page,edits,attribute,files,html}=options
  const {file,before,rel}=sheet(options)
  const lines=(before?.toString()||marker).trimEnd().split('\n')
  const anchors=new Map(),changes=new Map(),owned=new Set()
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
    owned.add(selector)
    const key='/* '+viewport+' */ @media '+media+' { '+selector+' { '
    if(!changes.has(key))changes.set(key,new Map())
    for(const [property,value] of props)changes.get(key).set(property,value)
  }
  function addRoot(name,value){
    if(!before&&(!page.head||page.nodes.some(n=>n.tag==='base')))return 'head'
    const key='/* wide */ @media all { :root { '
    if(!changes.has(key))changes.set(key,new Map())
    changes.get(key).set(name,value)
  }
  function ownsRoot(name){
    return !!before?.includes('{ :root { '+name+': ')
  }
  function flush(){
    if(!changes.size)return
    for(const [node,name] of anchors){
      const at=node.start+node.raw.replace(/\/?>$/,'').length
      edits.push({start:at,end:at,value:' data-wysiwai="'+name+'"'})
    }
    for(const [prefix,map] of changes){
      const tag=/^\/\* ([^*]+) \*\/ @media .+ \{ (.+) \{ $/.exec(prefix)
      for(const [key,value] of map){
        const start=prefix+key+': '
        const line=start+value+'; } }'
        const i=lines.findIndex(l=>l.endsWith('; } }')&&(l.startsWith(start)||(tag&&l.startsWith('/* '+tag[1]+' */ @media ')&&l.includes('{ '+tag[2]+' { '+key+': '))))
        if(i<0&&prefix.startsWith('/* wide */'))lines.splice(1,0,line)
        else if(i<0)lines.push(line)
        else lines[i]=line
      }
    }
    files.push({file,before,after:Buffer.from(lines.join('\n')+'\n')})
    if(!before)edits.push({start:page.head,end:page.head,value:'<link rel="stylesheet" href="'+rel+file+'">\n'})
  }
  function owns(node,id){
    const name=id||anchors.get(node)||attribute(node,'data-wysiwai')?.value
    if(!name)return false
    const sel=(id?'#'+id:'[data-wysiwai="'+name+'"]')+':is(*,#wysiwai)'
    return owned.has(sel)||!!before?.includes(sel)
  }
  return {add,addRoot,ownsRoot,flush,file,owns}
}
