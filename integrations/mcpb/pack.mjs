import {execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import * as fs from 'node:fs'
const target=resolve('.evidence')
const pkg=JSON.parse(fs.readFileSync('package.json','utf8'))
const manifest=JSON.parse(fs.readFileSync('integrations/mcpb/manifest.json','utf8'))
if(manifest.version!==pkg.version)throw Error(`Version mismatch: manifest ${manifest.version} != package ${pkg.version}`)
const temp=fs.mkdtempSync(join(target,'desktop-'))
try{
  const root=temp
  fs.copyFileSync('integrations/mcpb/manifest.json',join(root,'manifest.json'))
  fs.copyFileSync('integrations/claude/showflat/icon.png',join(root,'icon.png'))
  const runtime=join(root,'server')
  fs.mkdirSync(runtime)
  const tgz=join(target,`showflat-${pkg.version}.tgz`)
  execFileSync('tar',['-xzf',tgz,'-C',runtime,'--strip-components=1','package/packages','package/examples/gosling','package/package.json','package/LICENSE','package/NOTICE','package/THIRD_PARTY_NOTICES'])
  fs.writeFileSync(join(runtime,'main.mjs'),`process.argv.splice(2,Infinity,'mcp')\nawait import('./packages/server/cli.mjs')\n`)
  const archive=join(target,'showflat.mcpb')
  execFileSync('zip',['-q','-X','-r','bundle.zip','manifest.json','icon.png','server'],{cwd:root})
  fs.renameSync(join(root,'bundle.zip'),archive)
  console.log('showflat.mcpb',fs.statSync(archive).size,'bytes')
}finally{fs.rmSync(temp,{recursive:true,force:true})}
