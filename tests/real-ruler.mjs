import {existsSync,readdirSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {extname,resolve,sep} from 'node:path'
import {root} from './logic.mjs'

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'}

// Saved copies of real pages are not ours to publish. Point RULER_PAGES at your own folder of .html files to run this.
export async function realRuler(b,run){
  const dir=process.env.RULER_PAGES?resolve(process.env.RULER_PAGES):''
  if(!dir||!existsSync(dir))return
  const out=resolve(root,'.evidence')
  mkdirSync(out,{recursive:true})
  const names=readdirSync(dir).filter(name=>name.endsWith('.html')).sort()
  for(const name of names){
    await run('RULER-'+name.replace(/\.html$/,''),async()=>{
      const p=await b.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1})
      p.setDefaultTimeout(60000)
      await p.route('**/*',route=>route.abort())
      await p.route(/^http:\/\/lab\.test\//,route=>{
        const file=resolve(root,'.'+decodeURIComponent(new URL(route.request().url()).pathname))
        if(!file.startsWith(root+sep))return route.abort()
        try{return route.fulfill({body:readFileSync(file),contentType:mime[extname(file)]||'application/octet-stream'})}catch{return route.fulfill({status:404,body:'missing'})}
      })
      await p.route(/^http:\/\/page\.test\//,route=>{
        const file=resolve(dir,'.'+decodeURIComponent(new URL(route.request().url()).pathname))
        if(!file.startsWith(dir+sep))return route.abort()
        try{return route.fulfill({body:readFileSync(file),contentType:'text/html; charset=utf-8'})}catch{return route.fulfill({status:404,body:'missing'})}
      })
      try{
        await p.goto('http://page.test/'+name,{waitUntil:'load',timeout:60000})
        await p.waitForTimeout(250)
        const result=await p.evaluate(async()=>{
          const [{audit},{tree},{normalize}]=await Promise.all([
            import('http://lab.test/tests/ruler.mjs'),
            import('http://lab.test/packages/core/recognize/layers.js'),
            import('http://lab.test/packages/core/config.js')
          ])
          const config=mode=>({...normalize({}),recognition:mode})
          const next=tree(document,config('next'))
          const classic=tree(document,config('classic'))
          return {audit:audit(next,classic,document)}
        })
        writeFileSync(resolve(out,'ruler-'+name.replace(/\.html$/,'')+'.json'),JSON.stringify(result,null,2))
        return {ok:result.ok,counts:result.counts}
      }finally{await p.close()}
    })
  }
}
