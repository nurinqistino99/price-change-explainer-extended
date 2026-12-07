// Structured logs (PR-2): one JSON line per event on the console, with the request id.
// Never pass passwords, keys or supplier contact data to these functions.
type Level = 'info' | 'warn' | 'error'

export function log(level: Level, msg: string, fields: Record<string, unknown> = {}) {
  const line = JSON.stringify({ time: new Date().toISOString(), level, msg, ...fields })
  if (level === 'error') console.error(line)
  else console.log(line)
}
