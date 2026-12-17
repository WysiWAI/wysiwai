import {join,resolve} from 'node:path'
import * as fs from 'node:fs'
const read=path=>fs.readFileSync(path,'utf8').trim()
export function notices(ids){
  const roots=new Set()
  for(const id of ids){
    const match=id.replaceAll('\\','/').match(/^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//)
    if(match)roots.add(match[1])
  }
  if(roots.size<2)throw Error('No dependency graph')
  // Include the emitter credit as well, since generated interop helpers may ship.
  roots.add(resolve('node_modules/rolldown'))
  const modules=[],sections=[]
  for(const root of [...roots].sort()){
    const pkg=JSON.parse(read(join(root,'package.json')))
    const label=`${pkg.name}@${pkg.version} (${pkg.license})`
    modules.push(label)
    const files=fs.readdirSync(root).filter(n=>/^(license|licence|copying|notice)(\.|$)/i.test(n)).sort()
    if(!files.some(n=>!/^(notice)/i.test(n)))throw Error('Missing license for '+label)
    sections.push([label,...files.map(f=>read(join(root,f)))].join('\n\n'))
  }
  const header=`WysiWAI distribution credits

The wordmark, ridge.svg, star.svg and sample page artwork are original and
covered by the project Apache-2.0 license. The editor icons are adapted from
or drawn in the manner of MingCute Icons (Apache-2.0,
https://github.com/mingcute-design/mingcute-icons). The brush and pen icons
were redrawn from brush_3_ai and pen_ai. The license text is in LICENSE. Screenshots show the supplied examples.
System fonts are referenced by name. No font files are distributed.

The browser editor has no runtime dependencies. The following list covers
the stdio bundle module graph and the Rolldown emitter. Build and test tools
such as Vite, React, Playwright and design.md are not shipped as applications.
Full upstream license texts follow.`
  return {modules,licenses:[header,...sections].join('\n\n----------------------------------------\n\n')+'\n'}
}
