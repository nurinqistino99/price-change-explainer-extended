// Accounts (PR-6) and role permissions (PR-7).
import { describe, expect, it } from 'vitest'
import { can, createUser, login, userFromToken } from '../server/utils/auth'
import { openDb } from '../server/utils/db'

function db() {
  const d = openDb(':memory:')
  createUser(d, { username: 'sinar', display_name: 'Sinar', password: 'Strong-Password-2026', role: 'supplier', supplier_code: '100004' })
  return d
}

describe('sign-in', () => {
  it('stores only a bcrypt hash and signs in with the right password', () => {
    const d = db()
    const row = d.prepare('SELECT password_hash FROM users').get() as { password_hash: string }
    expect(row.password_hash).toMatch(/^\$2[aby]\$12\$/)
    expect(row.password_hash).not.toContain('Strong-Password-2026')
    const r = login(d, 'sinar', 'Strong-Password-2026')
    expect(r.ok).toBe(true)
    if (r.ok) expect(userFromToken(d, r.token)?.supplier_code).toBe('100004')
  })

  it('locks the account after 5 wrong passwords', () => {
    const d = db()
    for (let i = 0; i < 5; i++) expect(login(d, 'sinar', 'wrong').ok).toBe(false)
    const r = login(d, 'sinar', 'Strong-Password-2026')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(/Too many failed attempts/)
  })

  it('refuses disabled accounts and ends their sessions', () => {
    const d = db()
    const r = login(d, 'sinar', 'Strong-Password-2026')
    d.prepare('UPDATE users SET active = 0').run()
    if (r.ok) expect(userFromToken(d, r.token)).toBeNull()
    expect(login(d, 'sinar', 'Strong-Password-2026').ok).toBe(false)
  })

  it('records every login in the audit trail', () => {
    const d = db()
    login(d, 'sinar', 'wrong')
    login(d, 'sinar', 'Strong-Password-2026')
    const actions = (d.prepare('SELECT action FROM audit_log').all() as { action: string }[]).map(a => a.action)
    expect(actions).toEqual(['login.fail', 'login.ok'])
  })
})

describe('role permissions', () => {
  const u = (role: 'supplier' | 'item_manager' | 'procurement' | 'admin') => ({ id: 1, username: 'x', display_name: 'x', role, supplier_code: null })
  it.each([
    ['supplier', 'supplier', true], ['supplier', 'manager', false], ['supplier', 'procurement', false], ['supplier', 'admin', false],
    ['item_manager', 'manager', true], ['item_manager', 'procurement', true], ['item_manager', 'admin', false], ['item_manager', 'supplier', false],
    ['procurement', 'procurement', true], ['procurement', 'manager', false],
    ['admin', 'admin', true], ['admin', 'manager', false], ['admin', 'supplier', false],
  ] as const)('%s on %s routes: %s', (role, group, expected) => {
    expect(can(u(role), group)).toBe(expected)
  })
  it('refuses anyone not signed in', () => {
    expect(can(null, 'supplier')).toBe(false)
  })
})
