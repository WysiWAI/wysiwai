import {open} from './browser.mjs'

export async function recognizeBench(b,run){
  await run('RN-bench',async()=>{
    const {p}=await open(b)
    try{
      await p.goto('http://lab.test/tests/fixtures/scale.html')
      return await p.evaluate(async()=>{
        const {tree}=await import('/packages/core/recognize/layers.js')
        const {normalize}=await import('/packages/core/config.js')
        const config=mode=>({...normalize({}),recognition:mode})
        const measure=mode=>{
          const start=performance.now()
          const result=tree(document,config(mode))
          return {ms:performance.now()-start,roots:result.roots.length,nodes:result.nodes.size}
        }
        tree(document,config('classic'))
        tree(document,config('next'))
        const classic=[],next=[]
        for(let i=0;i<7;i++){
          classic.push(measure('classic'))
          next.push(measure('next'))
        }
        const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)]
        const oldTime=median(classic.map(x=>x.ms)),newTime=median(next.map(x=>x.ms))
        return {classic:classic.map(x=>+x.ms.toFixed(3)),next:next.map(x=>+x.ms.toFixed(3)),
          oldTime:+oldTime.toFixed(3),newTime:+newTime.toFixed(3),ratio:+(newTime/oldTime).toFixed(3),
          classicNodes:classic[0].nodes,nextNodes:next[0].nodes}
      })
    }finally{await p.close()}
  })
}