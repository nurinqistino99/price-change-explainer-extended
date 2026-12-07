// Small read-only .xlsx reader (no dependency): unzips the file with node:zlib and reads the
// sheet XML. Formulas are never calculated; the value Excel saved last time is used.
import { readFileSync } from 'node:fs'
import { inflateRawSync } from 'node:zlib'

type Cell = string | number | null

function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>()
  // find the end-of-central-directory record
  let eocd = buf.length - 22
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--
  if (eocd < 0) throw new Error('not a zip file')
  const count = buf.readUInt16LE(eocd + 10)
  let p = buf.readUInt32LE(eocd + 16)
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('damaged zip directory')
    const method = buf.readUInt16LE(p + 10)
    const csize = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extraLen = buf.readUInt16LE(p + 30)
    const commentLen = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8')
    const lNameLen = buf.readUInt16LE(local + 26)
    const lExtraLen = buf.readUInt16LE(local + 28)
    const start = local + 30 + lNameLen + lExtraLen
    const data = buf.subarray(start, start + csize)
    if (method === 0) files.set(name, Buffer.from(data))
    else if (method === 8) files.set(name, inflateRawSync(data))
    p += 46 + nameLen + extraLen + commentLen
  }
  return files
}

function unescapeXml(s: string): string {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
}

function texts(xml: string): string {
  return [...xml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => unescapeXml(m[1])).join('')
}

function colIndex(ref: string): number {
  const letters = ref.replace(/\d+/g, '')
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

export interface Sheet { name: string, rows: Cell[][] }

/** All sheets of a workbook as rows of cell values (row 1 = index 0). */
export function readXlsx(path: string): Sheet[] {
  const files = unzip(readFileSync(path))
  const shared: string[] = []
  const ss = files.get('xl/sharedStrings.xml')
  if (ss) for (const m of ss.toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(texts(m[1]))

  const wb = files.get('xl/workbook.xml')?.toString('utf8') ?? ''
  const rels = files.get('xl/_rels/workbook.xml.rels')?.toString('utf8') ?? ''
  const target = new Map<string, string>()
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1]
    const t = /Target="([^"]+)"/.exec(m[0])?.[1]
    if (id && t) target.set(id, t.replace(/^\/?xl\//, '').replace(/^\//, ''))
  }
  const sheets: Sheet[] = []
  for (const m of wb.matchAll(/<sheet\b[^>]*>/g)) {
    const name = unescapeXml(/name="([^"]+)"/.exec(m[0])?.[1] ?? '')
    const rid = /r:id="([^"]+)"/.exec(m[0])?.[1] ?? ''
    const xml = files.get('xl/' + (target.get(rid) ?? ''))?.toString('utf8')
    if (!xml) continue
    const rows: Cell[][] = []
    for (const r of xml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
      const rn = Number(/r="(\d+)"/.exec(r[1])?.[1] ?? rows.length + 1)
      const row: Cell[] = []
      for (const c of r[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const ref = /r="([A-Z]+\d+)"/.exec(c[1])?.[1]
        const type = /t="([^"]+)"/.exec(c[1])?.[1]
        const inner = c[2] ?? ''
        const v = /<v>([\s\S]*?)<\/v>/.exec(inner)?.[1]
        let value: Cell = null
        if (type === 's' && v !== undefined) value = shared[Number(v)] ?? ''
        else if (type === 'inlineStr') value = texts(inner)
        else if (type === 'str' || type === 'e') value = v !== undefined ? unescapeXml(v) : null
        else if (v !== undefined) value = Number(v)
        if (ref) row[colIndex(ref)] = value
      }
      rows[rn - 1] = row
    }
    sheets.push({ name, rows })
  }
  return sheets
}
