// Cut the course's legacy files down to the small sample in sample_data/ (SUBMISSION.md section 3.6).
//
// The sample holds product 200001 (RICE COOKER 1.8L) only. Products 200002-200012 are kept unseen
// for the evaluation and are NOT in it. Excel files are copied byte for byte; SAP text exports keep
// their layout, header and page lines, with only the rows of the sample product, its items and
// their suppliers.
//
// Usage (from the repository root):
//   node scripts/make-sample.mjs <exports folder> <company_files folder>
//   npm run sample -- <exports folder> <company_files folder>
import fs from 'node:fs'
import path from 'node:path'

const PRODUCTS = ['200001']
const OUT = path.resolve('sample_data')

const [exportsDir, companyDir] = process.argv.slice(2)
if (!exportsDir || !companyDir) {
  console.error('Usage: node scripts/make-sample.mjs <exports folder> <company_files folder>')
  process.exit(1)
}

const readLines = (p) => {
  let t = fs.readFileSync(p, 'utf8')
  if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1)
  return t.match(/[^\r\n]*(\r\n|\r|\n|$)/g).filter(l => l !== '')
}
const writeLines = (p, lines) => fs.writeFileSync(p, lines.join(''), 'utf8')
const sapId = s => s.trim().replace(/^0+/, '')
const isNum = s => /^\d+$/.test(s.trim())

const outE = path.join(OUT, 'exports')
const outC = path.join(OUT, 'company_files')
for (const d of [outE, outC]) fs.rmSync(d, { recursive: true, force: true })
fs.mkdirSync(outE, { recursive: true })
fs.mkdirSync(path.join(outC, 'price_lists'), { recursive: true })
fs.mkdirSync(path.join(outC, 'Old Product Bom'), { recursive: true })

// 1. costed BOM and BOM: header/page lines plus the lines of the sample products
const items = new Set()
for (const name of ['SAP_EXPORT_COSTED_BOM.csv', 'SAP_EXPORT_BOM.csv']) {
  const keep = []
  for (const line of readLines(path.join(exportsDir, name))) {
    const f = line.split(';')
    if (isNum(f[0])) {
      if (PRODUCTS.includes(sapId(f[0]))) {
        keep.push(line)
        items.add(sapId(f[3]))
      }
    } else if (line.startsWith('*;;;;Material cost')) {
      if (PRODUCTS.some(p => line.includes(p))) keep.push(line)
    } else if (!line.startsWith('**')) {
      keep.push(line) // titles, page headers, column names, separators
    }
  }
  writeLines(path.join(outE, name), keep)
}

// 2. price conditions of those items, and the vendors that hold them
const vendors = new Set()
const cond = []
for (const line of readLines(path.join(exportsDir, 'SAP_EXPORT_PRICE_CONDITIONS.csv'))) {
  const f = line.split(';')
  if (isNum(f[0])) {
    if (items.has(sapId(f[2]))) {
      cond.push(line)
      vendors.add(sapId(f[0]))
    }
  } else if (!line.startsWith('*')) {
    cond.push(line)
  }
}
writeLines(path.join(outE, 'SAP_EXPORT_PRICE_CONDITIONS.csv'), cond)

// 3. price lists of those items and the old BOM sheets of the products, copied byte for byte
let copied = 0
for (const f of fs.readdirSync(path.join(companyDir, 'price_lists')).sort()) {
  const parts = f.split('_')
  if (parts.length > 1 && items.has(parts[1])) {
    fs.copyFileSync(path.join(companyDir, 'price_lists', f), path.join(outC, 'price_lists', f))
    copied++
  }
}
for (const f of fs.readdirSync(path.join(companyDir, 'Old Product Bom')).sort()) {
  const parts = f.split('_')
  if (parts.length > 2 && PRODUCTS.includes(parts[2])) {
    fs.copyFileSync(path.join(companyDir, 'Old Product Bom', f), path.join(outC, 'Old Product Bom', f))
  }
}

// 4. suppliers (vendor master) and 5. materials: keep the header, fix the row count
function cutTable(name, keepRow) {
  const lines = readLines(path.join(exportsDir, name))
  const head = lines.slice(0, 4)
  const body = lines.slice(4).filter(keepRow)
  head[1] = head[1].replace(/\d+/, String(body.length))
  writeLines(path.join(outE, name), [...head, ...body])
  return body.length
}
const nSup = cutTable('SE16_LFA1.txt', l => vendors.has(sapId(l.split('\t')[0])))
const keepMat = new Set([...items, ...PRODUCTS])
const nMat = cutTable('SE16_MARA.txt', l => keepMat.has(sapId(l.split('\t')[0])))
fs.copyFileSync(path.join(exportsDir, 'SE16_TCURR.txt'), path.join(outE, 'SE16_TCURR.txt'))

console.log(`Sample written: products ${PRODUCTS.join(', ')}, ${items.size} items, ${copied} price lists, `
  + `${nSup} suppliers, ${nMat} materials.`)
