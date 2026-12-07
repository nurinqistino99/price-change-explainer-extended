// Load the signed-in user (if any) for every request. Each route then checks the role itself.
import { defineEventHandler, getCookie } from 'h3'
import { SESSION_COOKIE, userFromToken } from '../utils/auth'
import { useDb } from '../utils/db'

export default defineEventHandler((event) => {
  event.context.user = event.path.startsWith('/api/') ? userFromToken(useDb(), getCookie(event, SESSION_COOKIE)) : null
})
