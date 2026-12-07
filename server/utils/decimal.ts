// Exact money arithmetic (PR-3): prices are never JavaScript floating point numbers.
// A decimal is a bigint scaled by 10^8. Text in, text out.

export const SCALE = 100000000n // 8 decimal places
const PLACES = 8

export type Dec = bigint

/** "12,34" or "12.34" or "3,45-" (SAP) or 12.34 -> Dec. Returns null for empty text. */
export function dec(v: string | number | bigint | null | undefined): Dec | null {
  if (v === null || v === undefined) return null
  if (typeof v === 'bigint') return v * SCALE
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`Not a number: ${v}`)
    v = v.toFixed(10) // never exponent notation; the float is only an input from Excel
  }
  let s = String(v).trim()
  if (!s) return null
  let neg = false
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1) } // SAP puts the minus at the end
  if (s.startsWith('-')) { neg = !neg; s = s.slice(1) }
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.') // SAP: 1.234,56
  if (!/^\d+(\.\d+)?$/.test(s)) throw new Error(`Not a number: ${v}`)
  const [whole, frac = ''] = s.split('.')
  const fracPadded = (frac + '0'.repeat(PLACES)).slice(0, PLACES)
  // round half up on the 9th digit
  let out = BigInt(whole) * SCALE + BigInt(fracPadded)
  if (frac.length > PLACES && Number(frac[PLACES]) >= 5) out += 1n
  return neg ? -out : out
}

export function mul(a: Dec, b: Dec): Dec {
  return roundDiv(a * b, SCALE)
}

export function div(a: Dec, b: Dec): Dec {
  if (b === 0n) throw new Error('Division by zero')
  return roundDiv(a * SCALE, b)
}

function roundDiv(n: bigint, d: bigint): bigint {
  const neg = (n < 0n) !== (d < 0n)
  const an = n < 0n ? -n : n
  const ad = d < 0n ? -d : d
  const q = (an + ad / 2n) / ad
  return neg ? -q : q
}

/** Dec -> text with a fixed number of decimals (rounded half up). */
export function fmt(a: Dec, places = 4): string {
  const neg = a < 0n
  let v = neg ? -a : a
  const drop = 10n ** BigInt(PLACES - places)
  v = (v + drop / 2n) / drop
  const s = v.toString().padStart(places + 1, '0')
  const out = places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s
  return (neg && v !== 0n ? '-' : '') + out
}

export function sum(list: Dec[]): Dec {
  return list.reduce((a, b) => a + b, 0n)
}

/** Percentage change from old to new, as text with 2 decimals. */
export function pctChange(oldV: Dec, newV: Dec): string | null {
  if (oldV === 0n) return null
  return fmt(div((newV - oldV) * 100n, oldV), 2)
}
