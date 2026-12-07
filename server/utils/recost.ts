// Re-costing a product with approved submissions, and the comparison with SAP and last year.
//
// How SAP costs a BOM (worked out from CS03 and the exported files; see docs/costing.md):
//   unit cost of an item = average over its suppliers of
//       (net price valid on the costing date / price unit) x exchange rate valid on the costing date
//   value = qty x unit cost; product cost = sum of the values.
// SAP's export shows prices rounded to 2 decimals while SAP keeps 4, so rebuilding the unit cost
// from the export alone can be off by up to about 0.01 MYR (see verifyCosting()). The re-costing
// therefore starts from SAP's own unit cost and adds only the change each approved submission
// makes to its supplier's share of the average. With no submission it reproduces today's cost exactly.
import type { DatabaseSync } from 'node:sqlite'
import { dec, div, fmt, mul, sum, type Dec } from './decimal'

export interface SupplierPrice { supplier_code: string, supplier_name: string, myr: Dec, price: string, currency: string, per: string }

export function costingDate(db: DatabaseSync): string {
  const r = db.prepare("SELECT value FROM meta WHERE key = 'costing_date'").get() as { value: string } | undefined
  if (!r) throw new Error('No data imported yet. An administrator must run the import first.')
  return r.value
}

export function fxRate(db: DatabaseSync, currency: string, on: string): Dec {
  if (currency === 'MYR') return dec('1')!
  const r = db.prepare('SELECT rate FROM fx_rates WHERE currency = ? AND valid_from <= ? ORDER BY valid_from DESC LIMIT 1')
    .get(currency, on) as { rate: string } | undefined
  if (!r) throw new Error(`No exchange rate for ${currency} on ${on}`)
  return dec(r.rate)!
}

/** MYR per unit for a price in any currency and price unit (per 1, 100 or 1000). */
export function toMyrPerUnit(db: DatabaseSync, price: string, per: string | number, currency: string, on: string): Dec {
  return mul(div(dec(price)!, dec(String(per))!), fxRate(db, currency, on))
}

/** Each supplier's SAP price for an item, valid on a date. */
export function sapSupplierPrices(db: DatabaseSync, item: string, on: string): SupplierPrice[] {
  const rows = db.prepare(`
    SELECT p.supplier_code, COALESCE(s.name, p.supplier_code) AS supplier_name, p.net_price, p.currency, p.per
    FROM sap_prices p LEFT JOIN suppliers s ON s.code = p.supplier_code
    WHERE p.item_code = ? AND p.valid_from <= ? AND p.valid_to >= ?
    ORDER BY p.supplier_code, p.valid_from`).all(item, on, on) as Record<string, string>[]
  const latest = new Map<string, Record<string, string>>()
  for (const r of rows) latest.set(r.supplier_code, r) // later valid_from wins
  return [...latest.values()].map(r => ({
    supplier_code: r.supplier_code, supplier_name: r.supplier_name, price: r.net_price,
    currency: r.currency, per: r.per, myr: toMyrPerUnit(db, r.net_price, r.per, r.currency, on),
  }))
}

/** Check that our reading of SAP's costing rule matches today's SAP unit costs. */
export function verifyCosting(db: DatabaseSync) {
  const on = costingDate(db)
  const items = db.prepare('SELECT DISTINCT item_code, unit_cost FROM bom').all() as { item_code: string, unit_cost: string }[]
  const out = items.map((it) => {
    const sp = sapSupplierPrices(db, it.item_code, on)
    const mine = sp.length ? div(sum(sp.map(s => s.myr)), dec(String(sp.length))!) : null
    const diff = mine === null ? null : mine - dec(it.unit_cost)!
    return { item: it.item_code, sap: it.unit_cost, rebuilt: mine === null ? null : fmt(mine, 5), diff: diff === null ? null : fmt(diff, 5), suppliers: sp.length }
  })
  const abs = (s: string | null) => (s === null ? Infinity : Math.abs(Number(s)))
  return {
    costing_date: on, items: out.length,
    within_0_0005: out.filter(o => abs(o.diff) <= 0.0005).length,
    within_0_015: out.filter(o => abs(o.diff) <= 0.015).length,
    worst: [...out].sort((a, b) => abs(b.diff) - abs(a.diff)).slice(0, 5),
  }
}

interface Approved { id: number, supplier_code: string, price: string, currency: string, per: number, effective_date: string, reason: string, decided_at: string }

/** Latest approved submission per supplier for an item, in effect on asOf. */
export function approvedInEffect(db: DatabaseSync, item: string, asOf: string): Map<string, Approved> {
  const rows = db.prepare(`
    SELECT id, supplier_code, price, currency, per, effective_date, reason, decided_at FROM submissions
    WHERE item_code = ? AND status = 'approved' AND effective_date <= ?
    ORDER BY effective_date, decided_at`).all(item, asOf) as unknown as Approved[]
  const m = new Map<string, Approved>()
  for (const r of rows) m.set(r.supplier_code, r)
  return m
}

export function products(db: DatabaseSync) {
  return db.prepare(`SELECT product AS id, MIN(product_desc) AS description,
      EXISTS (SELECT 1 FROM old_bom o WHERE o.product = b.product) AS has_old_bom
    FROM bom b GROUP BY product ORDER BY product`).all()
}

export function recostProduct(db: DatabaseSync, product: string, asOf: string) {
  const on = costingDate(db)
  const lines = db.prepare('SELECT item_no, item_code, qty, unit_cost, value, product_desc FROM bom WHERE product = ? ORDER BY item_no')
    .all(product) as Record<string, string>[]
  if (!lines.length) throw new Error(`Product ${product} is not in the SAP costed BOM`)
  const old = new Map<string, Record<string, string>>()
  for (const o of db.prepare('SELECT * FROM old_bom WHERE product = ?').all(product) as Record<string, string>[]) {
    if (o.ext_cost !== null) old.set(o.item_code, o)
  }
  const itemName = (code: string) => (db.prepare('SELECT description FROM items WHERE code = ?').get(code) as { description: string } | undefined)?.description ?? code

  const items = lines.map((l) => {
    const qty = dec(l.qty)!
    const sapUnit = dec(l.unit_cost)!
    const sap = sapSupplierPrices(db, l.item_code, on)
    const approved = approvedInEffect(db, l.item_code, asOf)
    const n = dec(String(sap.length || 1))!
    const suppliers = sap.map((s) => {
      const a = approved.get(s.supplier_code)
      const newMyr = a ? toMyrPerUnit(db, a.price, a.per, a.currency, on) : s.myr
      const unitEffect = div(newMyr - s.myr, n)
      return {
        supplier_code: s.supplier_code, supplier_name: s.supplier_name,
        sap_price: `${s.price} ${s.currency} / ${s.per}`,
        new_price: a ? `${a.price} ${a.currency} / ${a.per}` : null,
        submission_id: a?.id ?? null, effective_date: a?.effective_date ?? null, reason: a?.reason ?? null,
        effect: mul(qty, unitEffect),
      }
    })
    const newUnit = sapUnit + sum(suppliers.map(s => div(s.effect, qty === 0n ? dec('1')! : qty)))
    const recost = mul(qty, newUnit)
    const o = old.get(l.item_code)
    const oldExt = o ? dec(o.ext_cost)! : null
    return {
      item_no: l.item_no, item: l.item_code, description: itemName(l.item_code), qty: l.qty,
      old_cost: oldExt, sap_cost: dec(l.value)!, recost, suppliers,
      not_in_old_bom: !o, unknown_to_sap: sap.length === 0,
    }
  })
  // items that were in last year's BOM but are gone now
  for (const [code, o] of old) {
    if (!items.some(i => i.item === code)) {
      items.push({ item_no: '', item: code, description: o.description || itemName(code), qty: o.qty, old_cost: dec(o.ext_cost)!, sap_cost: 0n, recost: 0n, suppliers: [], not_in_old_bom: false, unknown_to_sap: false })
    }
  }
  const tOld = sum(items.map(i => i.old_cost ?? 0n))
  const tSap = sum(items.map(i => i.sap_cost))
  const tNew = sum(items.map(i => i.recost))
  const change = tNew - tOld
  const rows = items.map((i) => {
    const d = i.recost - (i.old_cost ?? 0n)
    return {
      ...i,
      old_cost: i.old_cost === null ? null : fmt(i.old_cost, 4), sap_cost: fmt(i.sap_cost, 4), recost: fmt(i.recost, 4),
      delta_vs_old: fmt(d, 4), delta_vs_sap: fmt(i.recost - i.sap_cost, 4),
      share_pct: change === 0n ? '0.0' : fmt(div(d * 100n, change), 1),
      status: i.old_cost === null ? 'NEW' : d > 5000n ? 'UP' : d < -5000n ? 'DOWN' : 'same', // 0.00005 MYR
      suppliers: i.suppliers.map(s => ({ ...s, effect: fmt(s.effect, 4) })),
    }
  }).sort((a, b) => Math.abs(Number(b.delta_vs_old)) - Math.abs(Number(a.delta_vs_old)))
  return {
    product, description: lines[0].product_desc, costing_date: on, as_of: asOf,
    old_total: fmt(tOld, 4), sap_total: fmt(tSap, 4), recost_total: fmt(tNew, 4),
    change_vs_old: fmt(change, 4), change_vs_sap: fmt(tNew - tSap, 4),
    change_pct: tOld === 0n ? null : fmt(div(change * 100n, tOld), 2),
    items: rows,
  }
}
