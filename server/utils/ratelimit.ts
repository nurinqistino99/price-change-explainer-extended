// Simple in-memory rate limits (one server process). Key = who and what, e.g. "login:1.2.3.4".
const hits = new Map<string, number[]>()

/** True if the action is allowed; records it. */
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now()
  const list = (hits.get(key) ?? []).filter(t => now - t < windowMs)
  if (list.length >= max) {
    hits.set(key, list)
    return false
  }
  list.push(now)
  hits.set(key, list)
  if (hits.size > 10000) for (const [k, v] of hits) if (!v.some(t => now - t < windowMs)) hits.delete(k)
  return true
}

export function resetLimits() {
  hits.clear()
}
