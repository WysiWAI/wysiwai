import {selector} from './selector.js'
import {fingerprint} from './identity.js'

export const CORRECTION_VERSION=1
const types=['text','image','button','box','group']
const key=page=>'wysiwai.corrections@'+page

export function correction({action,selector:path,fingerprint:mark='',type='',members=[],note='',page='',createdAt=0}){
  if(!['confirm','type','split','group'].includes(action))throw Error('Unknown correction action: '+action)
  if(action==='type'&&!types.includes(type))throw Error('Unknown correction type: '+type)
  return {version:CORRECTION_VERSION,action,selector:path,fingerprint:mark,type,members:[...members],note,page,createdAt}
}

export function loadCorrections(storage,page){
  try{
    const value=JSON.parse(storage?.getItem(key(page))||'[]')
    return Array.isArray(value)?value.filter(item=>item.version===CORRECTION_VERSION):[]
  }catch{return []}
}

export function saveCorrections(storage,page,records){
  try{storage?.setItem(key(page),JSON.stringify(records));return true}catch{return false}
}

export function applyCorrections(nodes,records,doc){
  const bySelector=new Map()
  for(const node of nodes.values()){
    if(node.virtual)continue
    bySelector.set(selector(node.el),node)
  }
  const applied=[],review=[]
  for(const record of records){
    const node=record.selector?bySelector.get(record.selector):null
    if(!node){review.push({...record,reason:'missing'});continue}
    if(record.fingerprint&&fingerprint(node.el)!==record.fingerprint){
      review.push({...record,reason:'fingerprint'})
      continue
    }
    if(record.action==='type'){
      node.type=record.type
      node.text=record.type==='text'||record.type==='button'
      node.corrected=true
    }else if(record.action==='split'){
      node.split=true
    }else if(record.action==='group'){
      node.groupHint=record.members
    }else if(record.action==='confirm'){
      node.confirmed=true
    }
    node.correction=record
    applied.push(node)
  }
  return {applied,review}
}