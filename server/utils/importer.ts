// Legacy link (PR-9): copy items, suppliers, prices, exchange rates, the costed BOM and last
// year's BOM sheets from the exported files into our own database. Read only: the legacy files
// are never changed and the legacy database is never touched. Safe to run again at any time.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import { dec, fmt, mul, div } from './decimal'
import { readXlsx } from './xlsx'
import { nowIso, tx } from './db'

const MAX_BYTES = 20 * 1024 * 1024

const clean = (s: string | undefined) => (s ?? '').trim()
const stripZeros = (s: string | undefined) => clean(s).replace(/^0+(?=\d)/, '')
const sapDate = (s: string) => { const [d, m, y] = clean(s).split('.'); return `${y}-${m}-${d}` }
const decText = (s: string | number | null | undefined, places = 8) => { const v = dec(s as string); return v === null ? null : fmt(v, places) }

function readText(path: string): string {
  if (!existsSync(path)) throw new Error(`${basename(path)} is missing from the export folder`)
  const size = statSync(path).size
  if (size === 0 || size > MAX_BYTES) throw new Error(`${basename(path)} is empty or larger than 20 MB`)
  return readFileSync(path, 'utf8').replace(/^\uFEFF/, '') // drop the byte-order mark
}

function dataLines(text: string, sep: string): string[][] {
  return text.split(/\r?\n/).map(l => l.split(sep)).filter(f => /^\d+$/.test(clean(f[0])))
}

export interface ImportResult { summary: Record<string, number | string>, flags: string[] }

export function runImport(db: DatabaseSync, exportsDir: string, companyDir: string, byUser = 'system'): ImportResult {
  const flags: string[] = []

  // --- SAP downloads ---
  const costedText = readText(join(exportsDir, 'SAP_EXPORT_COSTED_BOM.csv'))
  const costingDate = /Costing date:\s*(\d{2}\.\d{2}\.\d{4})/.exec(costedText)?.[1]
  if (!costingDate) throw new Error('No costing date in the header of SAP_EXPORT_COSTED_BOM.csv')
  const bom = dataLines(costedText, ';').map(f => ({
    product: stripZeros(f[0]), product_desc: clean(f[1]), item_no: clean(f[2]), item_code: stripZeros(f[3]),
    item_desc: clean(f[4]), qty: decText(f[5])!, uom: clean(f[6]), unit_cost: decText(f[7])!, value: decText(f[8])!,
  }))

  const prices = dataLines(readText(join(exportsDir, 'SAP_EXPORT_PRICE_CONDITIONS.csv')), ';').map(f => ({
    supplier_code: stripZeros(f[0]), supplier_name: clean(f[1]), item_code: stripZeros(f[2]),
    item_desc: clean(f[3]), net_price: decText(f[4])!, currency: clean(f[5]), per: clean(f[6]).replace(/\./g, ''), // '1.000' = 1000 units
    valid_from: sapDate(f[8]), valid_to: sapDate(f[9]),
  }))

  const lfa1 = readText(join(exportsDir, 'SE16_LFA1.txt')).split(/\r?\n/).map(l => l.split('\t'))
    .filter(f => /^\d+$/.test(clean(f[0])))
  // Data minimisation (PR-17): only code, name, country and currency are kept; no address or contact.
  const suppliers = lfa1.map(f => ({ code: stripZeros(f[0]), name: clean(f[1]), country: clean(f[2]), currency: clean(f[4]) }))

  const maraPath = join(exportsDir, 'SE16_MARA.txt')
  const mara = existsSync(maraPath)
    ? readText(maraPath).split(/\r?\n/).map(l => l.split('\t')).filter(f => /^\d+$/.test(clean(f[0])))
      .map(f => ({ code: stripZeros(f[0]), description: clean(f[3]), uom: clean(f[4]) }))
    : []

  const fx = readText(join(exportsDir, 'SE16_TCURR.txt')).split(/\r?\n/).map(l => l.split('\t'))
    .filter(f => /^\d{8}$/.test(clean(f[3])))
    .map((f) => {
      const ymd = String(99999999 - Number(clean(f[3]))) // SAP stores 99999999 - yyyymmdd
      const rate = div(mul(dec(f[4])!, dec(f[6])!), dec(f[5])!) // UKURS x TFACT / FFACT
      return { currency: clean(f[1]), valid_from: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`, rate: fmt(rate, 8) }
    })

  // --- last year's BOM sheets (company Excel files) ---
  const oldDir = join(companyDir, 'Old Product Bom')
  const oldRows: { product: string, item_code: string, description: string, qty: string | null, unit_cost: string | null, ext_cost: string | null, source_file: string, source_row: number }[] = []
  if (!existsSync(oldDir)) flags.push('Folder "Old Product Bom" not found: no comparison with last year')
  else {
    for (const file of readdirSync(oldDir).filter(f => f.toLowerCase().endsWith('.xlsx')).sort()) {
      const product = file.split('_')[2]
      const path = join(oldDir, file)
      if (!/^\d+$/.test(product ?? '')) { flags.push(`${file}: name does not follow OldBOM_<year>_<product>_..., skipped`); continue }
      if (statSync(path).size > MAX_BYTES) { flags.push(`${file}: larger than 20 MB, skipped`); continue }
      let sheets
      try { sheets = readXlsx(path) }
      catch { flags.push(`${file}: not a readable .xlsx file, skipped`); continue }
      let found = false
      for (const sh of sheets) {
        const h = sh.rows.findIndex(r => r && r.some(c => String(c ?? '').trim().toLowerCase() === 'part no'))
        if (h < 0) continue
        const head = sh.rows[h].map(c => String(c ?? '').trim().toLowerCase())
        const col = (name: string) => head.indexOf(name)
        const cPart = col('part no'), cDesc = col('part description'), cQty = col('qty')
        const cUnit = col('unit cost (avg)'), cExt = col('ext. cost')
        for (let i = h + 1; i < sh.rows.length; i++) {
          const r = sh.rows[i]
          const part = r?.[cPart]
          if (part === null || part === undefined || String(part).trim() === '') continue
          const v = (c: number) => (c >= 0 && r[c] !== null && r[c] !== undefined && String(r[c]).trim() !== '' && !String(r[c]).startsWith('=')) ? decText(r[c] as number) : null
          oldRows.push({ product, item_code: stripZeros(String(part)), description: String(r[cDesc] ?? ''), qty: v(cQty), unit_cost: v(cUnit), ext_cost: v(cExt), source_file: file, source_row: i + 1 })
        }
        found = true
        break
      }
      if (!found) flags.push(`${file}: no costing sheet with a "Part No" column, skipped`)
    }
  }

  // --- flags: unknown to SAP is flagged, never dropped ---
  const supplierCodes = new Set(suppliers.map(s => s.code))
  const itemCodes = new Set([...mara.map(m => m.code), ...prices.map(p => p.item_code), ...bom.map(b => b.item_code)])
  for (const p of prices) if (!supplierCodes.has(p.supplier_code)) flags.push(`Price condition of supplier ${p.supplier_code} (${p.supplier_name}) not in SE16_LFA1`)
  for (const b of bom) if (!prices.some(p => p.item_code === b.item_code)) flags.push(`BOM item ${b.item_code} of product ${b.product} has no supplier price`)
  for (const o of oldRows) if (!itemCodes.has(o.item_code)) flags.push(`Old BOM item ${o.item_code} (${o.source_file} row ${o.source_row}) is not known to SAP`)
  const products = [...new Set(bom.map(b => b.product))]
  for (const p of products) if (!oldRows.some(o => o.product === p)) flags.push(`Product ${p} has no old product BOM sheet`)

  // --- replace the copies in one transaction ---
  tx(db, () => {
    for (const t of ['suppliers', 'items', 'sap_prices', 'fx_rates', 'bom', 'old_bom']) db.exec(`DELETE FROM ${t}`)
    const insS = db.prepare('INSERT OR REPLACE INTO suppliers VALUES (?, ?, ?, ?)')
    for (const s of suppliers) insS.run(s.code, s.name, s.country, s.currency)
    for (const p of prices) if (!supplierCodes.has(p.supplier_code)) insS.run(p.supplier_code, p.supplier_name, null, p.currency)
    const insI = db.prepare('INSERT OR REPLACE INTO items VALUES (?, ?, ?)')
    for (const m of mara) insI.run(m.code, m.description, m.uom)
    for (const p of prices) if (!mara.some(m => m.code === p.item_code)) insI.run(p.item_code, p.item_desc, 'EA')
    for (const b of bom) if (!mara.some(m => m.code === b.item_code)) insI.run(b.item_code, b.item_desc, b.uom)
    const insP = db.prepare('INSERT INTO sap_prices VALUES (?, ?, ?, ?, ?, ?, ?)')
    for (const p of prices) insP.run(p.supplier_code, p.item_code, p.net_price, p.currency, p.per, p.valid_from, p.valid_to)
    const insF = db.prepare('INSERT INTO fx_rates VALUES (?, ?, ?)')
    for (const f of fx) insF.run(f.currency, f.valid_from, f.rate)
    const insB = db.prepare('INSERT INTO bom VALUES (?, ?, ?, ?, ?, ?, ?)')
    for (const b of bom) insB.run(b.product, b.product_desc, b.item_no, b.item_code, b.qty, b.unit_cost, b.value)
    const insO = db.prepare('INSERT INTO old_bom VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    for (const o of oldRows) insO.run(o.product, o.item_code, o.description, o.qty, o.unit_cost, o.ext_cost, o.source_file, o.source_row)
    db.prepare('INSERT OR REPLACE INTO meta VALUES (?, ?)').run('costing_date', sapDate(costingDate))
    db.prepare('INSERT OR REPLACE INTO meta VALUES (?, ?)').run('last_import', nowIso())
  })

  const summary = {
    costing_date: sapDate(costingDate), products: products.length, bom_lines: bom.length,
    suppliers: suppliers.length, price_conditions: prices.length, fx_rates: fx.length,
    old_bom_lines: oldRows.length, flags: flags.length,
  }
  db.prepare('INSERT INTO import_runs (at, by_user, summary, flags) VALUES (?, ?, ?, ?)')
    .run(nowIso(), byUser, JSON.stringify(summary), JSON.stringify(flags))
  return { summary, flags }
}
