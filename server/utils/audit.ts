// Audit trail (PR-4). Rows can only be added: database triggers refuse UPDATE and DELETE.
import type { DatabaseSync } from 'node:sqlite'
import { nowIso } from './db'

export interface AuditEntry {
  user?: { id: number, username: string } | null
  action: string
  entity?: string
  entityId?: string | number
  oldValue?: unknown
  newValue?: unknown
  reason?: string | null
  requestId?: string
}

export function audit(db: DatabaseSync, e: AuditEntry) {
  const j = (v: unknown) => (v === undefined || v === null ? null : typeof v === 'string' ? v : JSON.stringify(v))
  db.prepare(`INSERT INTO audit_log (at, user_id, username, action, entity, entity_id, old_value, new_value, reason, request_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    nowIso(), e.user?.id ?? null, e.user?.username ?? null, e.action, e.entity ?? null,
    e.entityId === undefined ? null : String(e.entityId), j(e.oldValue), j(e.newValue), e.reason ?? null, e.requestId ?? null)
}
