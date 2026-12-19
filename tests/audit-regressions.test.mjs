import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import * as fs from 'node:fs'
import {join, resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash} from 'node:crypto'
import {applyStatic} from '../packages/server/static.mjs'
import {transact, recover, undo} from '../packages/server/journal.mjs'
import {host} from '../packages/server/host.mjs'
import {upgrade} from '../packages/core/protocol.js'

const sha = data => createHash('sha256').update(data).digest('hex')

function tempSite(files = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'wysiwai-audit-')))
  const root = join(dir, 'site')
  const data = join(dir, 'data')
  fs.mkdirSync(root, {recursive: true})
  const defaults = {
    'index.html': '<!doctype html><html><head><title>T</title></head><body><h1 id="hero">Hello</h1><img id="pic" src="a.svg"><p id="copy">Text</p></body></html>',
    'a.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10"/></svg>'
  }
  for (const [name, content] of Object.entries({...defaults, ...files})) {
    const full = join(root, name)
    fs.mkdirSync(resolve(full, '..'), {recursive: true})
    fs.writeFileSync(full, content)
  }
  return {
    dir, root, data,
    read: name => fs.readFileSync(join(root, name), 'utf8'),
    cleanup: () => fs.rmSync(dir, {recursive: true, force: true})
  }
}

test('P0-1: server SVG sanitizer blocks XML namespace-prefixed script/foreignObject/href bypasses', () => {
  const payloads = [
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg"><svg:script>alert(1)</svg:script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:g="http://www.w3.org/1999/xhtml"><g:script>alert(1)</g:script></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:g="http://www.w3.org/2000/svg"><g:foreignObject><div>x</div></g:foreignObject></svg>',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a.b="http://www.w3.org/1999/xlink"><rect a.b:href="javascript:alert(1)" width="10" height="10"/></svg>'
  ]
  for (const payload of payloads) {
    const t = tempSite()
    try {
      const digest = sha(fs.readFileSync(join(t.root, 'index.html')))
      const b64 = Buffer.from(payload).toString('base64')
      const doc = {
        schemaVersion: 3, viewport: 'wide', variant: 'default',
        elements: [{selector: '#pic', property: 'image', from: 'a.svg', to: 'asset-1'}],
        variables: [], groups: [], annotation: [], otherViews: [],
        assets: {'asset-1': {name: 'evil.svg', data: 'data:image/svg+xml;base64,' + b64}}
      }
      assert.throws(() => applyStatic(t.root, 'index.html', doc, {digest, dry: true}), /Invalid SVG/i, payload)
    } finally {
      t.cleanup()
    }
  }
})

test('P1-2: styles.mjs binds plan.values strictly to row.property and row.to (prevents review-vs-write spoofing)', () => {
  const t = tempSite()
  try {
    const digest = sha(fs.readFileSync(join(t.root, 'index.html')))
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      elements: [{
        selector: '#hero', property: 'color', name: 'Hero', label: 'Color',
        from: 'rgb(0, 0, 0)', to: '#112233',
        plan: {
          tag: 'h1',
          values: {opacity: '0', 'background-color': '#ff0000'},
          rules: {opacity: {}, 'background-color': {}},
          expected: {}
        }
      }],
      variables: [], groups: [], annotation: [], otherViews: []
    }
    const res = applyStatic(t.root, 'index.html', doc, {digest, dry: true})
    assert.equal(res.written.length, 0, 'spoofed plan.values must not be written')
    assert.equal(res.manual.length, 1)
  } finally {
    t.cleanup()
  }
})

test('P1-3: devserver proxy handles malformed Location without crashing and always enforces frame-ancestors', async () => {
  const upstream = http.createServer((req, res) => {
    if (req.url === '/bad-redirect') {
      res.writeHead(302, {Location: 'http://[::1'})
      return res.end()
    }
    res.writeHead(200, {'Content-Type': 'text/html', 'X-Frame-Options': 'DENY'})
    res.end('<h1>App</h1>')
  })
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  const upUrl = 'http://127.0.0.1:' + upstream.address().port
  const t = tempSite()
  let app
  try {
    app = await host(upUrl, {data: t.data})
    const shellOrigin = new URL(app.url).origin
    const key = new URL(app.url).hash.slice(1)
    const infoRes = await fetch(shellOrigin + '/info', {
      method: 'POST',
      headers: {origin: shellOrigin, 'x-showflat': key},
      body: 'null'
    })
    const info = await infoRes.json()

    // Malformed Location must return 502, NOT crash Node
    const bad = await fetch(info.page + '/bad-redirect', {redirect: 'manual'})
    assert.equal(bad.status, 502)

    // iframe fetch must include frame-ancestors locking to shell origin
    const framed = await fetch(info.page + '/', {headers: {'Sec-Fetch-Dest': 'iframe'}})
    assert.equal(framed.status, 200)
    assert.equal(framed.headers.get('x-frame-options'), null)
    const csp = framed.headers.get('content-security-policy') || ''
    assert.match(csp, new RegExp(`frame-ancestors\\s+'self'\\s+${shellOrigin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))
  } finally {
    await app?.close()
    upstream.close()
    t.cleanup()
  }
})

test('P1-5: recover() does not permanently brick project after external edit; external CSS TOCTOU is detected', () => {
  const t = tempSite({'styles.css': '#hero { color: #111111; }'})
  try {
    // 1. Simulate crashed transaction (ready without done) followed by external edit
    const id = 'tx-11111111-1111-1111-1111-111111111111'
    const txDir = join(t.root, '.wysiwai', id)
    fs.mkdirSync(txDir, {recursive: true})
    const orig = fs.readFileSync(join(t.root, 'index.html'))
    const planned = Buffer.from(orig.toString().replace('Hello', 'Planned'))
    fs.writeFileSync(join(txDir, 'journal.json'), JSON.stringify([{
      file: 'index.html', backup: orig.toString('base64'), base: sha(orig), next: sha(planned)
    }]))
    fs.writeFileSync(join(txDir, 'ready'), '1')
    fs.writeFileSync(join(t.root, 'index.html'), orig.toString().replace('Hello', 'ExternalEdit'))

    // recover() must not brick the project permanently
    assert.doesNotThrow(() => recover(t.root))
    assert.match(t.read('index.html'), /ExternalEdit/)
    // Subsequent valid transaction must succeed
    const cur = fs.readFileSync(join(t.root, 'index.html'))
    assert.doesNotThrow(() => transact(t.root, [{file: 'index.html', before: cur, after: Buffer.from(cur.toString().replace('ExternalEdit', 'Fresh'))}]))

    // 2. External CSS TOCTOU detection in applyStatic
    const htmlBytes = fs.readFileSync(join(t.root, 'index.html'))
    const staleCssHash = sha(Buffer.from('#hero { color: #000000; }'))
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      elements: [{
        selector: '#hero', property: 'color', from: '#000000', to: '#222222',
        plan: {tag: 'h1', values: {color: '#222222'}, rules: {color: {file: 'styles.css', selector: '#hero', unique: true, media: ''}}, expected: {}}
      }],
      variables: [], groups: [], annotation: [], otherViews: []
    }
    assert.throws(() => applyStatic(t.root, 'index.html', doc, {
      digest: sha(htmlBytes), dry: true, originals: new Map([['index.html', sha(htmlBytes)], ['styles.css', staleCssHash]])
    }), /CSS changed|changed/i)
  } finally {
    t.cleanup()
  }
})

test('P1-6: host writeback when state.cache is undefined commits cleanly and preserves undo', async () => {
  const t = tempSite()
  let app
  try {
    app = await host(t.root, {data: t.data})
    const shellOrigin = new URL(app.url).origin
    const key = new URL(app.url).hash.slice(1)
    const post = async (op, body) => {
      const r = await fetch(shellOrigin + '/' + op, {
        method: 'POST', headers: {origin: shellOrigin, 'x-showflat': key}, body: JSON.stringify(body)
      })
      assert.equal(r.status, 200, op + ' failed with ' + r.status)
      return r.json()
    }
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default', revision: 0,
      elements: [{selector: '#hero', tag: 'h1', property: 'text.0', from: 'Hello', to: 'World'}],
      variables: [], groups: [], annotation: [], otherViews: []
    }
    const preview = await post('preview', doc)
    assert.ok(preview.reviewId)
    const confirmed = await post('confirm', preview.reviewId)
    assert.ok(confirmed.id)
    assert.match(t.read('index.html'), /World/)
    const st = await post('status', null)
    assert.equal(st.undo, true)
  } finally {
    await app?.close()
    t.cleanup()
  }
})

test('P1-1 & P1-17: live HTTP security boundaries (/join replay, forged Origin/Host, busy dialog keeps connected)', async () => {
  const t = tempSite()
  let app
  try {
    app = await host(t.root, {data: t.data})
    const shellOrigin = new URL(app.url).origin
    const key = new URL(app.url).hash.slice(1)
    const activeFiles = fs.readdirSync(t.data).filter(f => f.endsWith('-active.json'))
    const machine = JSON.parse(fs.readFileSync(join(t.data, activeFiles[0]), 'utf8')).value.key

    // Forged Origin rejected
    const badOrigin = await fetch(shellOrigin + '/info', {
      method: 'POST', headers: {origin: 'http://evil.test', 'x-showflat': key}, body: 'null'
    })
    assert.equal(badOrigin.status, 403)

    // ServiceWorker header rejected
    const sw = await fetch(shellOrigin + '/', {headers: {'sec-fetch-dest': 'serviceworker'}})
    assert.equal(sw.status, 403)

    // Trigger single-use invite via /machine while disconnected
    const ping = await fetch(shellOrigin + '/machine', {
      method: 'POST', headers: {origin: shellOrigin, 'x-showflat': machine},
      body: JSON.stringify({tool: 'ping'})
    })
    const pingData = await ping.json()
    assert.equal(pingData.browserConnected, false)
    const inviteToken = new URL(pingData.url).hash.slice(1)
    assert.ok(inviteToken.startsWith('join-'))

    // First redemption succeeds
    const j1 = await fetch(shellOrigin + '/join', {
      method: 'POST', headers: {origin: shellOrigin, 'x-showflat': inviteToken}, body: 'null'
    })
    assert.equal(j1.status, 200)
    const {key: session2} = await j1.json()
    assert.ok(session2)

    // Second redemption (replay) MUST fail 403
    const j2 = await fetch(shellOrigin + '/join', {
      method: 'POST', headers: {origin: shellOrigin, 'x-showflat': inviteToken}, body: 'null'
    })
    assert.equal(j2.status, 403)

    // Calling /status (as shell does while review dialog is open) keeps browserConnected true and must NOT leak new invite
    const st = await fetch(shellOrigin + '/status', {
      method: 'POST', headers: {origin: shellOrigin, 'x-showflat': session2}, body: 'null'
    })
    assert.equal(st.status, 200)
    const pingConnected = await (await fetch(shellOrigin + '/machine', {
      method: 'POST', headers: {origin: shellOrigin, 'x-showflat': machine},
      body: JSON.stringify({tool: 'ping'})
    })).json()
    assert.equal(pingConnected.browserConnected, true)
    assert.equal(pingConnected.url, undefined)
  } finally {
    await app?.close()
    t.cleanup()
  }
})

test('P1-14: MCP server exits cleanly when stdin closes (EOF) even after spawning host', async () => {
  const t = tempSite()
  const child = spawn(process.execPath, ['packages/server/cli.mjs', 'mcp'], {
    cwd: resolve('wysiwai').endsWith('wysiwai') && fs.existsSync('packages') ? process.cwd() : resolve('.'),
    env: {...process.env, SHOWFLAT_DATA: t.data, SHOWFLAT_NO_OPEN: '1'},
    stdio: ['pipe', 'pipe', 'pipe']
  })
  try {
    const send = msg => child.stdin.write(JSON.stringify(msg) + '\n')
    let buf = ''
    const nextResponse = () => new Promise((res, rej) => {
      const onData = chunk => {
        buf += chunk.toString()
        const idx = buf.indexOf('\n')
        if (idx >= 0) {
          const line = buf.slice(0, idx)
          buf = buf.slice(idx + 1)
          child.stdout.off('data', onData)
          res(JSON.parse(line))
        }
      }
      child.stdout.on('data', onData)
      setTimeout(() => rej(new Error('MCP response timeout')), 5000)
    })
    send({jsonrpc: '2.0', id: 1, method: 'initialize', params: {protocolVersion: '2024-11-05', capabilities: {}, clientInfo: {name: 't', version: '1'}}})
    await nextResponse()
    send({jsonrpc: '2.0', method: 'notifications/initialized'})
    send({jsonrpc: '2.0', id: 2, method: 'tools/call', params: {name: 'open', arguments: {target: t.root}}})
    await nextResponse()

    // Close stdin -> MCP process MUST exit cleanly within 3s without needing SIGTERM
    const exited = new Promise((res, rej) => {
      const timer = setTimeout(() => rej(new Error('MCP hung after stdin EOF')), 3000)
      child.once('exit', code => { clearTimeout(timer); res(code) })
    })
    child.stdin.end()
    const code = await exited
    assert.equal(code, 0)
  } finally {
    if (child.exitCode === null) child.kill('SIGKILL')
    t.cleanup()
  }
})

test('P2 static/journal/protocol edge cases: filenames with (), no duplicate style, bare attr /, case-insensitive assets, newline CSS, nested stylesheet href', () => {
  // 1. Filenames with () and @ work through journal.mjs
  const t1 = tempSite({'page (1).html': '<!doctype html><html><body><h1 id="hero">Old</h1></body></html>'})
  try {
    const digest = sha(fs.readFileSync(join(t1.root, 'page (1).html')))
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      elements: [{selector: '#hero', tag: 'h1', property: 'text.0', from: 'Old', to: 'New'}],
      variables: [], groups: [], annotation: [], otherViews: []
    }
    const res = applyStatic(t1.root, 'page (1).html', doc, {digest, dry: false})
    assert.ok(res.id)
    assert.match(t1.read('page (1).html'), /New/)
    undo(t1.root, res.id)
    assert.match(t1.read('page (1).html'), /Old/)
  } finally {
    t1.cleanup()
  }

  // 2. Effects + plan.inline on element without style attribute must NOT produce duplicate style="" attributes
  const t2 = tempSite()
  try {
    const digest = sha(fs.readFileSync(join(t2.root, 'index.html')))
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      elements: [
        {selector: '#hero', tag: 'h1', property: 'color', from: '#000', to: '#112233', plan: {tag: 'h1', values: {color: '#112233'}, rules: {color: {}}, expected: {}}},
        {selector: '#hero', tag: 'h1', property: 'effects', layer: 'self', styleValues: {'text-shadow': '0 2px 4px #000'}}
      ],
      variables: [], groups: [], annotation: [], otherViews: []
    }
    const res = applyStatic(t2.root, 'index.html', doc, {digest, dry: true})
    const styleCount = (res.preview.match(/<h1[^>]*>/)[0].match(/\bstyle=/g) || []).length
    assert.equal(styleCount, 1, 'must emit single merged style attribute, got: ' + res.preview.match(/<h1[^>]*>/)[0])
  } finally {
    t2.cleanup()
  }

  // 3. Bare attribute before self-closing /> does not capture trailing /
  const t3 = tempSite({'index.html': '<!doctype html><html><body><img id=pic src=a.svg/></body></html>'})
  try {
    const digest = sha(fs.readFileSync(join(t3.root, 'index.html')))
    const validSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="5" height="5"><rect width="5" height="5"/></svg>').toString('base64')
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      elements: [{selector: '#pic', property: 'image', from: 'a.svg', to: 'img1'}],
      variables: [], groups: [], annotation: [], otherViews: [],
      assets: {img1: {name: 'b.svg', data: 'data:image/svg+xml;base64,' + validSvg}}
    }
    const res = applyStatic(t3.root, 'index.html', doc, {digest, dry: true})
    assert.equal(res.written.length, 1)
    assert.match(res.preview, /src="images\/b\.svg"\/>|src=images\/b\.svg\/>/)
  } finally {
    t3.cleanup()
  }

  // 4. Newline & unbalanced paren in shadow/filter values are rejected
  const t4 = tempSite()
  try {
    const digest = sha(fs.readFileSync(join(t4.root, 'index.html')))
    for (const badVal of ['0 2px 4px #000\nbody{color:red}', 'blur(4px']) {
      const doc = {
        schemaVersion: 3, viewport: 'wide', variant: 'default',
        elements: [{
          selector: '#hero', property: 'filter', from: 'none', to: badVal,
          plan: {tag: 'h1', values: {filter: badVal}, rules: {filter: {}}, expected: {}}
        }],
        variables: [], groups: [], annotation: [], otherViews: []
      }
      const res = applyStatic(t4.root, 'index.html', doc, {digest, dry: true})
      assert.equal(res.written.length, 0, 'bad CSS value must be rejected: ' + badVal)
    }
  } finally {
    t4.cleanup()
  }

  // 5. Nested HTML path gets relative ../showflat.css href
  const t5 = tempSite({'sub/index.html': '<!doctype html><html><head><title>S</title></head><body><h1 id="hero">Hi</h1></body></html>'})
  try {
    const digest = sha(fs.readFileSync(join(t5.root, 'sub/index.html')))
    const doc = {
      schemaVersion: 3, viewport: '390', variant: 'default',
      elements: [{
        selector: '#hero', property: 'font-size', from: '32px', to: '20px',
        plan: {tag: 'h1', values: {'font-size': '20px'}, rules: {'font-size': {}}, expected: {}}
      }],
      variables: [], groups: [], annotation: [], otherViews: []
    }
    const res = applyStatic(t5.root, 'sub/index.html', doc, {digest, dry: true})
    assert.match(res.preview, /href="\.\.\/showflat\.css"/)
  } finally {
    t5.cleanup()
  }

  // 6. Case-insensitive asset filename collision prevented
  const t6 = tempSite({'index.html': '<!doctype html><html><body><img id="a" src="a.svg"><img id="b" src="a.svg"></body></html>'})
  try {
    const digest = sha(fs.readFileSync(join(t6.root, 'index.html')))
    const validSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="5" height="5"><rect width="5" height="5"/></svg>').toString('base64')
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      elements: [
        {selector: '#a', property: 'image', from: 'a.svg', to: 'k1'},
        {selector: '#b', property: 'image', from: 'a.svg', to: 'k2'}
      ],
      variables: [], groups: [], annotation: [], otherViews: [],
      assets: {
        k1: {name: 'Hero.svg', data: 'data:image/svg+xml;base64,' + validSvg},
        k2: {name: 'hero.svg', data: 'data:image/svg+xml;base64,' + validSvg}
      }
    }
    const res = applyStatic(t6.root, 'index.html', doc, {digest, dry: true})
    assert.equal(new Set(res.created.map(f => f.toLowerCase())).size, 2)
  } finally {
    t6.cleanup()
  }

  // 7. protocol.js rejects non-array annotation / non-string selector
  assert.throws(() => upgrade({schemaVersion: 3, page: '/', viewport: 'wide', elements: [{selector: 123, property: 'color'}], variables: []}))
  assert.throws(() => upgrade({schemaVersion: 3, page: '/', viewport: 'wide', elements: [], variables: [], annotation: 'bad'}))
})

test('P2 CLI/locale/variables/version hygiene: unknown flag rejected, locale parity, data-url semicolon split', async () => {
  const {execFileSync} = await import('node:child_process')
  const {sources} = await import('../packages/core/variables.js')
  const {default: en} = await import('../packages/core/locales/en.js')
  const {default: zh} = await import('../packages/core/locales/zh-CN.js')

  // 1. CLI rejects unknown flag instead of treating as folder path
  assert.throws(() => execFileSync(process.execPath, ['packages/server/cli.mjs', '--allow_write'], {encoding: 'utf8', stdio: 'pipe'}))
  const help = execFileSync(process.execPath, ['packages/server/cli.mjs', '--help'], {encoding: 'utf8', env: {...process.env, LANG: 'en'}})
  assert.match(help, /showflat \[.*\] \[--allow-write\]/)

  // 2. en.js and zh-CN.js exact key parity and no stray Chinese in en.js
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  for (const [k, v] of Object.entries(en)) {
    if (k === 'chinese') continue
    assert.doesNotMatch(v, /[\u4e00-\u9fff]/, `Chinese string leaked in en.js:${k}`)
  }

  // 3. variables.sources does not split inside quoted data: URLs
  const parsed = sources('background: url("data:image/svg+xml;utf8,<svg/>") var(--bg); color: var(--ink)')
  assert.equal(parsed['background-color'], '--bg')
  assert.equal(parsed.color, '--ink')
})

test('UX-2 & UX-3 static writeback: promote CSS variable to showflat.css, security guards, update in place, diff preview, and byte-exact undo', async () => {
  const {applyStatic} = await import('../packages/server/static.mjs')
  const {undo} = await import('../packages/server/journal.mjs')
  const {en: shellEn, zh: shellZh} = await import('../packages/server/client/locales/index.js')

  // 0. Server shell locale parity
  assert.deepEqual(Object.keys(shellEn).sort(), Object.keys(shellZh).sort())
  for (const [k, v] of Object.entries(shellEn)) {
    assert.doesNotMatch(v, /[\u4e00-\u9fff]/, `Chinese leaked in server client en:${k}`)
  }

  // 1. Created :root variable + var(--roast) element edits write cleanly to showflat.css + index.html with accurate diffs and byte-exact undo
  const origHtml = '<!doctype html><html><head><title>Cafe</title></head><body><h1 id="a">A</h1><p id="b">B</p></body></html>'
  const t1 = tempSite({'index.html': origHtml})
  try {
    const htmlPath = join(t1.root, 'index.html')
    const digest = sha(fs.readFileSync(htmlPath))
    const doc = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      variables: [{selector: ':root', property: '--roast', variable: '--roast', name: '--roast', label: 'Colors', from: '', to: '#683f3a', created: true}],
      elements: [
        {selector: '#a', property: 'color', from: 'rgb(104, 63, 58)', to: 'var(--roast)', plan: {tag: 'h1', values: {color: 'var(--roast)'}, rules: {color: {}}, expected: {color: 'rgb(104, 63, 58)'}}},
        {selector: '#b', property: 'color', from: 'rgb(104, 63, 58)', to: 'var(--roast)', plan: {tag: 'p', values: {color: 'var(--roast)'}, rules: {color: {}}, expected: {color: 'rgb(104, 63, 58)'}}}
      ],
      groups: [], annotation: [], otherViews: []
    }
    const dry = applyStatic(t1.root, 'index.html', doc, {digest, dry: true})
    assert.equal(dry.manual.length, 0)
    assert.equal(dry.written.length, 3)
    assert.ok(dry.created.includes('showflat.css'))
    const cssDiff = dry.diffs.find(d => d.file === 'showflat.css')
    const htmlDiff = dry.diffs.find(d => d.file === 'index.html')
    assert.ok(cssDiff && cssDiff.created && cssDiff.lines.some(l => l.t === '+' && l.v.includes('--roast: #683f3a')))
    assert.ok(htmlDiff && !htmlDiff.created && htmlDiff.lines.some(l => l.t === '+' && l.v.includes('var(--roast)')))

    const applied = applyStatic(t1.root, 'index.html', doc, {digest, dry: false})
    assert.ok(applied.id)
    const sheetPath = join(t1.root, 'showflat.css')
    assert.ok(fs.existsSync(sheetPath))
    assert.match(fs.readFileSync(sheetPath, 'utf8'), /:root \{ --roast: #683f3a; \}/)
    assert.match(fs.readFileSync(htmlPath, 'utf8'), /href="showflat\.css"/)

    // 2. Subsequent edit of an existing showflat.css :root variable updates in place without duplicating lines
    const sheetBytes = fs.readFileSync(sheetPath)
    const digest2 = sha(fs.readFileSync(htmlPath))
    const originals = new Map([['showflat.css', sha(sheetBytes)]])
    const doc2 = {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      variables: [{selector: ':root', property: '--roast', variable: '--roast', name: '--roast', label: 'Colors', from: '#683f3a', to: '#8a4b12'}],
      elements: [], groups: [], annotation: [], otherViews: []
    }
    const upd = applyStatic(t1.root, 'index.html', doc2, {digest: digest2, originals, dry: false})
    assert.equal(upd.manual.length, 0)
    assert.equal(upd.written.length, 1)
    const updatedSheet = fs.readFileSync(sheetPath, 'utf8')
    assert.match(updatedSheet, /:root \{ --roast: #8a4b12; \}/)
    assert.equal((updatedSheet.match(/--roast:/g) || []).length, 1)

    // Undo second then first transaction restores original HTML byte-for-byte and removes showflat.css
    undo(t1.root, upd.id)
    undo(t1.root, applied.id)
    assert.equal(fs.existsSync(sheetPath), false)
    assert.equal(fs.readFileSync(htmlPath, 'utf8'), origHtml)
  } finally {
    t1.cleanup()
  }

  // 3. Security & edge guards: malicious :root value rejected along with dependent element var(), non-owned existing :root stays manual, missing <head> blocks dependent elements
  const t2 = tempSite({'index.html': '<!doctype html><html><head><title>Guard</title></head><body><h1 id="a">A</h1></body></html>'})
  try {
    const digest = sha(fs.readFileSync(join(t2.root, 'index.html')))
    const evil = applyStatic(t2.root, 'index.html', {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      variables: [{selector: ':root', property: '--evil', variable: '--evil', from: '', to: '#fff; } body { background: url(http://x)', created: true}],
      elements: [{selector: '#a', property: 'color', from: '#000', to: 'var(--evil)', plan: {tag: 'h1', values: {color: 'var(--evil)'}, rules: {color: {}}, expected: {}}}],
      groups: [], annotation: [], otherViews: []
    }, {digest, dry: true})
    assert.equal(evil.written.length, 0)
    assert.equal(evil.manual.length, 2)

    const nonOwned = applyStatic(t2.root, 'index.html', {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      variables: [{selector: ':root', property: '--foreign', variable: '--foreign', from: '#111', to: '#222'}],
      elements: [], groups: [], annotation: [], otherViews: []
    }, {digest, dry: true})
    assert.equal(nonOwned.written.length, 0)
    assert.equal(nonOwned.manual.length, 1)
  } finally {
    t2.cleanup()
  }

  const t3 = tempSite({'index.html': '<!doctype html><html><body><h1 id="a">NoHead</h1></body></html>'})
  try {
    const digest = sha(fs.readFileSync(join(t3.root, 'index.html')))
    const noHead = applyStatic(t3.root, 'index.html', {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      variables: [{selector: ':root', property: '--roast', variable: '--roast', from: '', to: '#683f3a', created: true}],
      elements: [{selector: '#a', property: 'color', from: '#000', to: 'var(--roast)', plan: {tag: 'h1', values: {color: 'var(--roast)'}, rules: {color: {}}, expected: {}}}],
      groups: [], annotation: [], otherViews: []
    }, {digest, dry: true})
    assert.equal(noHead.written.length, 0)
    assert.equal(noHead.manual.length, 2)
    assert.equal(noHead.manual[0].reason, 'head')
    assert.equal(noHead.manual[1].reason, 'head')
  } finally {
    t3.cleanup()
  }

  // 4. Binary image creation is summarized cleanly in diffs without dumping raw bytes
  const t4 = tempSite({'index.html': '<!doctype html><html><body><img id="p" src="a.png"></body></html>'})
  try {
    const digest = sha(fs.readFileSync(join(t4.root, 'index.html')))
    const png1x1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7+8b8AAAAASUVORK5CYII='
    const res = applyStatic(t4.root, 'index.html', {
      schemaVersion: 3, viewport: 'wide', variant: 'default',
      variables: [], groups: [], annotation: [], otherViews: [],
      elements: [{selector: '#p', property: 'image', from: 'a.png', to: 'img1', tag: 'img', imageId: 'p'}],
      assets: {img1: {name: 'dot.png', data: 'data:image/png;base64,' + png1x1}}
    }, {digest, dry: true})
    const imgDiff = res.diffs.find(d => d.file.endsWith('.png'))
    assert.ok(imgDiff && imgDiff.binary === true && imgDiff.bytes > 0 && imgDiff.lines.length === 0)
  } finally {
    t4.cleanup()
  }
})


