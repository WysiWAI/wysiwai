import assert from 'node:assert/strict'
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
}
