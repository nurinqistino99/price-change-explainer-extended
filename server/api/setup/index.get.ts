import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'

export default defineEventHandler(() => ({
  needs_setup: !(useDb().prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get()),
}))
