// Server-side validation (PR-10): the same rules as the page, checked again on the server.
import { describe, expect, it } from 'vitest'
import { decisionSchema, submissionSchema, userSchema } from '../server/utils/validation'

const good = { item_code: '100018', price: '12.50', currency: 'MYR', per: 1, effective_date: '2027-01-01', reason: 'Aluminium price up' }

describe('price submission rules', () => {
  it('accepts a complete submission', () => {
    expect(submissionSchema.safeParse(good).success).toBe(true)
  })
  it.each([
    [{ reason: '' }, 'reason'],
    [{ reason: '   ' }, 'reason'],
    [{ price: '-1' }, 'price'],
    [{ price: '0' }, 'price'],
    [{ price: '12.123456' }, 'price'],
    [{ price: '1e5' }, 'price'],
    [{ per: 50 }, 'per'],
    [{ currency: 'ringgit' }, 'currency'],
    [{ effective_date: '2027-02-30x' }, 'effective_date'],
    [{ item_code: "1 OR 1=1" }, 'item_code'],
  ])('refuses %o', (change) => {
    expect(submissionSchema.safeParse({ ...good, ...change }).success).toBe(false)
  })
  it('limits the reason length', () => {
    expect(submissionSchema.safeParse({ ...good, reason: 'x'.repeat(501) }).success).toBe(false)
  })
})

describe('decisions and accounts', () => {
  it('needs a reason to reject but not to approve', () => {
    expect(decisionSchema.safeParse({ decision: 'approve' }).success).toBe(true)
    expect(decisionSchema.safeParse({ decision: 'reject', reason: '' }).success).toBe(false)
    expect(decisionSchema.safeParse({ decision: 'reject', reason: 'Quotation missing' }).success).toBe(true)
  })
  it('needs strong passwords and a supplier for supplier accounts', () => {
    const u = { username: 'sinar2', display_name: 'Sinar', password: 'Strong-Password-2026', role: 'supplier', supplier_code: '100004' }
    expect(userSchema.safeParse(u).success).toBe(true)
    expect(userSchema.safeParse({ ...u, password: 'short' }).success).toBe(false)
    expect(userSchema.safeParse({ ...u, supplier_code: null }).success).toBe(false)
  })
})
