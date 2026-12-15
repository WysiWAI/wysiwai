
export const fileOK=file=>/^src\/(?:[\w-]+\/)*[\w.-]+\.css$/.test(file)
const number=/^-?(?:\d+|\d*\.\d+)(?:px|rem|em|%|deg)?$/
const color=/^(?:#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})|rgba?\([\d.,% /]+\))$/i
const property=/^(?:font-size|letter-spacing|(?:padding|margin)(?:-(?:top|right|bottom|left))?|gap|border-radius|(?:background-)?color|filter\.(brightness|contrast|saturate|hue))$/
export function supported(r){
  if(!r||![r.to,r.from,r.selector,r.property].every(s=>typeof s==='string'))return false
  if(r.variable){
    if(!/^--[\w-]+$/.test(r.variable)||r.variable!==r.property||!/^(:root|[.#][\w-]+)$/.test(r.selector))return false
  }else if(!property.test(r.property)||!/^#[a-zA-Z_][\w-]*$/.test(r.selector))return false
  if(r.variable&&['box','text'].includes(r.effectParts?.mode)){
    const safe=value=>/^[#a-z0-9.,%() +\t-]+$/i.test(value)&&!/(url|var|expression)\s*\(/i.test(value)
    return safe(r.from)&&safe(r.to)
  }
  if(color.test(r.from)&&color.test(r.to))return !!r.variable||r.property.endsWith('color')
  if(r.property.endsWith('color'))return false
  return number.test(r.from)&&number.test(r.to)&&r.to.match(/[a-z%]*$/)[0]===r.from.match(/[a-z%]*$/)[0]
}
function mask(css){

  return css.replace(/\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\\[\s\S]/g,
    v=>(v.startsWith('/*')?' ':'~').repeat(v.length))
}
export function locate(css,r){
  if(!supported(r))return []
  const plain=mask(css)
  const output=[]
  let depth=0,start=0,match=false,parens=0,count=0
  const fn=r.property.startsWith('filter.')?r.property.slice(7):null
  function declaration(end){
    const body=plain.slice(start,end)
    const colon=body.indexOf(':')
    if(colon<0||body.slice(0,colon).trim()!==(fn?'filter':r.property))return
    count++
    const tail=body.slice(colon+1)
    let value=tail.trim().replace(/\s*!important\s*$/i,'')
    let offset=start+colon+1+tail.length-tail.trimStart().length
    if(fn){
      if(!/^(?:(?:brightness|contrast|saturate|hue-rotate)\(-?[\d.]+(?:deg)?\)\s*)+$/.test(value))return
      const part=(fn==='hue'?'hue-rotate':fn)+'('
      if(value.split(part).length!==2)return
      const idx=value.indexOf(part)+part.length
      offset+=idx
      value=value.slice(idx,value.indexOf(')',idx)).replace(/deg$/,'')
    }
    if(value!==r.from||css.slice(offset,offset+value.length)!==value)return
    output.push({offset,from:value,to:r.to})
  }
  for(let i=0;i<plain.length;i++){
    const c=plain[i]
    if(c==='(')parens++
    if(c===')')parens--
    if(parens)continue
    if(c==='{'){
      if(!depth)match=plain.slice(start,i).trim()===r.selector
      else match=false
      depth++
    }else if(c===';'||c==='}'){
      if(depth===1&&match)declaration(i)
      if(c==='}')depth--
      if(depth<0)return []
    }else continue
    start=i+1
  }
  return depth||parens||count!==1?[]:output
}
