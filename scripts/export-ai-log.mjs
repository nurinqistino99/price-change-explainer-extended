// Export the run log of AI calls (table ai_calls) to logs/ai_calls.csv for submission/cost_estimate.md.
// No key, no user name and no supplier text is written: only time, product, model, prompt version,
// status, tokens, cost and seconds.
//
// Usage (from the repository root, with the server stopped or running):
//   node --env-file-if-exists=.env scripts/export-ai-log.mjs
//   npm run ailog
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const dbPath = path.resolve(process.env.DB_PATH || './.data/pcx.sqlite')
if (!fs.existsSync(dbPath)) {
  console.error(`Database not found: ${dbPath}`)
  process.exit(1)
}
const db = new DatabaseSync(dbPath, { readOnly: true })
const rows = db.prepare(`SELECT at, product, model, prompt_version, status, tokens_in, tokens_out, cost_usd, seconds
  FROM ai_calls ORDER BY id`).all()
db.close()

const cols = ['at', 'product', 'model', 'prompt_version', 'status', 'tokens_in', 'tokens_out', 'cost_usd', 'seconds']
const cell = (v) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const lines = [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))]
fs.mkdirSync('logs', { recursive: true })
fs.writeFileSync(path.join('logs', 'ai_calls.csv'), lines.join('\n') + '\n', 'utf8')

const ok = rows.filter(r => r.status === 'ok')
const tin = ok.reduce((a, r) => a + Number(r.tokens_in || 0), 0)
const tout = ok.reduce((a, r) => a + Number(r.tokens_out || 0), 0)
const cost = rows.reduce((a, r) => a + Number(r.cost_usd || 0), 0)
console.log(`logs/ai_calls.csv: ${rows.length} calls (${ok.length} answered by the AI), `
  + `${tin} tokens in, ${tout} tokens out, USD ${cost.toFixed(6)} in total`)
if (ok.length) {
  console.log(`per answered call: ${Math.round(tin / ok.length)} tokens in, ${Math.round(tout / ok.length)} tokens out, `
    + `USD ${(cost / ok.length).toFixed(6)}`)
}
