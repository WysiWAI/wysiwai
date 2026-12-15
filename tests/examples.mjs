import {launch} from './new.mjs'
import {shot,open} from './browser.mjs'
import assert from 'node:assert/strict'
import {loadavg} from 'node:os'
export const demo=(b,lang='zh',density=1)=>launch(b,'http://lab.test/examples/'+lang+'.html?lab',density)
export async function examples(b,run){
  for(const lang of ['zh','en'])await run('demo-'+lang,async()=>{
    const {p,f,errors}=await demo(b,lang)
    try{
      await f.locator('#title').click()
      assert.equal(await p.evaluate(()=>wysiwai.session.picked[0].id),'title')
      await p.keyboard.press('ArrowRight')
      assert.equal(await p.evaluate(()=>wysiwai.session.draft.rows.length),1)
      await p.keyboard.press('Control+z')
      const result=await p.evaluate(async()=>{
        const {audit}=await import('/tests/audit-paint.js')
        const {items,...out}=audit(wysiwai.session)
        return out
      })
      console.log('audit',lang,result)
      assert.deepEqual([result.missing,result.wrongType,result.buried],[0,0,0])
      assert.deepEqual(errors,[])
      await shot(p,'demo-'+lang)
      return result
    }finally{await p.close()}
  })
  await run('speed',async()=>{
    const readings={load:loadavg()}
    for(const edit of [false,true]){
      const {p,errors}=await open(b)
      try{
        await p.goto('http://lab.test/tests/fixtures/scale.html'+(edit?'?lab':''))
        if(edit)await p.waitForFunction(()=>window.wysiwai?.session)
        const frame=edit?p.frames().find(f=>f.name()==='wysiwai-canvas'):p
        assert.equal(await frame.locator('span:visible').count(),3000)
        if(edit){
          const list=p.locator('wysiwai-editor .left .scroll')
          await list.evaluate(el=>el.scrollTop=el.scrollHeight)
          await p.waitForTimeout(120)
          assert.match(await list.innerText(),/Line 2999/)
          assert.ok(await list.locator('.layer').count()<200,'All 3000 layers mounted')
        }
        const times=[]
        for(let i=0;i<100;i++){
          const item=frame.locator('span').nth((i*37)%3000)
          await item.evaluate(e=>e.scrollIntoView({block:'center'}))
          const box=await item.boundingBox()
          const start=performance.now()
          await p.mouse.click(box.x+box.width/2,box.y+box.height/2)
          if(edit)assert.equal(await p.evaluate(()=>wysiwai.session.picked[0]?.dataset.key),String((i*37)%3000))
          times.push(performance.now()-start)
        }
        readings[edit?'pick95':'idle95']=+times.sort((a,b)=>a-b)[94].toFixed(2)
        assert.deepEqual(errors,[])
      }finally{await p.close()}
    }
    if(readings.pick95>150)console.warn('Above 150 ms',readings)
    return readings
  })
}
