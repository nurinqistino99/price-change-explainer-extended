// Approval flow (PR-8), permissions in the workflow (PR-7), audit trail (PR-4), SAP export (PR-9).
import { describe, expect, it } from 'vitest'
import { createSubmission, decide, sapExportCsv } from '../server/utils/workflow'
import { manager, nextYear, otherSupplier, sampleDb, supplier } from './helpers'

const base = { item_code: '100018', price: '12.50', currency: 'MYR', per: 1, effective_date: nextYear, reason: 'Labour cost up after minimum wage' }

describe('submission workflow', () => {
  it('goes from pending to approved, and records every step', () => {
    const db = sampleDb()
    const s = createSubmission(db, supplier, base, 30)
    expect(db.prepare('SELECT status FROM submissions WHERE id = ?').get(s.id)).toMatchObject({ status: 'pending' })
    decide(db, manager, s.id, 'approve', 'Matches the quotation')
    const actions = (db.prepare('SELECT action FROM audit_log ORDER BY id').all() as { action: string }[]).map(a => a.action)
    expect(actions).toEqual(['submission.create', 'submission.approve', 'price.change'])
  })

  it('prevents double submissions and double decisions', () => {
    const db = sampleDb()
    const s = createSubmission(db, supplier, base, 30)
    expect(() => createSubmission(db, supplier, base, 30)).toThrow(/already have a pending/)
    decide(db, manager, s.id, 'reject', 'Send the formal quotation first')
    expect(() => decide(db, manager, s.id, 'approve', '')).toThrow(/already rejected/)
  })

  it('needs a reason to reject', () => {
    const db = sampleDb()
    const s = createSubmission(db, supplier, base, 30)
    expect(() => decide(db, manager, s.id, 'reject', '')).toThrow(/needs a reason/)
  })

  it('flags a change above the limit', () => {
    const db = sampleDb()
    const s = createSubmission(db, supplier, { ...base, price: '20.00' }, 30)
    expect(s.flagged).toBe(true)
    expect(s.flag_note).toMatch(/above the 30% limit/)
  })

  it('lets a supplier submit only for its own items, and only item managers decide', () => {
    const db = sampleDb()
    expect(() => createSubmission(db, supplier, { ...base, item_code: '100005' }, 30)).toThrow(/items you supply/)
    const s = createSubmission(db, supplier, base, 30)
    expect(() => decide(db, supplier, s.id, 'approve', '')).toThrow(/Only an item manager/)
    expect(() => decide(db, otherSupplier, s.id, 'approve', '')).toThrow(/Only an item manager/)
    expect(() => createSubmission(db, manager, base, 30)).toThrow(/Only supplier accounts/)
  })

  it('keeps the audit trail unchangeable', () => {
    const db = sampleDb()
    createSubmission(db, supplier, base, 30)
    expect(() => db.prepare('DELETE FROM audit_log').run()).toThrow(/cannot be deleted/)
    expect(() => db.prepare("UPDATE audit_log SET action = 'x'").run()).toThrow(/cannot be changed/)
  })

  it('exports approved prices for SAP, safe to open in Excel', () => {
    const db = sampleDb()
    const s = createSubmission(db, supplier, { ...base, reason: '=HYPERLINK("http://evil")' }, 30)
    decide(db, manager, s.id, 'approve', '')
    const csv = sapExportCsv(db)
    expect(csv).toContain('0000100004;SINAR PRECISION SDN BHD;000000000000100018;12,5000;MYR;1')
    expect(csv).toContain("'=HYPERLINK")
  })
})
