// Capacity check (PR-15): 20 users at once, each loading pages and data, for 30 seconds.
// Usage: start the production server, then: BASE_URL=http://localhost:3000 USERNAME=buyer PASSWORD=... npm run loadtest
const base = process.env.BASE_URL || 'http://localhost:3000'
const users = Number(process.env.USERS || 20)
const seconds = Number(process.env.SECONDS || 30)
const H = { 'X-Requested-With': 'pcx', 'Content-Type': 'application/json' }

async function login() {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: H, body: JSON.stringify({ username: process.env.USERNAME, password: process.env.PASSWORD }) })
  if (!r.ok) throw new Error('login failed: ' + r.status)
  return r.headers.get('set-cookie').split(';')[0]
}

const times = []
let errors = 0
async function user(cookie) {
  const end = Date.now() + seconds * 1000
  const paths = ['/', '/procurement', '/api/auth/me', '/api/procurement/products', '/api/health']
  while (Date.now() < end) {
    for (const p of paths) {
      const t = performance.now()
      const r = await fetch(base + p, { headers: { ...H, cookie } }).catch(() => null)
      times.push(performance.now() - t)
      if (!r || !r.ok) errors++
      await r?.arrayBuffer()
    }
  }
}
// Sign-in is rate limited per address, so the 20 simulated users share one session.
const cookie = await login()
await Promise.all(Array.from({ length: users }, () => user(cookie)))
times.sort((a, b) => a - b)
const p = q => times[Math.min(times.length - 1, Math.floor(q * times.length))].toFixed(0)
console.log(JSON.stringify({ users, seconds, requests: times.length, errors, p50_ms: p(0.5), p95_ms: p(0.95), max_ms: p(1) }))
