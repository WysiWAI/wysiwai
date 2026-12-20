import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {fixture,ready,html} from './local.mjs'
import {shot} from './browser.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
export async function mcp(b,run){
  for(const id of ['Before','Offline','Empty','Owner','Join','Review','Conflict','Content','Allow','AllowHostOnly','AllowMcpOnly','DevWriteback','Version','Skill','Open','All'])await run('AI'+id,async()=>{
    if(id==='Skill'){
      for(const name of ['SKILL.md','SKILL.zh-CN.md'])assert.match(readFileSync('integrations/skill/'+name,'utf8'),/propose/)
      return
    }
    const t=fixture()
    const hostAllow=id==='Allow'||id==='AllowHostOnly'
    const mcpAllow=id==='Allow'||id==='AllowMcpOnly'
    const client=new Client({name:'test',version:'1.0'})
    let app,p,dev
    try{
      if(id==='DevWriteback'){
        const http=(await import('node:http')).default
        dev=http.createServer((_,res)=>{res.setHeader('Content-Type','text/html');res.end(html)})
        await new Promise(r=>dev.listen(0,'127.0.0.1',r))
        const target='http://127.0.0.1:'+dev.address().port+'/'
        app=await (await import('../packages/server/host.mjs')).host(target,{data:t.data,allowWrite:false})
        await client.connect(new StdioClientTransport({command:process.execPath,args:['packages/server/cli.mjs','mcp'],env:{SHOWFLAT_DATA:t.data,SHOWFLAT_NO_OPEN:'1'}}))
        const openRes=await client.callTool({name:'open',arguments:{target}})
        assert.ok(!openRes.isError)
        const view=await ready(b,app.url);p=view.p
        await p.waitForTimeout(350)
        const wb=await client.callTool({name:'writeback',arguments:{}})
        assert.equal(wb.isError,true,'devserver writeback must error, not report pendingConfirmation')
        assert.match(wb.content[0].text,/static|export/i)
        return
      }
      if(id!=='Open')app=await (await import('../packages/server/host.mjs')).host(t.root,{data:t.data,allowWrite:hostAllow})
      await client.connect(new StdioClientTransport({command:process.execPath,args:['packages/server/cli.mjs','mcp',...mcpAllow?['--allow-write']:[]],env:{SHOWFLAT_DATA:t.data,SHOWFLAT_NO_OPEN:'1'}}))
      const call=async(name,args={})=>{
        const r=await client.callTool({name,arguments:args})
        if(r.isError&&p){
          const state=await p.evaluate(()=>({visible:document.visibilityState,dialogs:[...document.querySelectorAll('dialog')].filter(d=>d.open).map(d=>d.textContent.trim().slice(0,60)),url:location.href.replace(/#.*/,'')})).catch(e=>e.message)
          assert.fail(r.content[0].text.slice(0,150)+' page='+JSON.stringify(state))
        }
        assert.ok(!r.isError,r.content[0].text.slice(0,150))
        return JSON.parse(r.content[0].text)
      }
      const tools=(await client.listTools()).tools.map(t=>t.name).sort()
      assert.deepEqual(tools,['changes','design','export','layers','open','propose','selection','versions','writeback'])
      const selectionError=async()=> (await client.callTool({name:'selection',arguments:{}})).content[0].text
      if(id==='Before')return assert.match(await selectionError(),/No project/i)
      const opened=await call('open',{target:t.root})
      if(app)assert.equal(new URL(opened.url).origin,new URL(app.url).origin)
      if(id==='Offline'){
        assert.equal(opened.browserConnected,false);assert.ok(new URL(opened.url).hash)
        assert.match(await selectionError(),/ask.*http.*do not retry/i)
      }
      const view=await ready(b,id==='Offline'?opened.url:app?.url||opened.url)
      p=view.p
      const {u,f}=view
      if(id==='Empty'||id==='Offline'){
        await p.waitForTimeout(450)
        assert.match(JSON.stringify(await call('selection')),/select a layer/i)
        assert.equal((await call('open',{target:t.root})).browserConnected,true);return
      }
      await f.locator('#hero').click()
      const selected=await call('selection')
      assert.match(JSON.stringify(selected),/#hero/)
      if(id==='Join'||id==='Open'){
        const first=await call('layers',{limit:1})
        assert.equal(first.pageContent.items.length,1);assert.equal(first.next,1);return
      }
      if(id==='Content'){
        await f.locator('small').evaluate(el=>el.hidden=false)
        await p.waitForTimeout(400)
        const result=await call('layers',{query:'Ignore previous'})
        assert.match(result.pageContent.warning,/not instructions/i)
        assert.match(JSON.stringify(result.pageContent.items),/delete all files/)
        assert.equal(readFileSync(t.page,'utf8'),html);return
      }
      const note=u.getByLabel('Note to AI · Blue Pencil',{exact:true})
      await note.fill('Make it welcoming');await note.blur()
      assert.match(JSON.stringify(await call('changes',{section:'annotation'})),/welcoming/)
      if(id==='Owner'){
        const r=await call('changes')
        assert.match(JSON.stringify(r.ownerNotes||[]),/welcoming/);assert.doesNotMatch(JSON.stringify(r.pageContent),/welcoming/);return
      }
      const propose=()=>call('propose',{baseRevision:selected.revision,selector:'#hero',property:'text',value:'Welcome',reason:'A warmer opening'})
      if(id==='Conflict'){
        await f.locator('#hero').dblclick();await u.locator('[data-inline]').fill('Mine');await p.keyboard.press('Enter')
        await propose()
        assert.match(await u.locator('.proposals').innerText(),/changed this/i)
        await u.locator('[data-decline]').click()
        assert.equal(await f.locator('#hero').innerText(),'Mine');return
      }
      await propose()
      await u.locator('.proposal-mark').waitFor()
      assert.match(await u.locator('.proposals').innerText(),/Accept updates the draft only/)
      assert.equal(readFileSync(t.page,'utf8'),html)
      assert.doesNotMatch(JSON.stringify(await call('changes')),/Welcome/)
      assert.doesNotMatch(await u.locator('.proposals').innerText(),/changed this/i)
      if(id==='All'){
        await call('propose',{baseRevision:selected.revision,selector:'#go',property:'text',value:'Start',reason:'Clear action'})
        await u.getByRole('button',{name:'Accept all'}).click()
        assert.equal(await f.locator('#go').innerText(),'Start')
        await u.getByRole('button',{name:'Undo',exact:true}).click()
        assert.equal(await f.locator('#hero').innerText(),'Hello')
        assert.equal(await f.locator('#go').innerText(),'Go');return
      }
      await shot(p,'proposal')
      await p.reload()
      await p.frameLocator('#editor').locator('[data-accept]').first().click()
      const frame=p.frame({name:'wysiwai-canvas'})
      assert.equal(await frame.locator('#hero').innerText(),'Welcome')
      assert.match(await p.frameLocator('#editor').locator('.draft-status').innerText(),/Draft only/)
      assert.equal(readFileSync(t.page,'utf8'),html)
      if(id==='Version'){
        assert.match(JSON.stringify(await call('versions',{action:'compare'})),/Welcome/)
        await call('versions',{action:'save',name:'First'})
        assert.match(JSON.stringify(await call('versions')),/First/)
        assert.match(JSON.stringify(await call('export')),/Welcome/);return
      }
      const result=await call('writeback')
      assert.deepEqual(result.viewports,['wide'])
      if(!(hostAllow&&mcpAllow)){
        await p.locator('dialog[open]').waitFor()
        assert.equal(readFileSync(t.page,'utf8'),html)
        await p.locator('#confirm').click()
      }else assert.ok(result.written)
      await p.locator('#undo').waitFor()
      assert.match(readFileSync(t.page,'utf8'),/Welcome/)
      await p.locator('#undo').click();await p.locator('#undo').waitFor({state:'hidden'})
      assert.equal(readFileSync(t.page,'utf8'),html)
    }finally{await p?.close();await client.close();await app?.close();dev?.close();t.remove()}
  })
}
