import {logic,dir} from './logic.mjs'
import {browser,shot} from './browser.mjs'
import {examples} from './examples.mjs'
import {realRuler} from './real-ruler.mjs'
import {resolve} from 'node:path'
import {writeFileSync,mkdirSync} from 'node:fs'
const args=process.argv.slice(2)
if(!(args.length===1&&args[0]==='--full'||args.length===2&&args[0]==='--only'&&/^[\w-]+(,[\w-]+)*$/.test(args[1])))throw Error('Expected --full or --only A,B')
const chosen=args[1]?.split(',')
const results=[]
async function run(id,fn,p){
  if(chosen&&!chosen.includes(id))return
  try{
    const actual=await fn()
    if(p)await shot(p,'case-'+id)
    results.push({id,ok:true,actual})
    console.log('PASS',id,JSON.stringify(actual)?.slice(0,500))
  }catch(err){
    console.error('FAIL',id,err.stack?.slice(0,1000))
    if(p)await shot(p,'error-'+id).catch(()=>{})
    results.push({id,ok:false,error:String(err).slice(0,500)})
    process.exitCode=1
  }
}
let b
try{
  await run('logic',logic)
  b=await browser()
  await realRuler(b,run)
  await (await import('./layout.mjs')).layout(b,run)
  await (await import('./market.mjs')).market(b,run)
  await (await import("./invite.mjs")).invite(run)
  await (await import("./widths.mjs")).widths(b,run)
  await (await import("./finish.mjs")).finish(b,run)
  await (await import('./desk.mjs')).desk(b,run)
  await (await import('./names.mjs')).names(b,run)
  await (await import('./feedback.mjs')).feedback(b,run)
  await (await import('./guide.mjs')).guide(b,run)
  await (await import('./lines.mjs')).lines(b,run)
  await (await import('./tilted.mjs')).tilted(b,run)
  await (await import('./release.mjs')).release(b,run)
  await (await import('./write-sequences.mjs')).writeSequences(b,run)
  await (await import('./sequences.mjs')).sequences(b,run)
  await (await import('./refresh.mjs')).refresh(b,run)
  await examples(b,run)
  await (await import('./appearance.mjs')).appearance(b,run)
  await (await import('./colors.mjs')).colors(b,run)
  await (await import('./mcp.mjs')).mcp(b,run)
  await (await import('./swatches.mjs')).swatches(b,run)
  await (await import('./reasons.mjs')).reasons(b,run)
  await (await import("./local.mjs")).local(b,run)
  await (await import("./refine.mjs")).standalone(b,run)
  await (await import("./refine.mjs")).refine(b,run)
  await (await import('./shadows.mjs')).shadows(b,run)
  await (await import('./notes.mjs')).notes(b,run)
  await (await import('./artwork.mjs')).artwork(b,run)
  await (await import('./markup.mjs')).markup(b,run)
  await (await import('./copyedit.mjs')).copyedit(b,run)
  await (await import('./languages.mjs')).languages(b,run)
  await (await import('./foundation.mjs')).foundation(b,run)
  await (await import('./audit-browser.mjs')).auditBrowser(b,run)
  for(const name of ['groups','adapt','round2','actions'])await (await import('./'+name+'.mjs'))[name](b,run,chosen)
}finally{
  await b?.close()
  if(chosen?.some(id=>!results.some(r=>r.id===id)))process.exitCode=1
  const summary={engine:b?.version(),time:new Date().toISOString(),chosen,passed:results.filter(r=>r.ok).length,failed:results.filter(r=>!r.ok).length,results}
  mkdirSync(resolve(dir,'../.evidence'),{recursive:true})
  writeFileSync(resolve(dir,'../.evidence',chosen?'partial.json':'summary.json'),JSON.stringify({...summary,results:undefined}).slice(0,-1)+',\n"results":[\n'+results.map(r=>JSON.stringify(r)).join(',\n')+'\n]}\n')
  console.log('SUMMARY',summary.passed,summary.failed)
}
