import {ready} from './local.mjs'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {shot} from './browser.mjs'
export async function viteCase(b,t,launch){
  const {createServer}=await import('vite')
  const react=(await import('@vitejs/plugin-react')).default
  const server=await createServer({root:t.root,cacheDir:join(t.dir,'cache'),configFile:false,plugins:[react()],logLevel:'error',server:{host:'127.0.0.1',port:0,fs:{allow:[t.root,join(process.cwd(),'node_modules')]}}})
  let p
  try{
    writeFileSync(t.page,'<div id="root"></div><script type="module" src="/main.jsx"></script>')
    writeFileSync(join(t.root,'main.jsx'),`import {createRoot} from 'react-dom/client';import App from './App.jsx';createRoot(document.getElementById('root')).render(<App/>)`)
    function update(label){writeFileSync(join(t.root,'App.jsx'),`export default function App(){return <main><h1 id="hero">Hello</h1>${label}<button id="go">Go</button></main>}`)}
    update('<p>One</p>')
    await server.listen()
    const app=await launch(server.resolvedUrls.local[0])
    const view=await ready(b,app.url)
    p=view.p
    const {e,f}=view
    await f.locator('#go').click()
    await p.keyboard.press('ArrowRight')
    await p.waitForTimeout(800)
    const verify=async()=>{
      await e.waitForFunction(()=>wysiwai.session.draft.rows.length&&wysiwai.session.picked[0]?.id==='go',null,{timeout:6000})
    }
    await verify()
    await e.evaluate(()=>wysiwai.session.proposals.add({baseRevision:wysiwai.session.draft.revision,selector:'#hero',property:'text',value:'Welcome',reason:'Greeting'}))
    await p.waitForTimeout(400)
    await f.evaluate(()=>window.stillMounted=true)
    for(const label of ['<p>Two</p>','<aside>New</aside><p>Three</p>']){
      update(label)
      await f.getByText(label.includes('Two')?'Two':'Three').waitFor()
      await p.waitForTimeout(300)
      assert.ok(await f.evaluate(()=>window.stillMounted))
      await verify()
    }
    await Promise.all([f.waitForNavigation(),f.evaluate(()=>location.reload())])
    await p.waitForTimeout(700)
    await verify()
    await view.u.locator('.proposal-mark').waitFor()
    const download=p.waitForEvent('download')
    await p.frameLocator('#editor').locator('#write').click()
    assert.match((await download).suggestedFilename(),/json/)
    await shot(p,'react-live')
  }finally{await p?.close();await server.close()}
}
