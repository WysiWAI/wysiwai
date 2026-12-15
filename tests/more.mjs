export async function type(loc,v){
  await loc.fill(String(v))
  await loc.press('Enter')
}
export const scale=u=>u.locator('iframe[name=wysiwai-canvas]').evaluate(e=>e.getBoundingClientRect().width/e.contentWindow.innerWidth)
export const pause=p=>p.waitForTimeout(300)
export const rows=p=>p.evaluate(()=>wysiwai.session.draft.rows)
export async function download(p,click,name){
  const [d]=await Promise.all([p.waitForEvent('download'),click(name)])
  let data=''
  for await(const part of await d.createReadStream())data+=part.toString()
  return data
}
