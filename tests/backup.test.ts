// Backup and restore (PR-5): a submission made before the backup is back after the restore.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { openDb } from '../server/utils/db'
import { runImport } from '../server/utils/importer'
import { createSubmission } from '../server/utils/workflow'
import { nextYear, SAMPLE, supplier } from './helpers'

describe('backup and restore', () => {
  it('brings back a submission made before the backup', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pcx-'))
    const env = { ...process.env, DB_PATH: join(dir, 'pcx.sqlite'), BACKUP_DIR: join(dir, 'backups') }
    const db = openDb(env.DB_PATH)
    runImport(db, SAMPLE.exports, SAMPLE.company)
    createSubmission(db, supplier, { item_code: '100018', price: '12.50', currency: 'MYR', per: 1, effective_date: nextYear, reason: 'Before the backup' }, 30)
    db.close()

    execFileSync(process.execPath, ['scripts/backup.mjs'], { env })
    // after the backup something goes wrong: the submission is lost
    const broken = new DatabaseSync(env.DB_PATH)
    broken.exec('DELETE FROM submissions')
    broken.close()

    const file = join(env.BACKUP_DIR, readdirSync(env.BACKUP_DIR)[0])
    execFileSync(process.execPath, ['scripts/restore.mjs', file], { env })
    const restored = new DatabaseSync(env.DB_PATH)
    expect(restored.prepare('SELECT reason FROM submissions').get()).toMatchObject({ reason: 'Before the backup' })
    restored.close()
  })
})
