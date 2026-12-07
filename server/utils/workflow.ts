// Submission workflow (PR-8): pending -> approved or rejected, then in effect on its date.
import type { DatabaseSync } from 'node:sqlite'
import { audit } from './audit'
import { dec, div, fmt } from './decimal'
import { nowIso, todayMY, tx } from './db'
import { costingDate, toMyrPerUnit } from './recost'

export class WorkflowError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface Actor { id: number, username: string, role: string, supplier_code: string | null }

export interface SubmissionInput { item_code: string, price: string, currency: string, per: number, effective_date: string, reason: string }

/** Items this supplier supplies according to SAP (a supplier only sees and changes these). */
export function supplierItems(db: DatabaseSync, supplierCode: string) {
  return db.prepare(`SELECT DISTINCT p.item_code AS code, COALESCE(i.description, p.item_code) AS description
    FROM sap_prices p LEFT JOIN items i ON i.code = p.item_code WHERE p.supplier_code = ? ORDER BY p.item_code`)
    .all(supplierCode) as { code: string, description: string }[]
}

/** The price in force now for a supplier and item: the latest approved submission, else SAP's. */
export function latestPrice(db: DatabaseSync, supplierCode: string, item: string) {
  const sub = db.prepare(`SELECT price, currency, per, effective_date FROM submissions
    WHERE supplier_code = ? AND item_code = ? AND status = 'approved'
    ORDER BY effective_date DESC, decided_at DESC LIMIT 1`).get(supplierCode, item) as Record<string, string> | undefined
  if (sub) return { price: sub.price, currency: sub.currency, per: String(sub.per), from: 'approved submission' }
  const sap = db.prepare(`SELECT net_price, currency, per FROM sap_prices
    WHERE supplier_code = ? AND item_code = ? ORDER BY valid_from DESC LIMIT 1`).get(supplierCode, item) as Record<string, string> | undefined
  return sap ? { price: sap.net_price, currency: sap.currency, per: sap.per, from: 'SAP' } : null
}

export function createSubmission(db: DatabaseSync, actor: Actor, input: SubmissionInput, limitPct: number, requestId?: string) {
  if (actor.role !== 'supplier' || !actor.supplier_code) throw new WorkflowError(403, 'Only supplier accounts can submit prices')
  const allowed = supplierItems(db, actor.supplier_code).some(i => i.code === input.item_code)
  if (!allowed) throw new WorkflowError(403, 'You can only submit prices for items you supply')
  if (input.effective_date < todayMY()) throw new WorkflowError(400, 'The effective date cannot be in the past')

  return tx(db, () => {
    const dup = db.prepare(`SELECT id FROM submissions WHERE supplier_code = ? AND item_code = ? AND effective_date = ?
      AND status = 'pending'`).get(actor.supplier_code, input.item_code, input.effective_date)
    if (dup) throw new WorkflowError(409, 'You already have a pending submission for this item and date. Wait for the decision.')

    const prev = latestPrice(db, actor.supplier_code!, input.item_code)
    let changePct: string | null = null
    let flagged = 0
    let note: string | null = null
    if (prev) {
      const on = costingDate(db)
      const oldMyr = toMyrPerUnit(db, prev.price, prev.per, prev.currency, on)
      const newMyr = toMyrPerUnit(db, input.price, input.per, input.currency, on)
      if (oldMyr !== 0n) {
        changePct = fmt(div((newMyr - oldMyr) * 100n, oldMyr), 2)
        if (Math.abs(Number(changePct)) > limitPct) {
          flagged = 1
          note = `Change of ${changePct}% is above the ${limitPct}% limit`
        }
      }
      if (prev.currency !== input.currency) {
        flagged = 1
        note = (note ? note + '; ' : '') + `Currency changed from ${prev.currency} to ${input.currency}`
      }
    }
    const price = fmt(dec(input.price)!, 4)
    const r = db.prepare(`INSERT INTO submissions (supplier_code, item_code, price, currency, per, effective_date, reason,
      previous_price, change_pct, flagged, flag_note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(actor.supplier_code, input.item_code, price, input.currency, input.per, input.effective_date, input.reason,
        prev ? `${prev.price} ${prev.currency} / ${prev.per}` : null, changePct, flagged, note, actor.username, nowIso())
    const id = Number(r.lastInsertRowid)
    audit(db, { user: actor, action: 'submission.create', entity: 'submission', entityId: id,
      oldValue: prev, newValue: { item: input.item_code, price, currency: input.currency, per: input.per, effective_date: input.effective_date },
      reason: input.reason, requestId })
    return { id, flagged: !!flagged, flag_note: note, change_pct: changePct }
  })
}

export function decide(db: DatabaseSync, actor: Actor, id: number, decision: 'approve' | 'reject', reason: string, requestId?: string) {
  if (actor.role !== 'item_manager') throw new WorkflowError(403, 'Only an item manager can approve or reject')
  return tx(db, () => {
    const s = db.prepare('SELECT * FROM submissions WHERE id = ?').get(id) as Record<string, string> | undefined
    if (!s) throw new WorkflowError(404, 'Submission not found')
    if (s.status !== 'pending') throw new WorkflowError(409, `This submission is already ${s.status}`)
    if (decision === 'reject' && reason.trim().length < 5) throw new WorkflowError(400, 'A rejection needs a reason')
    const status = decision === 'approve' ? 'approved' : 'rejected'
    db.prepare(`UPDATE submissions SET status = ?, decision_reason = ?, decided_by = ?, decided_at = ? WHERE id = ? AND status = 'pending'`)
      .run(status, reason || null, actor.username, nowIso(), id)
    audit(db, { user: actor, action: `submission.${decision}`, entity: 'submission', entityId: id,
      oldValue: { status: 'pending' }, newValue: { status }, reason: reason || null, requestId })
    if (decision === 'approve') {
      audit(db, { user: actor, action: 'price.change', entity: 'price', entityId: `${s.supplier_code}/${s.item_code}`,
        oldValue: s.previous_price, newValue: `${s.price} ${s.currency} / ${s.per} from ${s.effective_date}`,
        reason: s.reason, requestId })
    }
    return { id, status }
  })
}

/** Approved prices as a file the item manager uses to update SAP (we never write to SAP). */
export function sapExportCsv(db: DatabaseSync): string {
  const rows = db.prepare(`SELECT s.*, (SELECT name FROM suppliers WHERE code = s.supplier_code) AS supplier_name,
      EXISTS (SELECT 1 FROM sap_prices p WHERE p.supplier_code = s.supplier_code AND p.item_code = s.item_code) AS known
    FROM submissions s WHERE status = 'approved' ORDER BY decided_at`).all() as Record<string, string | number>[]
  const head = ['Vendor', 'Vendor name', 'Material', 'Net price', 'Crcy', 'Per', 'Valid from', 'Reason', 'Approved by', 'Approved at', 'Submission', 'Check']
  const cell = (v: unknown) => {
    let t = String(v ?? '')
    if (/^[=+\-@\t\r]/.test(t)) t = "'" + t // never a formula when opened in Excel
    return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const lines = rows.map(r => [
    String(r.supplier_code).padStart(10, '0'), r.supplier_name, String(r.item_code).padStart(18, '0'),
    String(r.price).replace('.', ','), r.currency, r.per,
    String(r.effective_date).split('-').reverse().join('.'), r.reason, r.decided_by, r.decided_at, r.id,
    r.known ? 'ok' : 'SUPPLIER/ITEM NOT IN SAP - check before entry',
  ].map(cell).join(';'))
  return '﻿' + [head.join(';'), ...lines].join('\r\n') + '\r\n'
}
