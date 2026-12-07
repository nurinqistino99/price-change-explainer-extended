// End-to-end test of the main journey on the PRODUCTION build (run `npm run build` first; CI does):
// first administrator -> supplier submits -> item manager approves -> procurement sees the new cost.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { nextYear, SAMPLE } from './helpers'

const built = existsSync('.output/server/index.mjs')
const PORT = 3900 + Math.floor(Math.random() * 90)
const BASE = `http://127.0.0.1:${PORT}`
const PW = 'Demo-Password-2026'
let server: ChildProcess

async function call(path: string, opts: { method?: string, body?: unknown, cookie?: string } = {}) {
  const r = await fetch(BASE + path, {
    method: opts.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'pcx', ...(opts.cookie ? { cookie: opts.cookie } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const text = await r.text()
  let json: any = null
  try { json = JSON.parse(text) } catch { /* not JSON */ }
  return { status: r.status, json, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '' }
}
const signIn = async (username: string, password = PW) => (await call('/api/auth/login', { method: 'POST', body: { username, password } })).cookie

describe.skipIf(!built)('main journey (production build)', () => {
  beforeAll(async () => {
    server = spawn(process.execPath, ['.output/server/index.mjs'], {
      env: { ...process.env, PORT: String(PORT), NITRO_HOST: '127.0.0.1', DB_PATH: join(mkdtempSync(join(tmpdir(), 'pcx-e2e-')), 'pcx.sqlite'),
        LEGACY_EXPORTS: SAMPLE.exports, LEGACY_COMPANY: SAMPLE.company, DEMO_SEED: 'true', DEMO_PASSWORD: PW, AI_API_KEY: '' },
      stdio: 'ignore',
    })
    for (let i = 0; i < 60; i++) {
      try { if ((await fetch(BASE + '/api/health')).ok) return } catch { /* starting */ }
      await new Promise(r => setTimeout(r, 500))
    }
    throw new Error('server did not start')
  })
  afterAll(() => { server?.kill() })

  it('health reports the app and database', async () => {
    expect((await call('/api/health')).json).toMatchObject({ status: 'ok', db: 'ok' })
  })

  it('creates the first administrator only once', async () => {
    expect((await call('/api/setup')).json.needs_setup).toBe(true) // demo accounts exist, no administrator yet
    const body = { username: 'admin', display_name: 'Admin', password: 'Strong-Password-2026' }
    expect((await call('/api/setup', { method: 'POST', body })).status).toBe(200)
    expect((await call('/api/setup')).json.needs_setup).toBe(false)
    expect((await call('/api/setup', { method: 'POST', body: { ...body, username: 'admin2' } })).status).toBe(403)
  })

  it('supplier submits, item manager approves, procurement sees the new cost with the reason', async () => {
    const sup = await signIn('sinar')
    expect(sup).toMatch(/pcx_session=/)
    const sub = await call('/api/supplier/submissions', { method: 'POST', cookie: sup, body: { item_code: '100018', price: '13.00', currency: 'MYR', per: 1, effective_date: nextYear, reason: 'Aluminium ingot up 8%' } })
    expect(sub.status).toBe(200)

    // the supplier cannot use other roles' routes, even by calling the API directly
    expect((await call('/api/manager/submissions', { cookie: sup })).status).toBe(403)
    expect((await call(`/api/manager/submissions/${sub.json.id}`, { method: 'POST', cookie: sup, body: { decision: 'approve' } })).status).toBe(403)
    // another supplier never sees it
    const other = await signIn('dongguan')
    expect((await call('/api/supplier/submissions', { cookie: other })).json).toEqual([])

    const mgr = await signIn('manager')
    const queue = await call('/api/manager/submissions', { cookie: mgr })
    expect(queue.json.map((s: { id: number }) => s.id)).toContain(sub.json.id)
    expect((await call(`/api/manager/submissions/${sub.json.id}`, { method: 'POST', cookie: mgr, body: { decision: 'approve' } })).status).toBe(200)

    const buyer = await signIn('buyer')
    const r = await call('/api/procurement/explain', { method: 'POST', cookie: buyer, body: { product: '200001', as_of: nextYear, use_ai: true } })
    expect(r.status).toBe(200)
    expect(r.json.sap_total).toBe('61.6005')
    expect(r.json.recost_total).toBe('61.8055')
    expect(r.json.ai.status).toBe('fallback') // no AI key in this test: raw reasons
    expect(r.json.ai.text).toContain('Aluminium ingot up 8%')
  })

  it('refuses requests without sign-in or from another web site', async () => {
    expect((await call('/api/procurement/products')).status).toBe(401)
    const r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    expect(r.status).toBe(403) // no X-Requested-With header
  })
})
