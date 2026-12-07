// Server-side input schemas (PR-10). The pages check the same rules, but only these count.
import { z } from 'zod'

const text = (max: number) => z.string().trim().min(1).max(max)

export const loginSchema = z.object({
  username: text(64),
  password: z.string().min(1).max(200),
})

export const PRICE_RE = /^\d{1,9}(\.\d{1,4})?$/ // up to 4 decimals, as the price lists use

export const submissionSchema = z.object({
  item_code: z.string().trim().regex(/^\d{1,18}$/, 'Choose an item from the list'),
  price: z.string().trim().regex(PRICE_RE, 'Price must be a number with at most 4 decimals')
    .refine(v => Number(v) > 0, 'Price must be more than 0'),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter code such as MYR'),
  per: z.coerce.number().int().refine(v => [1, 100, 1000].includes(v), 'Price per must be 1, 100 or 1000 units'),
  effective_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Effective date must be a date')
    .refine(v => !Number.isNaN(Date.parse(v + 'T00:00:00Z')), 'Effective date is not a real date'),
  reason: z.string().trim().min(5, 'Give the reason for the change (at least 5 characters)').max(500),
})

export const decisionSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  reason: z.string().trim().max(500).optional().default(''),
}).refine(d => d.decision === 'approve' || d.reason.length >= 5, {
  message: 'A rejection needs a reason (at least 5 characters)', path: ['reason'],
})

const passwordRule = z.string().min(12, 'Password must have at least 12 characters').max(200)
  .refine(p => /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p), 'Password needs upper and lower case letters and a digit')

export const userSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,64}$/, 'Username: 3-64 letters, digits, dot, dash or underscore'),
  display_name: text(100),
  password: passwordRule,
  role: z.enum(['supplier', 'item_manager', 'procurement', 'admin']),
  supplier_code: z.string().trim().regex(/^\d{1,10}$/).optional().nullable(),
}).refine(u => u.role !== 'supplier' || !!u.supplier_code, { message: 'A supplier account needs a supplier', path: ['supplier_code'] })

export const setupSchema = z.object({
  username: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,64}$/),
  display_name: text(100),
  password: passwordRule,
})

export const explainSchema = z.object({
  product: z.string().trim().regex(/^\d{1,18}$/),
  as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  use_ai: z.boolean().optional().default(true),
})

/** zod error -> one plain-language message */
export function firstError(e: z.ZodError): string {
  return e.issues[0]?.message ?? 'Invalid input'
}
