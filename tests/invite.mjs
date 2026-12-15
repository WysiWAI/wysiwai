import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {fixture} from './local.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export async function invite(run){
  for(const mode of ['Success','Failed','Timeout','Off'])await run('Invite'+mode,async()=>{
    const t=fixture(),client=new Client({name:'test',version:'1'})
    try{
      const args=mode==='Off'?['packages/server/cli.mjs','mcp']:['--input-type=module','-e',
        "import {start} from './packages/mcp/server.mjs';await start(false,async()=>"+(mode!=='Failed')+")"]
      await client.connect(new StdioClientTransport({command:process.execPath,args,env:{SHOWFLAT_NO_OPEN:'1',SHOWFLAT_DATA:t.data}}))
      const open=async()=>{
        const r=await client.callTool({name:'open',arguments:{target:t.root}})
        assert.ok(!r.isError)
        return JSON.parse(r.content[0].text)
      }
      let result=await open()
      if(mode==='Success'){
        assert.ok(!result.url,'automatic open exposed URL')
        assert.match(result.hint,/opened.*browser/i)
        assert.ok(!(await open()).url)
        const r=await client.callTool({name:'selection',arguments:{}})
        assert.doesNotMatch(r.content[0].text,/http/)
        return
      }
      if(mode==='Timeout'){
        assert.ok(!result.url,'immediate invitation')
        await new Promise(done=>setTimeout(done,15500))
        result=await open()
      }
      assert.ok(new URL(result.url).hash.startsWith('#join-'))
      assert.match(result.hint,/human.*do not open/i)
    }finally{await client.close();t.remove()}
  })
  await run('InviteDocs',()=>{
    for(const path of ['README.md','README.zh-CN.md','SECURITY.md'])assert.match(readFileSync(path,'utf8'),/15 (seconds|秒)/)
  })
}
