// Re-costing reproduces SAP's cost before any submission, and changes by the exact amount after one.
import { describe, expect, it } from 'vitest'
import { dec, div, fmt, mul } from '../server/utils/decimal'
import { recostProduct, verifyCosting } from '../server/utils/recost'
import { createSubmission, decide } from '../server/utils/workflow'
import { manager, nextYear, sampleDb, supplier } from './helpers'

describe('exact decimals', () => {
  it('reads SAP numbers and never uses floating point', () => {
    expect(fmt(dec('0,70012')!, 5)).toBe('0.70012')
    expect(fmt(dec('3,45-')!, 2)).toBe('-3.45')
    expect(fmt(dec('1.234,56')!, 2)).toBe('1234.56')
    expect(fmt(mul(dec('0.1')!, dec('0.2')!), 8)).toBe('0.02000000') // 0.1 x 0.2 is exact
    expect(fmt(div(dec('1')!, dec('3')!), 4)).toBe('0.3333')
  })
})

describe('re-costing', () => {
  it('reproduces today\'s SAP cost and last year\'s cost when nothing is submitted', () => {
    const r = recostProduct(sampleDb(), '200001', '2026-12-07')
    expect(r.sap_total).toBe('61.6005')
    expect(r.recost_total).toBe('61.6005')
    expect(r.old_total).toBe('58.0214') // Summary sheet of OldBOM_FY2025_200001
    expect(r.items[0].item).toBe('100018') // largest change first
    expect(r.items[0].delta_vs_old).toBe('1.2567')
  })

  it('rebuilds SAP unit costs from the exported prices within SAP\'s 2-decimal rounding', () => {
    const v = verifyCosting(sampleDb())
    expect(v.within_0_015).toBe(v.items)
  })

  it('applies an approved price from its effective date only', () => {
    const db = sampleDb()
    const s = createSubmission(db, supplier, { item_code: '100018', price: '13.00', currency: 'MYR', per: 1, effective_date: nextYear, reason: 'Aluminium ingot up 8%' }, 30)
    decide(db, manager, s.id, 'approve', '')
    expect(recostProduct(db, '200001', '2026-12-31').recost_total).toBe('61.6005') // not yet in effect
    const r = recostProduct(db, '200001', nextYear)
    // Sinar's price 12.18 -> 13.00 MYR; 4 suppliers in the average: +0.82 / 4 = +0.2050
    expect(r.recost_total).toBe('61.8055')
    const sup = r.items.find(i => i.item === '100018')!.suppliers.find(x => x.submission_id === s.id)!
    expect(sup.effect).toBe('0.2050')
    expect(sup.reason).toBe('Aluminium ingot up 8%')
  })
})
