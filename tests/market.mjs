import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {existsSync,readFileSync} from 'node:fs'
import {demo} from './examples.mjs'
const json=file=>JSON.parse(readFileSync(file,'utf8'))
export async function market(b,run){
  await run('MarketPaths',()=>{
    const version=json('package.json').version
    const claude=json('.claude-plugin/marketplace.json')
    const catalogPath='.agents/plugins/marketplace.json'
    const codex=json(catalogPath)
    assert.ok(!existsSync('integrations/codex/marketplace.json'))
    assert.ok(claude.description||claude.metadata?.description)
    assert.equal(claude.plugins[0].version,version)
    assert.equal(claude.plugins[0].source,'./integrations/claude/showflat')
    assert.deepEqual(codex.plugins[0].source,{source:'local',path:'./integrations/codex'})
    assert.deepEqual(codex.plugins[0].policy,{installation:'AVAILABLE',authentication:'ON_INSTALL'})
    assert.ok(!existsSync('integrations/claude/.claude-plugin/marketplace.json'))
    for(const [catalog,host] of [[claude,'claude'],[codex,'codex']]){
      assert.equal(catalog.name,'wysiwai')
      const {source,name}=catalog.plugins[0]
      const folder=source.path||source
      const manifest=json(folder+'/.'+host+'-plugin/plugin.json')
      assert.equal(manifest.version,version)
      assert.equal(manifest.name,name)
      assert.ok(existsSync(folder+'/skills/showflat/SKILL.md'))
      assert.ok(json(folder+'/.mcp.json').mcpServers.showflat)
    }
    return {version,codex:catalogPath}
  })
  await run('MarketCommands',()=>{
    for(const file of ['README.md','README.zh-CN.md']){
      const guide=readFileSync(file,'utf8')
      for(const tool of ['claude','codex']){
        assert.ok(guide.includes(tool+' plugin marketplace add WysiWAI/wysiwai'),tool)
        assert.ok(guide.includes(tool+' plugin '+(tool==='claude'?'install':'add')+' showflat@wysiwai'))
      }
    }
  })
  await run('MarketReadme',()=>{
    assert.ok(readFileSync('integrations/claude/showflat/README.md','utf8').match(/[a-z]+/gi).length>=40)
  })
  await run('MarketIcon',async()=>{
    const {p,u}=await demo(b)
    try{
      const mark=await u.locator('.brand svg').first().evaluate(n=>n.outerHTML)
      await p.setViewportSize({width:512,height:512})
      await p.setContent('<body style="margin:0;background:#ffe885"><style>svg{width:100%;height:100%;fill:none;stroke:#683f3a;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}</style>'+mark)
      const png=await p.screenshot({path:'.evidence/market-icon.png'})
      const committed=readFileSync('integrations/claude/showflat/icon.png')
      assert.equal(committed.readUInt32BE(16),512)
      assert.equal(committed.readUInt32BE(20),512)
      assert.equal(committed[25],2)
      assert.equal(committed.subarray(1,4).toString(),'PNG')
      const corner=await p.evaluate(async src=>{
        const image=new Image();image.src=src;await image.decode()
        const c=document.createElement('canvas').getContext('2d');c.drawImage(image,0,0);return [...c.getImageData(4,4,1,1).data]
      },'data:image/png;base64,'+committed.toString('base64'))
      assert.deepEqual(corner,[255,232,133,255])
      return [committed.length,png.length]
    }finally{await p.close()}
  })
  await run('MarketAntigravity',()=>{
    const dir='integrations/antigravity/showflat'
    const version=json('package.json').version
    const manifest=json(dir+'/plugin.json')
    assert.equal(manifest.$schema,'https://antigravity.google/schemas/v1/plugin.json')
    assert.equal(manifest.name,'showflat')
    assert.equal(manifest.displayName,'WysiWAI')
    assert.equal(manifest.version,version)
    assert.equal(manifest.license,'Apache-2.0')
    assert.ok(manifest.description.length>=120&&manifest.description.length<=160,'description length '+manifest.description.length)
    assert.equal(manifest.logo,'assets/logo.png')
    assert.deepEqual(manifest.author,{name:'WysiWAI maintainers',url:'https://non-standard-protocol.space/wysiwai/'})
    assert.equal(manifest.homepage,'https://non-standard-protocol.space/wysiwai/')
    assert.equal(manifest.repository,'https://github.com/WysiWAI/wysiwai')
    assert.ok(Array.isArray(manifest.suggestedPrompts)&&manifest.suggestedPrompts.length===3)
    for(const prompt of manifest.suggestedPrompts)assert.ok(typeof prompt==='string'&&prompt.trim().length>0)
    assert.deepEqual(json(dir+'/mcp_config.json'),json('integrations/mcp.json'))
    assert.equal(readFileSync(dir+'/skills/showflat/SKILL.md','utf8'),readFileSync('integrations/skill/SKILL.md','utf8'))
    assert.equal(readFileSync(dir+'/skills/showflat/SKILL.zh-CN.md','utf8'),readFileSync('integrations/skill/SKILL.zh-CN.md','utf8'))
    assert.deepEqual(readFileSync(dir+'/assets/logo.png'),readFileSync('integrations/claude/showflat/icon.png'))
    assert.ok(readFileSync(dir+'/README.md','utf8').match(/[a-z]+/gi).length>=40)
    for(const file of ['README.md','README.zh-CN.md']){
      const doc=readFileSync(file,'utf8')
      assert.ok(doc.includes('agy plugin install ./wysiwai/integrations/antigravity/showflat'),file)
      assert.ok(doc.includes('mcp_config.json'),file)
    }
    const res=spawnSync('agy',['plugin','validate','--strict','--json',dir],{encoding:'utf8'})
    if(res.error?.code==='ENOENT')return {validated:false,reason:'agy not on PATH'}
    assert.equal(res.error,undefined,String(res.error))
    assert.equal(res.status,0,res.stderr||res.stdout)
    const report=JSON.parse(res.stdout)
    const bad=(report.findings||[]).filter(f=>f.severity==='error'||f.severity==='warning')
    assert.deepEqual(bad,[])
    assert.equal(report.name,'showflat')
    assert.equal(report.components?.mcpServers,1)
    assert.equal(report.components?.skills,1)
    return {validated:true,components:report.components,findings:report.findings.length}
  })
}
