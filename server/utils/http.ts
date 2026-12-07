// Helpers for server routes: who is signed in, role checks (PR-7) and input validation (PR-10).
import { createError, readBody, type H3Event } from 'h3'
import type { z } from 'zod'
import { can, type SessionUser, type PERMISSIONS } from './auth'
import { firstError } from './validation'
import { WorkflowError } from './workflow'

export function requireUser(event: H3Event, group?: keyof typeof PERMISSIONS): SessionUser {
  const user = event.context.user as SessionUser | null
  if (!user) throw createError({ statusCode: 401, statusMessage: 'Please sign in' })
  if (group && !can(user, group)) throw createError({ statusCode: 403, statusMessage: 'You do not have access to this page' })
  return user
}

export async function validBody<T extends z.ZodType>(event: H3Event, schema: T): Promise<z.infer<T>> {
  const parsed = schema.safeParse(await readBody(event).catch(() => null))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: firstError(parsed.error) })
  return parsed.data
}

/** Turn a workflow error into an HTTP error with a plain-language message. */
export function asHttp(e: unknown): never {
  if (e instanceof WorkflowError) throw createError({ statusCode: e.status, statusMessage: e.message })
  throw e
}

export const rid = (event: H3Event) => event.context.requestId as string
