import { createError, defineEventHandler, getRequestIP, setCookie } from 'h3'
import { login, SESSION_COOKIE } from '../../utils/auth'
import { useDb } from '../../utils/db'
import { rid, validBody } from '../../utils/http'
import { allow } from '../../utils/ratelimit'
import { loginSchema } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const ip = getRequestIP(event, { xForwardedFor: process.env.TRUST_PROXY === 'true' }) || 'unknown'
  if (!allow(`login:${ip}`, 10, 15 * 60000)) throw createError({ statusCode: 429, statusMessage: 'Too many sign-in attempts. Wait 15 minutes.' })
  const { username, password } = await validBody(event, loginSchema)
  const r = login(useDb(), username, password, rid(event))
  if (!r.ok) throw createError({ statusCode: 401, statusMessage: r.message })
  setCookie(event, SESSION_COOKIE, r.token, {
    httpOnly: true, sameSite: 'strict', path: '/', maxAge: 8 * 3600,
    secure: process.env.COOKIE_SECURE === 'true',
  })
  return { user: r.user }
})
