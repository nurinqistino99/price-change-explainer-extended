import { resolve } from 'node:path'
import { openDb } from '../server/utils/db'
import { runImport } from '../server/utils/importer'

export const SAMPLE = { exports: resolve('sample_data/exports'), company: resolve('sample_data/company_files') }

/** A fresh in-memory database with the sample legacy data imported. */
export function sampleDb() {
  const db = openDb(':memory:')
  runImport(db, SAMPLE.exports, SAMPLE.company, 'test')
  return db
}

export const supplier = { id: 1, username: 'sinar', role: 'supplier', supplier_code: '100004' }
export const otherSupplier = { id: 2, username: 'dongguan', role: 'supplier', supplier_code: '100011' }
export const manager = { id: 3, username: 'manager', role: 'item_manager', supplier_code: null }
export const nextYear = `${new Date().getFullYear() + 1}-01-01`
