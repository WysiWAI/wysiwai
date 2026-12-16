import {tree as classicTree,hit as classicHit,enclosed as classicEnclosed} from './classic.js'
import {build,hitNext,enclosedNext} from './next.js'
import {selector,resolve} from './selector.js'

export {selector,resolve}
export {correction,loadCorrections,saveCorrections,applyCorrections} from './corrections.js'

export function tree(doc,config){
  return config?.recognition==='next'?build(doc,config):classicTree(doc,config)
}

export function hit(doc,nodes,x,y,whole){
  return nodes.recognition==='next'?hitNext(doc,nodes,x,y,whole):classicHit(doc,nodes,x,y,whole)
}

export function enclosed(nodes,box){
  return nodes.recognition==='next'?enclosedNext(nodes,box):classicEnclosed(nodes,box)
}

export function ancestors(node){
  const path=[]
  for(let n=node;n;n=n.parent)path.unshift(n)
  return path
}