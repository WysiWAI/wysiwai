import assert from 'node:assert/strict'
import {rect,move,shot,drag} from './browser.mjs'
import {launch,session,wait,close} from './new.mjs'
import {type,rows,scale,pause} from './more.mjs'
export const studio='http://lab.test/tests/fixtures/studio.html?lab'
export const suite=(b,run,chosen)=>async(id,fn)=>{
  if(chosen&&!chosen.includes(id))return
  const a=await launch(b,studio)
  try{
    await run(id,async()=>{
      const loc=s=>a.f.locator(s)
      const pick=async(s,n=3)=>{
        const set=loc(s)
        for(let i=0;i<n;i++)await set.nth(i).click({modifiers:i?['Shift']:[]})
        assert.equal((await session(a.p)).length,n)
      }
      const data=await fn({...a,loc,pick,key:k=>a.p.keyboard.press(k)})
      assert.deepEqual(a.errors,[])
      return data
    },a.p)
  }finally{await a.p.close()}
}
const boxes=async loc=>Promise.all((await loc.all()).map(rect))
const nums=async(u,kind)=>u.locator('.distance.'+kind).evaluateAll(a=>a.map(e=>Number(e.dataset.px)))
const near=(a,b)=>a.forEach((v,i)=>close(v,b[i]))
export async function groups(b,run,chosen){
  const test=suite(b,run,chosen)
  const s='#sample b'
  await test('G1',async({p,u,f,loc,pick,key,click,input})=>{
    const list=loc(s)
    const auto=await p.evaluate(()=>wysiwai.session.clusters.length)
    assert.ok(auto)
    await f.evaluate(()=>{
      window.events=0
      new MutationObserver(r=>events+=r.length).observe(document.body,{childList:true,subtree:true})
    })
    await pick(s,2)
    await click('编组')
    await key('F2')
    await type(input('组名'),'早班组')
    assert.deepEqual(await session(p),['早班组'])
    await list.nth(2).click({modifiers:['Shift']})
    await key('Meta+g')
    assert.equal((await rows(p)).length,2)
    const base=await boxes(list)
    await p.keyboard.down('d')
    await move(p,list.first(),25*await scale(u))
    await p.keyboard.up('d')
    near((await boxes(list)).map((r,i)=>r.x-base[i].x),[25,25,25,0])
    await click('撤销')
    await input('选取方式').selectOption('group')
    await list.first().click()
    console.log('优先选组',await session(p))
    assert.equal(await u.locator('.selected').count(),3)
    await list.first().dblclick()
    assert.deepEqual(await session(p),['早班组'])
    await key('Escape')
    assert.equal(await u.locator('.selected').count(),3)
    await list.first().click({button:'right'})
    await u.locator('.popup').getByText('取消编组').click()
    assert.equal((await rows(p)).length,1)
    await click('撤销')
    assert.equal(await f.evaluate(()=>events),0)
    await p.reload()
    await wait(p)
    await input('选取方式').selectOption('group')
    await p.frames().find(x=>x.name()==='wysiwai-canvas').locator(s).first().click()
    const data=await p.evaluate(async()=>JSON.parse((await wysiwai.exportChanges()).json).groups)
    assert.equal(data[0].name,'早班组')
    await key('Meta+Shift+g')
    assert.equal((await rows(p)).length,1)
    return {auto,data}
  })
  await test('G2',async({u,loc,pick,key,click,input})=>{
    await loc(s).evaluateAll(ns=>ns.forEach((n,i)=>{
      n.style.width=120+i*4+'px'
      n.style.height=46+i*4+'px'
    }))
    await pick(s)
    const start=(await boxes(loc(s))).slice(0,3)
    const parent=await rect(loc('#sample'))
    const labels=['左对齐','水平居中','右对齐','顶对齐','垂直居中','底对齐']
    let count=0
    for(const ref of ['selection','parent']){
      await input('对齐到').selectOption(ref)
      for(const [i,label] of labels.entries()){
        const [x,w,y]=i<3?['x','width','y']:['y','height','x']
        const anchor=r=>r[x]+r[w]*(i%3)/2
        const left=Math.min(...start.map(r=>r[x]))
        const right=Math.max(...start.map(r=>r[x]+r[w]))
        const target=ref==='parent'?anchor(parent):left+(right-left)*(i%3)/2
        const hot='lcrtmb'[i]
        assert.ok((await u.locator('.icons button').nth(i).getAttribute('title')).includes(hot.toUpperCase()))
        for(const activate of [()=>click(label),()=>key(hot)]){
          await activate()
          const end=(await boxes(loc(s))).slice(0,3)
          for(const [j,r] of end.entries()){
            close(anchor(r),target)
            close(r[y],start[j][y])
          }
          await click('撤销')
          count++
        }
      }
    }
    return {count}
  })
  await test('G3',async({p,u,f,loc,pick,key,click,input})=>{
    const tickets=loc('#tickets b')
    await pick('#tickets b')
    await click('横向分布')
    const tx=(await boxes(tickets)).map(r=>r.x)
    close(tx[1]-tx[0],440)
    assert.deepEqual(await nums(u,'equal'),[140,140])
    await shot(p,'distribution')
    await click('撤销')
    await pick(s,4)
    const x=(await rect(loc('#sample'))).x
    await key('h')
    const horizontal=(await boxes(loc(s))).map(r=>r.x-x)
    near(horizontal,[30,202,374,546])
    await click('撤销')
    await type(input('间距'),16)
    near((await boxes(loc(s))).map(r=>r.x-x),[30,206,382,558])
    await click('撤销')
    await loc(s).evaluateAll(ns=>ns.forEach((e,i)=>{
      e.style.left=30+'px'
      e.style.top=[10,41,73,106][i]+'px'
      e.style.height='20px'
    }))
    await key('v')
    const y=(await rect(loc('#sample'))).y
    const vertical=(await boxes(loc(s))).map(r=>r.y-y)
    near(vertical,[10,42,74,106])
    return {tx,horizontal,vertical}
  })
  await test('G4',async({p,u,loc,key})=>{
    const list=loc('#test b')
    await list.first().click()
    await key('ArrowRight')
    const right=await nums(u,'near')
    assert.deepEqual(right,[31,49,26,36])
    assert.equal((await nums(u,'parent')).length,0,'四个方向都有邻居时不再画到外框的距离')
    await key('Shift+ArrowDown')
    const down=await nums(u,'near')
    assert.deepEqual(down,[31,49,36,26])
    const parent=await nums(u,'parent')
    assert.deepEqual(parent,[])
    await shot(p,'measure')
    const count=(await rows(p)).length
    await p.keyboard.down('Alt')
    await list.nth(2).hover()
    assert.ok((await nums(u,'near')).includes(49))
    await p.keyboard.up('Alt')
    assert.equal((await nums(u,'near')).length,0)
    assert.equal((await rows(p)).length,count)
    return {right,down,parent}
  })
  await test('G5',async({p,u,loc,input,click} )=>{
    const list=loc(s)
    await list.evaluateAll(ns=>ns.forEach((n,i)=>{
      n.style.width='60px'
      n.style.left=[10,81,196,400][i]+'px'
      n.style.top='10px'
    }))
    await input('缩放').selectOption('100%')
    await pause(p)
    const third=list.nth(2)
    await third.scrollIntoViewIfNeeded()
    const start=await rect(third)
    const r=await third.boundingBox()
    await p.mouse.move(r.x+30,r.y+30)
    await p.mouse.down()
    await p.mouse.move(r.x+30-42,r.y+33,{steps:7})
    const shifts=async()=>{const a=await rect(third);return [a.x-start.x,a.y-start.y]}
    const snapped=await shifts()
    near(snapped,[-44,0])
    assert.ok(await u.locator('.guide.align').count())
    const gap=await nums(u,'equal')
    assert.deepEqual(gap,[11,11])
    await shot(p,'snap')
    await p.keyboard.down('d')
    near(await shifts(),[-42,3])
    assert.equal(await u.locator('.guide.align').count(),0)
    await p.keyboard.up('d')
    near(await shifts(),snapped)
    await p.mouse.move(r.x-12,r.y+140)
    assert.equal(await u.locator('.guide.equal').count(),0)
    await p.mouse.up()
    return {snapped,gap}
  })
  await test('G6',async({p,u,loc,pick,click})=>{
    const list=loc(s)
    await pick(s,4)
    const start=await boxes(list)
    const names=['顶边差 3 px · 一键对齐','11/12/13 · 统一成 12','字号 15 → 14 px','字号 15 → 16 px']
    for(const [i,name] of names.entries()){
      await u.getByRole('button',{name,exact:true}).hover()
      assert.deepEqual(await boxes(list),start)
      assert.deepEqual(await rows(p),[])
      await click(name)
      assert.ok((await rows(p)).every(r=>r.action.includes('建议')))
      const end=await boxes(list)
      if(!i)near(end.map(r=>r.y),start.map(()=>start[0].y))
      else if(i===1)near(end.map(r=>r.x),start.map((_,j)=>start[0].x+j*172))
      else assert.equal(await list.first().evaluate(e=>getComputedStyle(e).fontSize),i===2?'14px':'16px')
      await click('撤销')
    }
    return names
  })

  await test('G7',async({p,u,loc,key})=>{
    const el=loc('#test b').nth(0)
    await el.evaluate(e=>{e.style.left=(e.parentElement.clientWidth-56)+'px';e.style.top='6px'})
    await el.click()
    const box=r=>({x:r.x,y:r.y,w:r.width??r.w,h:r.height??r.h})
    const hit=(a,b)=>a.x<b.x+b.w-.5&&b.x<a.x+a.w-.5&&a.y<b.y+b.h-.5&&b.y<a.y+a.h-.5
    const read=sel=>u.locator(sel).evaluateAll(a=>a.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,px:e.dataset.px==null?null:+e.dataset.px}}))
    const check=async when=>{
      const self=box(await el.boundingBox())
      const tags=await read('.distance'),sizes=await read('.tag')
      assert.ok(tags.length,when+'：没有任何距离标签')
      for(const t of tags){
        assert.ok(t.px>=0,when+'：画了负数 '+t.px)
        assert.ok(!hit(t,self),when+'：'+t.px+' px 压在本体上')
        for(const s of sizes)assert.ok(!hit(t,s),when+'：'+t.px+' px 和尺寸牌重叠')
      }
      tags.forEach((a,i)=>tags.slice(i+1).forEach(b=>assert.ok(!hit(a,b),when+'：'+a.px+' 和 '+b.px+' 两个标签重叠')))
      return tags.map(t=>t.px)
    }
    await key('ArrowRight')
    const nudged=await check('方向键')
    const r=await el.boundingBox()
    await p.mouse.move(r.x+r.width/2,r.y+r.height/2)
    await p.mouse.down()
    await p.mouse.move(r.x+r.width/2+9,r.y+r.height/2-3,{steps:4})
    const dragging=await check('拖动中')
    await shot(p,'measure-tight')
    await p.mouse.up()
    return {nudged,dragging}
  })

  await test('Z1',async({p,u,f,loc,click})=>{
    const b=loc('#test b')
    await b.evaluateAll(ns=>[[200,160],[230,170],[260,180]].forEach(([l,t],i)=>{ns[i].style.left=l+'px';ns[i].style.top=t+'px'}))
    const order=()=>f.evaluate(()=>{const r=document.querySelector('#test').getBoundingClientRect()
      return document.elementsFromPoint(r.x+265,r.y+195).filter(e=>e.matches('#test b')).map(e=>e.textContent.trim())})
    assert.deepEqual(await order(),['右侧','左侧','中间'])
    await b.nth(0).scrollIntoViewIfNeeded()
    await pause(p)
    await b.nth(0).click({position:{x:5,y:5}})
    const steps=[['置于顶层',['中间','右侧','左侧']],['置于底层',['右侧','左侧','中间']],['上移一层',['右侧','中间','左侧']],['上移一层',['中间','右侧','左侧']],['下移一层',['右侧','中间','左侧']]]
    for(const [name,want] of steps){await click(name);assert.deepEqual(await order(),want,name)}
    assert.ok((await rows(p)).some(r=>r.property==='z-index'),'改动单里没有层级')
    for(let i=0;i<steps.length;i++)await click('撤销')
    assert.deepEqual(await order(),['右侧','左侧','中间'],'撤销没回到原样')
    await p.keyboard.press('Meta+BracketRight')
    assert.deepEqual(await order(),['右侧','中间','左侧'],'⌘] 上移一层')
    await click('撤销')
    await b.nth(0).click({button:'right',position:{x:5,y:5}})
    for(const name of ['置于顶层','上移一层','下移一层','置于底层'])assert.ok(await u.locator('.popup').getByText(name,{exact:true}).count(),'右键菜单缺 '+name)
    await p.keyboard.press('Escape')

    const flow=loc('#flow p')
    const at=()=>f.evaluate(()=>{const r=document.querySelectorAll('#flow p')[1].getBoundingClientRect()
      const top=document.elementsFromPoint(r.x+20,r.y+10).find(e=>e.matches('#flow p'))
      const only=document.elementsFromPoint(r.x+20,r.y-20)[0]
      return [top?.textContent,only?.matches('#flow p')?only.textContent:only?.id||only?.localName]})
    await loc('#flow').scrollIntoViewIfNeeded()
    await pause(p)
    assert.deepEqual(await at(),['乙块','甲块'])
    await flow.nth(0).click({position:{x:20,y:8}})
    await click('置于顶层')
    assert.deepEqual(await at(),['甲块','甲块'],'普通块置顶')
    await click('置于底层')
    assert.deepEqual(await at(),['乙块','甲块'],'普通块置底后还要看得见')
    return {rows:(await rows(p)).map(r=>r.property+'='+r.to)}
  })
}
