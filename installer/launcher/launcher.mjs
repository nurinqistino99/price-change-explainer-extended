// Novaria Insight launcher for the installed system (SUBMISSION.md section 3).
//
// Started by the Start menu / desktop shortcut with the bundled node.exe. It:
//  1. reads the settings from %APPDATA%\NovariaInsight\settings.json (never from the install folder);
//  2. the first time (or with --settings) opens the first-run pop-up on 127.0.0.1: AI key with Test key,
//     model, the two data folders or "Use sample data";
//  3. starts the production server (app\server\index.mjs) on 127.0.0.1 and a free port, and opens the browser;
//  4. stops the server when this window is closed.
// The browser never receives the key back: the pop-up only shows its last four characters.
import { spawn, execFile } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '..') // the install folder
const APP_ENTRY = process.env.PCX_APP_ENTRY || path.join(ROOT, 'app', 'server', 'index.mjs')
const SAMPLE_EXPORTS = path.join(ROOT, 'sample_data', 'exports')
const SAMPLE_COMPANY = path.join(ROOT, 'sample_data', 'company_files')
const DATA_DIR = process.env.PCX_DATA_DIR
  || path.join(process.env.APPDATA || path.join(process.env.HOME || ROOT, '.config'), 'NovariaInsight')
const SETTINGS = path.join(DATA_DIR, 'settings.json')
const DEMO_PASSWORD = 'Demo-Password-2026' // sample mode only, stated in the README
const DEFAULTS = { model: 'gpt-6-luna', baseUrl: 'https://api.openai.com/v1' }
const REQUIRED_EXPORTS = ['SAP_EXPORT_COSTED_BOM.csv', 'SAP_EXPORT_PRICE_CONDITIONS.csv', 'SE16_LFA1.txt', 'SE16_TCURR.txt']

process.title = 'Novaria Insight - close this window to stop the system'
fs.mkdirSync(path.join(DATA_DIR, 'logs'), { recursive: true })
const logFile = fs.createWriteStream(path.join(DATA_DIR, 'logs', 'launcher.log'), { flags: 'a' })
function say(msg) {
  const line = `${new Date().toISOString()} ${msg}`
  console.log(msg)
  logFile.write(line + '\n')
}

// ---------- settings ----------
function readSettings() {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS, 'utf8'))
  }
  catch {
    return {}
  }
}
function writeSettings(s) {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  fs.writeFileSync(SETTINGS, JSON.stringify(s, null, 2), { encoding: 'utf8', mode: 0o600 })
}
const masked = k => (k && k.length >= 4 ? '********' + k.slice(-4) : '')
const complete = s => Boolean(s.key && (s.useSample || (s.exports && s.company)))

// ---------- folder checks (read only) ----------
function checkExports(dir) {
  if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return { ok: false, msg: 'Folder not found.' }
  const files = fs.readdirSync(dir)
  if (!files.length) return { ok: false, msg: 'The folder is empty.' }
  const missing = REQUIRED_EXPORTS.filter(f => !files.includes(f))
  if (missing.length) return { ok: false, msg: `Missing: ${missing.join(', ')}.` }
  const extra = ['SAP_EXPORT_BOM.csv', 'SE16_MARA.txt'].filter(f => files.includes(f)).length
  return { ok: true, msg: `Found all ${REQUIRED_EXPORTS.length + extra} SAP export files.` }
}
function checkCompany(dir) {
  if (!dir || !fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return { ok: false, msg: 'Folder not found.' }
  const count = (sub) => {
    const d = path.join(dir, sub)
    return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.toLowerCase().endsWith('.xlsx')).length : 0
  }
  const lists = count('price_lists')
  const boms = count('Old Product Bom')
  if (!boms) return { ok: false, msg: 'No "Old Product Bom" folder with Excel sheets found.' }
  return { ok: true, msg: `Found ${lists} item price lists and ${boms} old product BOM sheets.` }
}

// ---------- helpers ----------
function freePort(start) {
  return new Promise((resolve) => {
    const s = net.createServer()
    s.once('error', () => resolve(freePort(start + 1)))
    s.listen(start, '127.0.0.1', () => s.close(() => resolve(start)))
  })
}
function openBrowser(url) {
  if (process.platform === 'win32') spawn('rundll32', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore' }).unref()
  else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [url], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref()
}
function pickFolder() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve('')
    const ps = 'Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; '
      + '$d.ShowNewFolderButton = $false; if ($d.ShowDialog() -eq "OK") { [Console]::Out.Write($d.SelectedPath) }'
    execFile('powershell.exe', ['-NoProfile', '-STA', '-Command', ps], { windowsHide: true }, (err, out) => resolve(err ? '' : String(out).trim()))
  })
}
async function testKey(key, baseUrl) {
  try {
    const r = await fetch(baseUrl.replace(/\/+$/, '') + '/models', {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(15000),
    })
    if (r.ok) return { ok: true, msg: 'Key accepted.' }
    if (r.status === 401 || r.status === 403) return { ok: false, msg: 'Key rejected by the AI service.' }
    return { ok: false, msg: `The AI service answered ${r.status}. Check the service address under Advanced.` }
  }
  catch {
    return { ok: false, msg: 'Could not reach the AI service. Check the internet connection and the service address.' }
  }
}

// ---------- the app server ----------
let child = null
function appEnv(s, port) {
  const sample = Boolean(s.useSample)
  return {
    ...process.env,
    NODE_ENV: 'production',
    NITRO_HOST: '127.0.0.1',
    HOST: '127.0.0.1',
    NITRO_PORT: String(port),
    PORT: String(port),
    // the sample has its own database, so its demonstration accounts never mix with real data
    DB_PATH: path.join(DATA_DIR, sample ? 'pcx-sample.sqlite' : 'pcx.sqlite'),
    LEGACY_EXPORTS: sample ? SAMPLE_EXPORTS : s.exports,
    LEGACY_COMPANY: sample ? SAMPLE_COMPANY : s.company,
    AI_API_KEY: s.key,
    AI_MODEL: s.model || DEFAULTS.model,
    AI_BASE_URL: s.baseUrl || DEFAULTS.baseUrl,
    DEMO_SEED: sample ? 'true' : 'false',
    DEMO_PASSWORD: sample ? DEMO_PASSWORD : '',
    COOKIE_SECURE: 'false',
    TRUST_PROXY: 'false',
  }
}
async function startApp(s) {
  const port = await freePort(3000)
  const url = `http://127.0.0.1:${port}/`
  say(`Starting Novaria Insight on ${url} (${s.useSample ? 'sample data' : 'your data folders'}) ...`)
  const serverLog = fs.createWriteStream(path.join(DATA_DIR, 'logs', 'server.log'), { flags: 'a' })
  child = spawn(process.execPath, [APP_ENTRY], { env: appEnv(s, port), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  child.stdout.pipe(serverLog)
  child.stderr.pipe(serverLog)
  child.on('exit', (code) => {
    say(`The system stopped (code ${code}). See ${path.join(DATA_DIR, 'logs', 'server.log')}.`)
    process.exit(code ?? 0)
  })
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(url + 'api/health', { signal: AbortSignal.timeout(2000) })
      if (r.ok) {
        say(`Ready: ${url}`)
        say('Keep this window open while you use the system. Close it to stop the system.')
        return url
      }
    }
    catch { /* not ready yet */ }
    await new Promise(r => setTimeout(r, 500))
  }
  throw new Error('The system did not start within 60 seconds.')
}
function stop() {
  if (child && !child.killed) child.kill()
}
process.on('SIGINT', () => {
  stop()
  process.exit(0)
})
process.on('SIGTERM', () => {
  stop()
  process.exit(0)
})
process.on('exit', stop)

// ---------- the first-run pop-up (local only, until saved) ----------
async function setupPopup(current) {
  const port = await freePort(8770)
  const token = crypto.randomBytes(24).toString('hex')
  const tested = new Set() // fingerprints of (key, base URL) whose test passed in this session
  const fp = (k, b) => crypto.createHash('sha256').update(k + '\n' + b).digest('hex')
  const page = name => fs.readFileSync(path.join(HERE, name), 'utf8')
  let done
  const finished = new Promise(r => (done = r))

  const send = (res, status, type, body) => {
    res.writeHead(status, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    })
    res.end(body)
  }
  const json = (res, status, obj) => send(res, status, 'application/json', JSON.stringify(obj))
  const body = req => new Promise((resolve) => {
    let b = ''
    req.on('data', (c) => {
      b += c
      if (b.length > 16384) req.destroy()
    })
    req.on('end', () => {
      try {
        resolve(JSON.parse(b || '{}'))
      }
      catch {
        resolve({})
      }
    })
  })

  const server = http.createServer(async (req, res) => {
    const host = (req.headers.host || '').replace(/:\d+$/, '')
    if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) || !['127.0.0.1', 'localhost'].includes(host)) {
      return json(res, 403, { error: 'local only' })
    }
    const u = new URL(req.url, 'http://x')
    if (req.method === 'GET') {
      if (u.pathname === '/') return send(res, 200, 'text/html; charset=utf-8', page('setup.html').replace('{{TOKEN}}', token))
      if (u.pathname === '/setup.js') return send(res, 200, 'text/javascript; charset=utf-8', page('setup.js'))
      if (u.pathname === '/setup.css') return send(res, 200, 'text/css; charset=utf-8', page('setup.css'))
      if (u.pathname === '/api/state') {
        const s = readSettings()
        return json(res, 200, {
          settingsPath: SETTINGS,
          maskedKey: masked(s.key),
          model: s.model || DEFAULTS.model,
          baseUrl: s.baseUrl || DEFAULTS.baseUrl,
          exports: s.exports || '',
          company: s.company || '',
          useSample: Boolean(s.useSample),
          firstRun: !complete(s),
        })
      }
      return json(res, 404, { error: 'not found' })
    }
    if (req.method !== 'POST' || req.headers['x-setup-token'] !== token) return json(res, 403, { error: 'forbidden' })
    const b = await body(req)
    const saved = readSettings()
    const key = typeof b.key === 'string' && b.key.trim() ? b.key.trim() : saved.key || ''
    const baseUrl = String(b.baseUrl || DEFAULTS.baseUrl).trim()
    if (u.pathname === '/api/browse') return json(res, 200, { path: await pickFolder() })
    if (u.pathname === '/api/check') {
      const r = b.kind === 'exports' ? checkExports(String(b.path || '')) : checkCompany(String(b.path || ''))
      return json(res, 200, r)
    }
    if (u.pathname === '/api/test-key') {
      if (!key) return json(res, 200, { ok: false, msg: 'Paste your key first.' })
      if (!/^https:\/\//.test(baseUrl)) return json(res, 200, { ok: false, msg: 'The service address must start with https://' })
      const r = await testKey(key, baseUrl)
      if (r.ok) tested.add(fp(key, baseUrl))
      return json(res, 200, r)
    }
    if (u.pathname === '/api/save') {
      if (!key || !tested.has(fp(key, baseUrl))) return json(res, 400, { ok: false, msg: 'Press Test key first; it must pass.' })
      const useSample = Boolean(b.useSample)
      const s = { key, model: String(b.model || DEFAULTS.model).trim(), baseUrl, useSample, exports: '', company: '' }
      if (!useSample) {
        s.exports = String(b.exports || '').trim()
        s.company = String(b.company || '').trim()
        const e = checkExports(s.exports)
        const c = checkCompany(s.company)
        if (!e.ok || !c.ok) return json(res, 400, { ok: false, msg: `Export folder: ${e.msg} Company folder: ${c.msg}` })
      }
      writeSettings(s)
      say(`Settings saved in ${SETTINGS}`)
      try {
        const url = await startApp(s)
        json(res, 200, { ok: true, url })
        setTimeout(() => server.close(), 1000)
        done()
      }
      catch (e) {
        json(res, 500, { ok: false, msg: e.message })
      }
      return
    }
    return json(res, 404, { error: 'not found' })
  })
  await new Promise(r => server.listen(port, '127.0.0.1', r))
  const url = `http://127.0.0.1:${port}/`
  say(`${current ? 'Settings' : 'First start'}: opening ${url}`)
  openBrowser(url)
  await finished
}

// ---------- main ----------
const s = readSettings()
if (!fs.existsSync(APP_ENTRY)) {
  say(`Program files missing: ${APP_ENTRY}. Reinstall Novaria Insight.`)
  process.exit(1)
}
if (process.argv.includes('--settings') || !complete(s)) {
  await setupPopup(complete(s))
}
else {
  try {
    const url = await startApp(s)
    openBrowser(url)
  }
  catch (e) {
    say(e.message)
    stop()
    process.exit(1)
  }
}
