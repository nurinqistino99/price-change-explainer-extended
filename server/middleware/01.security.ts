// Every request: request id, structured log line, size limit, rate limit, security headers (PR-2, PR-10, PR-11).
import { randomUUID } from 'node:crypto'
import { createError, defineEventHandler, getRequestHeader, getRequestIP, setResponseHeaders } from 'h3'
import { log } from '../utils/log'
import { allow } from '../utils/ratelimit'

export default defineEventHandler((event) => {
  const requestId = randomUUID()
  event.context.requestId = requestId
  const started = Date.now()
  const path = event.path.split('?')[0]
  setResponseHeaders(event, {
    'X-Request-Id': requestId,
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  })
  if (process.env.COOKIE_SECURE === 'true') setResponseHeaders(event, { 'Strict-Transport-Security': 'max-age=31536000' })

  event.node.res.on('finish', () => {
    if (path.startsWith('/api/')) log('info', 'request', { request_id: requestId, method: event.method, path, status: event.node.res.statusCode, ms: Date.now() - started })
  })

  if (!path.startsWith('/api/')) return
  const size = Number(getRequestHeader(event, 'content-length') || 0)
  if (size > 32 * 1024) throw createError({ statusCode: 413, statusMessage: 'Request too large' })
  const ip = getRequestIP(event, { xForwardedFor: process.env.TRUST_PROXY === 'true' }) || 'unknown'
  if (!allow(`api:${ip}`, Number(process.env.API_RATE_PER_MIN || 300), 60000)) {
    throw createError({ statusCode: 429, statusMessage: 'Too many requests. Wait a minute and try again.' })
  }
  // Pages send this header on every change; a form posted from another web site cannot.
  if (!['GET', 'HEAD'].includes(event.method) && getRequestHeader(event, 'x-requested-with') !== 'pcx') {
    throw createError({ statusCode: 403, statusMessage: 'Request refused' })
  }
})
