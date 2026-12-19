import {trText as t} from '../locales/index.js'

const string=b=>new TextDecoder().decode(b)
function svg(text){
  const doc=new DOMParser().parseFromString(text,'image/svg+xml')
  const root=doc.documentElement
  const ns='http://www.w3.org/2000/svg'
  if(root.localName!=='svg'||root.namespaceURI!==ns||doc.doctype||doc.querySelector('parsererror'))throw Error(t('badImage'))
  const tags=new Set('svg g path rect circle ellipse polygon polyline line defs linearGradient radialGradient stop clipPath mask title desc'.split(' '))
  const stripMeta=node=>{
    for(const child of [...node.childNodes]){
      if(child.nodeType===8||child.nodeType===7)child.remove()
      else if(child.nodeType===1)stripMeta(child)
    }
  }
  stripMeta(root)
  for(const el of [root,...root.querySelectorAll('*')]){
    if(el.namespaceURI!==ns||!tags.has(el.localName)){el.remove();continue}
    for(const attr of [...el.attributes]){
      const isRootXmlns=el===root&&attr.name==='xmlns'
      const attrOK=!attr.name.includes(':')&&/^(xmlns|viewBox|preserveAspectRatio|width|height|x[12]?|y[12]?|cx|cy|r[xy]?|d|points|id|transform|offset|stop-color|stop-opacity|fill(-rule|-opacity)?|stroke(-width|-linecap|-linejoin|-opacity|-dasharray)?|opacity|clip-path|mask)$/i.test(attr.name)
      if(!attrOK||(attr.name==='xmlns'&&!isRootXmlns)||(!isRootXmlns&&(/[:\\@]|\/\*/.test(attr.value)||(/url/i.test(attr.value)&&!/^url\(#[\w-]+\)$/.test(attr.value)))))el.removeAttributeNode(attr)
    }
  }
  root.setAttribute('xmlns',ns)
  return new Blob([new XMLSerializer().serializeToString(root)],{type:'image/svg+xml'})
}
function orientation(raw){
  const offset=raw[0]===69?6:0
  const v=new DataView(raw.buffer,raw.byteOffset+offset,raw.length-offset)
  const little=v.getUint16(0)===0x4949
  const start=v.getUint32(4,little)
  const count=v.getUint16(start,little)
  for(let i=0;i<count;i++){
    const at=start+2+i*12
    if(v.getUint16(at,little)===274)return v.getUint16(at+8,little)
  }
  return 1
}
function strip(bytes,type){
  const v=new DataView(bytes.buffer)
  const parts=[],icc=[]
  let turn=1
  const exif=data=>{try{turn=orientation(data)}catch{}}
  if(type==='image/jpeg'){
    parts.push(bytes.slice(0,2))
    for(let i=2;i<bytes.length;){
      if(bytes[i]!==255)throw Error(t('badImage'))
      const marker=bytes[i+1]
      if(marker===218||marker===217){parts.push(bytes.slice(i));break}
      const end=i+2+v.getUint16(i+2)
      if(end<=i+3||end>bytes.length)throw Error(t('badImage'))
      if(marker===225&&string(bytes.slice(i+4,i+8))==='Exif')exif(bytes.slice(i+4,end))
      const color=marker===226&&string(bytes.slice(i+4,i+15))==='ICC_PROFILE'
      if(color)icc.push(bytes.slice(i,end))
      if(color||marker<224||marker===224||marker===238)parts.push(bytes.slice(i,end))
      i=end
    }
  }else if(type==='image/png'){
    if(bytes.length<8)throw Error(t('badImage'))
    parts.push(bytes.slice(0,8))
    for(let i=8;i<bytes.length;){
      if(i+12>bytes.length)throw Error(t('badImage'))
      const code=string(bytes.slice(i+4,i+8))
      const end=i+12+v.getUint32(i)
      if(end>bytes.length)throw Error(t('badImage'))
      if(code==='iCCP')icc.push(bytes.slice(i,end))
      if(code==='eXIf')exif(bytes.slice(i+8,end-4))
      if(!['eXIf','tEXt','zTXt','iTXt','tIME'].includes(code))parts.push(bytes.slice(i,end))
      i=end
      if(code==='IEND')break
    }
  }else if(type==='image/webp'){
    if(bytes.length<12)throw Error(t('badImage'))
    const header=bytes.slice(0,12)
    parts.push(header)
    for(let i=12;i<bytes.length;){
      if(i+8>bytes.length)throw Error(t('badImage'))
      const code=string(bytes.slice(i,i+4))
      const size=v.getUint32(i+4,true)
      const end=i+8+size+size%2
      if(end>bytes.length)throw Error(t('badImage'))
      if(code==='ICCP')icc.push(bytes.slice(i,end))
      if(code==='EXIF')exif(bytes.slice(i+8,end))
      if(code==='VP8X')bytes[i+8]&=~12
      if(code!=='EXIF'&&code!=='XMP ')parts.push(bytes.slice(i,end))
      i=end
    }
    new DataView(header.buffer).setUint32(4,parts.reduce((n,p)=>n+p.length,0)-8,true)
  }else throw Error(t('badImage'))
  return {clean:new Blob(parts,{type}),turn,icc}
}
async function raster(bitmap,scale,type,icc=[]){
  const canvas=document.createElement('canvas')
  canvas.width=Math.max(1,Math.round(bitmap.width*scale))
  canvas.height=Math.max(1,Math.round(bitmap.height*scale))
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,type,.86))
  if(!blob)throw Error(t('badImage'))
  if(!icc.length||blob.type!==type)return blob
  if(type==='image/png')return new Blob([blob.slice(0,33),...icc,blob.slice(33)],{type})
  if(type==='image/webp'){
    const header=new Uint8Array(await blob.slice(0,12).arrayBuffer())
    const features=new Uint8Array(18)
    features.set([86,80,56,88,10,0,0,0,32])
    const view=new DataView(features.buffer)
    view.setUint32(12,canvas.width-1,true)
    view.setUint16(15,canvas.height-1,true)
    const firstChunk=string(new Uint8Array(await blob.slice(12,16).arrayBuffer()))
    const vp8x=firstChunk==='VP8X'
    if(vp8x){
      features.set(new Uint8Array(await blob.slice(12,30).arrayBuffer()))
      features[8]|=32
    }else if(firstChunk==='VP8L'||firstChunk==='ALPH'){
      features[8]|=16
    }
    const body=blob.slice(vp8x?30:12)
    new DataView(header.buffer).setUint32(4,22+icc.reduce((n,p)=>n+p.length,0)+body.size,true)
    return new Blob([header,features,...icc,body],{type})
  }
  return new Blob([blob.slice(0,2),...icc,blob.slice(2)],{type:blob.type})
}
export async function prepare(file,compress=true){
  const bytes=new Uint8Array(await file.arrayBuffer())
  const isPng=bytes.length>=8&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71&&bytes[4]===13&&bytes[5]===10&&bytes[6]===26&&bytes[7]===10
  const isWebp=bytes.length>=12&&string(bytes.slice(0,4))==='RIFF'&&string(bytes.slice(8,12))==='WEBP'
  const type=bytes[0]===255&&bytes[1]===216?'image/jpeg':isPng?'image/png':isWebp?'image/webp':file.type
  const head=string(bytes.slice(0,512)).replace(/^\ufeff/,'')
  if(type==='image/svg+xml'||/^\s*(?:(?:<\?xml[^>]*>|<!--[\s\S]*?-->)\s*)*<svg\b/.test(head)){
    const original=svg(string(bytes).replace(/^\ufeff/,''))
    return {original,web:original}
  }
  const {clean,turn,icc}=strip(bytes,type)
  let bitmap
  try{bitmap=await createImageBitmap(file,{imageOrientation:'from-image'})}catch{throw Error(t('badImage'))}
  try{
    const original=turn===1?clean:await raster(bitmap,1,type,icc)
    const max=Math.max(bitmap.width,bitmap.height)
    if(compress&&(max>2048||original.size>2000000)){
      const web=await raster(bitmap,Math.min(1,2048/max),icc.length||type==='image/jpeg'?type:'image/webp',icc)
      if(web.size<original.size||max>2048)return {original,web}
    }
    return {original,web:original}
  }finally{bitmap.close()}
}
