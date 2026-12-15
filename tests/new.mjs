import {open,url} from './browser.mjs'
import assert from 'node:assert/strict'
export const wait=async p=>p.waitForFunction(()=>window.wysiwai?.session)
export const lab=p=>p.locator('wysiwai-editor')
export const session=p=>p.evaluate(()=>wysiwai.session.units.map(n=>n.name))
export const close=(a,b)=>assert.ok(Math.abs(a-b)<=.5,a+' ≠ '+b)
export async function launch(b,name='zh',density=1){
  const {p,errors}=await open(b,false,density)
  await p.goto(name.startsWith('http')?name:url+name+'.html?lab')
  try{await wait(p)}catch(e){throw Error(errors.join('|')||e.message)}
  const u=lab(p)
  const f=p.frames().find(f=>f.name()==='wysiwai-canvas')
  const input=name=>u.getByLabel(name,{exact:true})
  const click=name=>u.getByRole('button',{name,exact:true}).first().click()
  await p.waitForTimeout(250)
  return {p,u,f,input,click,errors}
}
