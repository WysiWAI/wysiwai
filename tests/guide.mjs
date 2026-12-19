import {existsSync,readFileSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'
// The guide names buttons the way the screen does. Renaming one here or there has to show up.
const said={
  zh:['终端','共 6 处','标题像店员在招呼人','别再黄了','用共见打开这个文件夹','看看我选的和留言，提个改法'],
  en:['docs','Claude Code','Codex','Antigravity','Cursor and others']}
const read=f=>readFileSync(f,'utf8')
export async function guide(b,run){
  await run('GuideBook',async()=>{
    const all=[]
    for(const [lang,file,core] of [['zh','docs/guide.zh-CN.md','zh-CN'],['en','docs/guide.md','en']]){
      const text=read(file)
      const screen=read(`packages/core/locales/${core}.js`)+read('packages/server/client/locales/index.js')+read('packages/server/client/locales/review.js')
      const names=lang==='zh'?[...text.matchAll(/「([^」]+)」/g)].map(m=>m[1])
        :[...text.matchAll(/\*\*([A-Z][^*]{2,40}?)\*\*/g)].map(m=>m[1]).filter(n=>!/[.?:]$/.test(n))
      const missing=[...new Set(names)].filter(n=>!said[lang].includes(n)&&!screen.includes(n))
      assert.deepEqual(missing,[],file)
      const pictures=[...text.matchAll(/!\[([^\]]+)\]\((guide\/[^)]+)\)/g)]
      assert.ok(pictures.length>=9)
      for(const [,alt,path] of pictures){
        assert.ok(alt.length>4);assert.ok(existsSync('docs/'+path),path);assert.ok(statSync('docs/'+path).size<220000,path)
      }
      assert.doesNotMatch(text,/—/)
      all.push([(text.match(/^#+ /gm)||[]).length,pictures.length,(text.match(/^\|/gm)||[]).length])
    }
    assert.deepEqual(all[0],all[1],'Both languages cover the same ground')
    return all[0]
  })
}
