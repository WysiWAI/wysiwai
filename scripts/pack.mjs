import {rolldown} from 'rolldown'
import {isBuiltin} from 'node:module'
import {resolve,join} from 'node:path'
import * as fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {notices} from './notices.mjs'
const target=resolve('.evidence')
fs.mkdirSync(target,{recursive:true})
const read=file=>fs.readFileSync(file,'utf8')
const pkg=JSON.parse(read('package.json'))
const mcp='packages/mcp/server.mjs'
const bundle=await rolldown({input:mcp,platform:'node',external:id=>isBuiltin(id)||['../server/host.mjs','../server/state.mjs'].includes(id)})
const banner=`import {createRequire as localRequire} from 'node:module';const require=localRequire(import.meta.url);`
const {output}=await bundle.generate({format:'esm',minify:true,codeSplitting:false,banner})
await bundle.close()
if(output.length!==1||output[0].type!=='chunk')throw Error('Expected one stdio module')
const chunk=output[0]
const {licenses,modules}=notices(chunk.moduleIds||Object.keys(chunk.modules))
const temp=fs.mkdtempDisposableSync(join(target,'release-'))
try{
  const stage=temp.path
  for(const item of ['packages','LICENSE','README.md','README.zh-CN.md','docs','examples','integrations']){
    fs.cpSync(item,join(stage,item),{recursive:true})
  }
  fs.writeFileSync(join(stage,mcp),chunk.code)
  fs.writeFileSync(join(stage,'THIRD_PARTY_NOTICES'),licenses)
  fs.writeFileSync(join(target,'THIRD_PARTY_NOTICES'),licenses)
  fs.writeFileSync(join(target,'modules.json'),JSON.stringify(modules,null,2))
  const {name,version,bin,author,license,engines,type}=pkg
  const manifest={name,version,bin,author,license,engines,type,private:true,mcpName:'io.github.WysiWAI/showflat',description:'Review local web pages and propose edits on a shared canvas.'}
  fs.writeFileSync(join(stage,'package.json'),JSON.stringify(manifest,null,2)+'\n')
  const file=execFileSync('npm',['pack','--offline','--silent','--ignore-scripts','--pack-destination',target],{cwd:stage,encoding:'utf8'}).trim()
  console.log(file,chunk.code.length,'characters',modules.length,'licenses')
}finally{temp.remove()}
