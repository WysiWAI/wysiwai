import {readFileSync} from 'node:fs'
import {applyStatic,stageAssets} from './static.mjs'
import {undo,recover} from './journal.mjs'
import {upgrade} from '../protocol/index.js'

const root=process.cwd()
const [command,file,digest,edits]=process.argv.slice(2)
recover(root)
if(command==='--undo')console.log(undo(root,file))
else if(command==='--stage'&&!digest)console.log(JSON.stringify(stageAssets(root,upgrade(JSON.parse(readFileSync(file,'utf8')))),null,2))
else if(['--apply','--preview','--stage'].includes(command)){
  const data=upgrade(JSON.parse(readFileSync(edits,'utf8')))
  const result=applyStatic(root,file,data,{digest,dry:command==='--preview',mode:command==='--stage'?'devserver':'folder'})
  console.log(JSON.stringify(result,null,2))
}else throw Error('Expected --preview, --apply, --stage or --undo')
