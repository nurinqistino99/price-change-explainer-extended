// Accounts and sessions (PR-6, PR-7). Passwords are hashed with bcrypt; the session cookie is
// httpOnly and sameSite=strict, and secure when COOKIE_SECURE=true (behind HTTPS).
import { createHash, randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { DatabaseSync } from 'node:sqlite'
import { audit } from './audit'
import { nowIso } from './db'

export const SESSION_COOKIE = 'pcx_session'
const SESSION_HOURS = 8
const MAX_FAILS = 5
const LOCK_MINUTES = 15

export type Role = 'supplier' | 'item_manager' | 'procurement' | 'admin'
export interface SessionUser { id: number, username: string, display_name: string, role: Role, supplier_code: string | null }

export const hashPassword = (p: string) => bcrypt.hashSync(p, 12)
let dummy: string | null = null
const dummyHash = () => (dummy ??= bcrypt.hashSync('not-a-real-password', 12))
const sha = (t: string) => createHash('sha256').update(t).digest('hex')

export function createUser(db: DatabaseSync, u: { username: string, display_name: string, password: string, role: Role, supplier_code?: string | null }) {
  const r = db.prepare(`INSERT INTO users (username, display_name, password_hash, role, supplier_code, created_at)
    VALUES (?, ?, ?, ?, ?, ?)`).run(u.username, u.display_name, hashPassword(u.password), u.role, u.role === 'supplier' ? u.supplier_code ?? null : null, nowIso())
  return Number(r.lastInsertRowid)
}

export type LoginResult = { ok: true, token: string, user: SessionUser } | { ok: false, message: string }

export function login(db: DatabaseSync, username: string, password: string, requestId?: string): LoginResult {
  const generic = 'Wrong username or password'
  const u = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as Record<string, string | number> | undefined
  if (!u) {
    bcrypt.compareSync(password, dummyHash()) // take the same time as a real check
    audit(db, { action: 'login.fail', entity: 'user', entityId: username, reason: 'unknown user', requestId })
    return { ok: false, message: generic }
  }
  const who = { id: Number(u.id), username: String(u.username) }
  if (!u.active) {
    audit(db, { user: who, action: 'login.fail', reason: 'account disabled', requestId })
    return { ok: false, message: 'This account is disabled. Ask the administrator.' }
  }
  if (u.locked_until && String(u.locked_until) > nowIso()) {
    audit(db, { user: who, action: 'login.fail', reason: 'account locked', requestId })
    return { ok: false, message: `Too many failed attempts. Try again after ${LOCK_MINUTES} minutes or ask the administrator.` }
  }
  if (!bcrypt.compareSync(password, String(u.password_hash))) {
    const fails = Number(u.failed_logins) + 1
    const lock = fails >= MAX_FAILS ? new Date(Date.now() + LOCK_MINUTES * 60000).toISOString() : null
    db.prepare('UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?').run(lock ? 0 : fails, lock, u.id)
    audit(db, { user: who, action: lock ? 'account.lock' : 'login.fail', reason: lock ? `${MAX_FAILS} failed logins` : 'wrong password', requestId })
    return { ok: false, message: lock ? `Too many failed attempts. The account is locked for ${LOCK_MINUTES} minutes.` : generic }
  }
  db.prepare('UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?').run(u.id)
  const token = randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?, ?)')
    .run(sha(token), u.id, new Date(Date.now() + SESSION_HOURS * 3600000).toISOString(), nowIso())
  audit(db, { user: who, action: 'login.ok', requestId })
  return { ok: true, token, user: toUser(u) }
}

function toUser(u: Record<string, string | number>): SessionUser {
  return { id: Number(u.id), username: String(u.username), display_name: String(u.display_name), role: u.role as Role, supplier_code: u.supplier_code ? String(u.supplier_code) : null }
}

export function userFromToken(db: DatabaseSync, token: string | undefined): SessionUser | null {
  if (!token || token.length > 100) return null
  const u = db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1`).get(sha(token), nowIso()) as Record<string, string | number> | undefined
  return u ? toUser(u) : null
}

export function logout(db: DatabaseSync, token: string | undefined) {
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token))
}

/** Which role may call which group of routes (PR-7). Used by every server route. */
export const PERMISSIONS: Record<string, Role[]> = {
  supplier: ['supplier'],
  manager: ['item_manager'],
  procurement: ['procurement', 'item_manager'],
  admin: ['admin'],
}

export function can(user: SessionUser | null, group: keyof typeof PERMISSIONS): boolean {
  return !!user && PERMISSIONS[group].includes(user.role)
}
