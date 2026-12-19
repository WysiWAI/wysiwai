import {fixture,ready,svg,html} from './local.mjs'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve,join,delimiter} from 'node:path'
import * as fs from 'node:fs'
import assert from 'node:assert/strict'
const text=path=>fs.readFileSync(path,'utf8')
const json=path=>JSON.parse(text(path))
const version=json('package.json').version
const filename=`showflat-${version}.tgz`
const preview=resolve('.evidence',filename)
const size=root=>fs.readdirSync(root,{recursive:true,withFileTypes:true}).reduce((total,f)=>total+(f.isFile()?fs.statSync(join(f.parentPath,f.name)).size:0),0)
function sandbox(t,name){
  const cwd=join(t.dir,name)
  fs.mkdirSync(cwd)
  const env={...process.env,SHOWFLAT_DATA:join(t.dir,name+'-data'),SHOWFLAT_NO_OPEN:'1',LANG:'en_US.UTF-8',npm_config_cache:join(t.dir,'cache'),npm_config_offline:'true',npm_config_ignore_scripts:'true',npm_config_audit:'false',npm_config_fund:'false'}
  const npm=(args,dir=cwd)=>execFileSync('npm',args,{cwd:dir,env,encoding:'utf8'})
  return {cwd,env,npm}
}
async function start({cwd,env},cmd,args){
  const start=performance.now()
  const child=spawn(cmd,args,{cwd,env,detached:true})
  const done=once(child,'exit')
  const stop=async()=>{if(child.exitCode===null)process.kill(-child.pid,'SIGINT');await done}
  const timeout=setTimeout(()=>{if(child.exitCode===null)process.kill(-child.pid,'SIGTERM')},30000)
  try{
    const url=await Promise.race([once(child.stdout,'data').then(([s])=>String(s).split(/\s/)[0]),done.then(()=>{throw Error(cmd+' exited early')})])
    assert.match(url,/^http:\/\/127\.0\.0\.1:/)
    return {url,ms:+(performance.now()-start).toFixed(1),stop}
  }catch(err){await stop();throw err}finally{clearTimeout(timeout)}
}
function install(t,name,archive){
  const s=sandbox(t,name)
  // Keep npm from walking up to the enclosing checkout.
  fs.writeFileSync(join(s.cwd,'package.json'),'{}')
  fs.copyFileSync(archive,join(s.cwd,filename))
  s.npm(['install','--offline','./'+filename])
  s.env.PATH=join(s.cwd,'node_modules/.bin')+delimiter+process.env.PATH
  fs.cpSync(t.root,join(s.cwd,'site'),{recursive:true})
  return s
}
async function measure(t,name,archive){
  const s=install(t,name,archive)
  const app=await start(s,'showflat',['./site'])
  try{return {tgz:fs.statSync(archive).size,installed:size(join(s.cwd,'node_modules')),firstMs:app.ms}}
  finally{await app.stop()}
}
async function tools(s,command='showflat',args=['mcp']){
  const client=new Client({name:'preview',version:'1'})
  try{
    await client.connect(new StdioClientTransport({command,args,cwd:s.cwd,env:s.env}))
    assert.equal((await client.listTools()).tools.length,9)
    const result=await client.callTool({name:'open',arguments:{target:join(s.cwd,'site')}})
    assert.equal(JSON.parse(result.content[0].text).browserConnected,false)
  }finally{await client.close()}
}
export async function release(b,run){
  await run('PackSize',async()=>{
    const t=fixture()
    try{
      const s=sandbox(t,'old')
      s.npm(['pack','--silent','--pack-destination',s.cwd],process.cwd())
      const original=await measure(t,'baseline',join(s.cwd,filename))
      console.log('baseline',original)
      assert.ok(fs.existsSync('scripts/pack.mjs'),'Missing preview builder')
      execFileSync('npm',['run','pack:preview'],{env:s.env,stdio:'inherit'})
      const packed=await measure(t,'packed',preview)
      console.log('packed',packed)
      assert.ok(packed.installed<original.installed/2)
      return {original,packed}
    }finally{t.remove()}
  })
  for(const path of ['claude/.claude-plugin/marketplace.json','claude/showflat/.claude-plugin/plugin.json','codex/.codex-plugin/plugin.json','cursor/install.md','mcpb/manifest.json','mcp.json','server.json'])await run('Host'+path.split('/')[0].split('.')[0]+(path.includes('showflat')?'Plugin':''),()=>{
    const file=path==='claude/.claude-plugin/marketplace.json'?'.claude-plugin/marketplace.json':'integrations/'+path
    if(path.includes('cursor')){
      const link=text(file).match(/cursor:\/\/[^)\s]+/)[0]
      assert.ok(text('README.md').includes(link)&&text('README.zh-CN.md').includes(link))
      assert.deepEqual(JSON.parse(Buffer.from(new URL(link).searchParams.get('config'),'base64')),json('integrations/mcp.json').mcpServers.showflat)
    }else assert.match(JSON.stringify(json(file)),/showflat/)
    if(path.endsWith('/plugin.json')){
      const dir=file.split('/.')[0]
      assert.equal(text(dir+'/skills/showflat/SKILL.md'),text('integrations/skill/SKILL.md'))
      assert.equal(text(dir+'/skills/showflat/SKILL.zh-CN.md'),text('integrations/skill/SKILL.zh-CN.md'))
      assert.deepEqual(json(dir+'/.mcp.json'),json('integrations/mcp.json'))
      assert.equal(json(file).version,version)
    }
    if(path==='mcpb/manifest.json')assert.equal(json(file).version,version)
    if(path==='server.json'){
      assert.equal(json(file).version,version)
      assert.equal(json(file).packages[0].version,version)
    }
    if(path==='mcp.json')assert.ok(JSON.stringify(json(file)).includes('showflat@'+version))
  })
  await run('Hostantigravity',()=>{
    const dir='integrations/antigravity/showflat'
    const manifest=json(dir+'/plugin.json')
    assert.equal(manifest.$schema,'https://antigravity.google/schemas/v1/plugin.json')
    assert.equal(manifest.name,'showflat')
    assert.equal(manifest.displayName,'WysiWAI')
    assert.equal(manifest.version,version)
    assert.equal(manifest.license,'Apache-2.0')
    assert.equal(manifest.logo,'assets/logo.png')
    assert.ok(Array.isArray(manifest.suggestedPrompts)&&manifest.suggestedPrompts.length>=1&&manifest.suggestedPrompts.length<=3)
    assert.deepEqual(json(dir+'/mcp_config.json'),json('integrations/mcp.json'))
    assert.equal(text(dir+'/skills/showflat/SKILL.md'),text('integrations/skill/SKILL.md'))
    assert.equal(text(dir+'/skills/showflat/SKILL.zh-CN.md'),text('integrations/skill/SKILL.zh-CN.md'))
    assert.deepEqual(fs.readFileSync(dir+'/assets/logo.png'),fs.readFileSync('integrations/claude/showflat/icon.png'))
    assert.ok(text(dir+'/README.md').match(/[a-z]+/gi).length>=40)
  })
  await run('AliasSync',()=>{
    const alias=json('scripts/alias/package.json')
    assert.equal(alias.version,version)
    assert.equal(alias.dependencies.showflat,version)
    assert.ok(fs.statSync('scripts/alias/cli.mjs').mode&0o111,'scripts/alias/cli.mjs must be executable')
  })
  for(const file of ['README.md','README.zh-CN.md'])await run(file.includes('zh')?'GuideZH':'GuideEN',()=>{
    const doc=text(file),pics=[...doc.matchAll(/!\[.*?\]\((docs\/.*?\.jpg)\)/g)]
    assert.equal(pics.length,3)
    for(const [,path] of pics)assert.ok(fs.statSync(path).size<300000)
    for(const word of ['ownerNotes','browserConnected','showflat ./site','showflat mcp','Node','npx showflat'])assert.ok(doc.includes(word),word)
  })
  await run('Notices',()=>{
    const doc=text('THIRD_PARTY_NOTICES')
    for(const term of ['@modelcontextprotocol/sdk','zod','icons','ridge.svg','fonts'])assert.ok(doc.includes(term),term)
    assert.equal(text('.evidence/THIRD_PARTY_NOTICES'),doc)
    for(const item of json('.evidence/modules.json'))assert.ok(doc.includes(item),item)
  })
  await run('License',()=>{
    const all=['package.json','scripts/alias/package.json','integrations/claude/showflat/.claude-plugin/plugin.json','integrations/codex/.codex-plugin/plugin.json','integrations/antigravity/showflat/plugin.json','integrations/mcpb/manifest.json']
    assert.deepEqual(all.map(f=>json(f).license),all.map(()=>'Apache-2.0'))
    assert.equal(json('package-lock.json').packages[''].license,'Apache-2.0')
    assert.match(text('LICENSE'),/Apache License\s+Version 2\.0/);assert.equal(text('scripts/alias/LICENSE'),text('LICENSE'))
    assert.match(text('NOTICE'),/WysiWAI maintainers/)
    // MingCute artwork was changed, so the credit has to name it, its license and the changes.
    for(const f of ['NOTICE','THIRD_PARTY_NOTICES'])assert.match(text(f),/MingCute Icons[\s\S]*Apache[\s\S]*(redrawn|modified)/i)
  })
  await run('Community',()=>{
    const files=['CONTRIBUTING.md','SECURITY.md','CHANGELOG.md','.github/ISSUE_TEMPLATE/bug.md']
    assert.deepEqual(files.filter(f=>!fs.existsSync(f)),[])
    for(const f of files)assert.ok(text(f).length>100)
  })
  await run('Actions',()=>{
    const ci=text('.github/workflows/ci.yml')
    for(const term of ['ubuntu-24.04','macos-latest','windows-latest','--full','--only'])assert.ok(ci.includes(term))
  })
  await run('GuideShots',async()=>{
    const t=fixture()
    let p,app
    try{
      fs.cpSync('examples',t.root,{recursive:true});fs.copyFileSync(t.root+'/en.html',t.page)
      app=await (await import('../packages/server/host.mjs')).host(t.root,{data:t.data})
      const v=await ready(b,app.url);p=v.p
      const {u,f}=v
      const shot=async name=>{
        await p.mouse.move(1,1);await p.waitForTimeout(250)
        await p.screenshot({path:'.evidence/'+name+'.jpg',type:'jpeg',quality:86,animations:'disabled'})
      }
      await f.locator('#title').dblclick();await u.locator('[data-inline]').fill('A quiet evening by the lake');await p.keyboard.press('Enter')
      await shot('select')
      await u.locator('.left nav button').last().click();await shot('palette')
      await u.locator('.left nav button').last().click()
      const room=u.locator('.swatches')
      await room.locator('[data-kind=Color] [data-sample]').first().click()
      await u.locator('.flash').first().waitFor()
      await room.locator('[data-choose]').click()
      await room.locator('[data-all]').check()
      const download=p.waitForEvent('download')
      await room.getByRole('button',{name:'tokens.css'}).click()
      assert.equal((await download).suggestedFilename(),'tokens.css')
      await u.locator('#write').click();await p.locator('dialog[open]').waitFor();await shot('review')
    }finally{await p?.close();await app?.close();t.remove()}
  })
  await run('GuideInstall',async()=>{
    const t=fixture()
    let app,p
    try{
      const s=install(t,'guide',preview)
      const global=sandbox(t,'global')
      fs.copyFileSync(preview,join(global.cwd,filename))
      global.env.npm_config_prefix=join(global.cwd,'prefix')
      global.npm(['install','--offline','-g','./'+filename])
      global.env.PATH=join(global.cwd,'prefix/bin')+delimiter+process.env.PATH
      assert.equal(execFileSync('showflat',['--version'],global).toString().trim(),version)
      app=await start({...global,cwd:s.cwd},'showflat',['./site'])
      await app.stop();app=null
      const local=s.env.PATH
      s.env.PATH=process.env.PATH
      app=await start(s,'npx',['showflat']);p=await b.newPage();await p.goto(app.url);await p.locator('#target').waitFor()
      await p.locator('#target').fill(join(s.cwd,'site'));await p.locator('#target').press('Enter')
      await p.frameLocator('#editor').locator('.layer').first().waitFor()
      await p.close();await app.stop();app=null;s.env.PATH=local
      const installed=join(s.cwd,'node_modules/showflat')
      assert.equal(text(installed+'/THIRD_PARTY_NOTICES'),text('THIRD_PARTY_NOTICES'))
      for(const path of ['claude/showflat','codex'])assert.ok(fs.existsSync(join(installed,'integrations',path,'.mcp.json')))
      for(const file of ['plugin.json','mcp_config.json','skills/showflat/SKILL.md','assets/logo.png','README.md'])assert.ok(fs.existsSync(join(installed,'integrations/antigravity/showflat',file)),file)
      await tools({...global,cwd:s.cwd})
      app=await start(s,'showflat',['./site'])
      const v=await ready(b,app.url);p=v.p
      const {u,f}=v
      await f.locator('#hero').dblclick();await u.locator('[data-inline]').fill('Hello there');await p.keyboard.press('Enter')
      await f.locator('#photo').click()
      const chooser=p.waitForEvent('filechooser')
      await u.getByRole('button',{name:/Replace image/i}).first().click()
      await (await chooser).setFiles({name:'fresh.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svg.replace('blue','red'))})
      await u.getByText(/Replaced|Updated|Swapped|changed/i).first().waitFor()
      const note=u.getByLabel('Note to AI · Blue Pencil',{exact:true})
      await note.fill('Make this brighter');await note.blur()
      await u.locator('.left nav button').last().click()
      const room=u.locator('.swatches')
      await room.locator('[data-kind=Color] [data-sample]').first().click()
      await u.locator('.flash').first().waitFor()
      await room.locator('[data-choose]').click()
      await room.locator('[data-all]').check()
      const download=p.waitForEvent('download')
      await room.getByRole('button',{name:'tokens.css'}).click()
      assert.equal((await download).suggestedFilename(),'tokens.css')
      await u.locator('#write').click();await p.locator('dialog[open]').waitFor()
      assert.match(await p.locator('dialog').innerText(),/Make this brighter/)
      await p.locator('#confirm').click();await p.locator('#undo').waitFor()
      const page=join(s.cwd,'site/index.html'),image=join(s.cwd,'site/images/fresh.svg')
      assert.match(text(page),/Hello there/);assert.match(text(page),/images\/fresh.svg/);assert.match(text(image),/red/)
      await p.frameLocator('#editor').locator('.layer').first().waitFor()
      await p.locator('#undo').click();await p.locator('#undo').waitFor({state:'hidden'})
      assert.deepEqual(fs.readFileSync(page),Buffer.from(html));assert.ok(!fs.existsSync(image))
      assert.equal(text(join(s.cwd,'site/before.svg')),svg)
      return 'local, global, npx start, MCP open + nine tools, text/image/note, confirm and byte undo'
    }finally{await p?.close();await app?.stop();t.remove()}
  })
  await run('ReleaseArchive',()=>{
    // The publishable archive differs from the preview only in its package manifest.
    execFileSync('npm',['run','pack:release'],{stdio:'inherit',env:{...process.env,npm_config_cache:resolve('.evidence/npm-cache')}})
    const read=archive=>file=>execFileSync('tar',['-xzOf',archive,'package/'+file],{encoding:'utf8'})
    const open=read(resolve('.evidence/publish',filename)),closed=read(preview)
    const pkg=JSON.parse(open('package.json')),draft=JSON.parse(closed('package.json'))
    assert.equal('private' in pkg,false);assert.equal(draft.private,true)
    assert.equal(pkg.repository.url,'git+'+json('integrations/claude/showflat/.claude-plugin/plugin.json').repository+'.git')
    assert.equal(pkg.mcpName,json('integrations/server.json').name)
    assert.equal(pkg.version,json('package.json').version)
    for(const file of ['packages/mcp/server.mjs','README.md'])assert.equal(open(file),closed(file))
    for(const file of ['README.md','README.zh-CN.md']){
      const body=open(file)
      assert.doesNotMatch(body,/Unpublished|After publication|\.tgz|还没上架|上架以后/)
      assert.doesNotMatch(body,/\(docs\/guide(?:\.zh-CN)?\.md\)/,'packaged README must not contain broken relative guide links')
    }
    const tarList=execFileSync('tar',['-tzf',resolve('.evidence/publish',filename)],{encoding:'utf8'})
    assert.doesNotMatch(tarList,/integrations\/mcpb\/pack\.mjs/)
    for(const file of ['plugin.json','mcp_config.json','skills/showflat/SKILL.md','assets/logo.png','README.md']){
      assert.ok(tarList.includes('package/integrations/antigravity/showflat/'+file),file)
    }
    return Object.keys(pkg)
  })
  await run('DesktopBundle',async()=>{
    const t=fixture()
    try{
      const s=sandbox(t,'desktop')
      execFileSync(process.execPath,['integrations/mcpb/pack.mjs'],{env:s.env,stdio:'inherit'})
      execFileSync('unzip',['-q',resolve('.evidence/showflat.mcpb')],{cwd:s.cwd})
      const manifest=json(join(s.cwd,'manifest.json'))
      assert.deepEqual(fs.readFileSync(join(s.cwd,manifest.icon)),fs.readFileSync('integrations/claude/showflat/icon.png'))
      assert.ok(fs.existsSync(join(s.cwd,'server/examples/gosling/img/goose.webp')),'desktop bundle must include sample shop')
      assert.ok(fs.existsSync(join(s.cwd,'server/examples/gosling/fonts/OFL.txt')),'desktop bundle must include OFL license')
      fs.cpSync(t.root,join(s.cwd,'site'),{recursive:true})
      await tools(s,process.execPath,[join(s.cwd,manifest.server.entry_point)])
    }finally{t.remove()}
  })
}
