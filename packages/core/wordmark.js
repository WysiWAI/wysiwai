// "WysiWAI" drawn in WW Purr, the project's own typeface, so no font file has to load.
const wysi=[
  'M0 -126V-40A40 40 0 0 0 80 -40V-86V-40A40 40 0 0 0 160 -40V-126',
  'M214 -84V-32A32 32 0 0 0 278 -32M278 -84V10A32 32 0 0 1 222 31.2',
  'M386 -72C380 -80 371 -84 360 -84C342 -84 332 -76 332 -63C332 -49 346 -45 360 -42C374 -39 388 -35 388 -21C388 -8 378 0 360 0C348 0 338 -4 332 -12',
  'M440 -84V0',
  'M494 -126V-40A40 40 0 0 0 574 -40V-86V-40A40 40 0 0 0 654 -40V-126'
].join('')
const ai='M708 0V-84A42 42 0 0 1 792 -84V0M708 -46H792M846 -126V0'
const square='M431 -142h18a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7h-18a7 7 0 0 1-7-7v-18a7 7 0 0 1 7-7z'
// The Chinese name. Only the Chinese interface shows it; style.css crops it away elsewhere.
const gong='M44 -138 V-46 M98 -138 V-46 M12 -103 H130 M0 -46 H142 M46 -17 C42 -4 32 5 16 12 M96 -17 C100 -4 110 5 126 12'
const jian='M18 -50 V-84 A52 52 0 0 1 122 -84 V-50 M64 -92 V-64 C64 -24 42 1 4 12 M91 -41 V-12 A24 24 0 0 0 139 -12 V-18'

export function wordmark(label){
  const draw=(tag,attrs,...children)=>{
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag)
    for(const [name,value] of Object.entries(attrs))el.setAttribute(name,value)
    el.append(...children)
    return el
  }
  const chinese=(d,x)=>draw('path',{d,transform:`translate(${x} 0)`,'stroke-width':20.5})
  return draw('svg',{class:'wordmark',viewBox:'-12 -150 1260 204',preserveAspectRatio:'xMinYMid slice',role:'img','aria-label':label},
    draw('path',{d:wysi}),draw('path',{d:square,class:'dot'}),draw('path',{d:ai,class:'ai'}),
    draw('g',{class:'paired'},chinese(gong,912),chinese(jian,1096)))
}
