import { defineEventHandler } from 'h3'
import { useDb } from '../../utils/db'
import { requireUser } from '../../utils/http'
import { products } from '../../utils/recost'

export default defineEventHandler((event) => {
  requireUser(event, 'procurement')
  return products(useDb())
})
