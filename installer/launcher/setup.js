// First-run pop-up of the installed system. Talks only to the local launcher (same origin).
const token = document.querySelector('meta[name="setup-token"]').content
const $ = id => document.getElementById(id)
let keyOk = false

async function post(path, data) {
  const r = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Setup-Token': token },
    body: JSON.stringify(data),
  })
  return r.json()
}
function show(id, r) {
  const el = $(id)
  el.textContent = r.msg || ''
  el.className = 'msg ' + (r.ok ? 'ok' : 'bad')
}
function refresh() {
  const sample = $('use-sample').checked
  for (const id of ['exports', 'company']) $(id).disabled = sample
  for (const b of document.querySelectorAll('.browse')) b.disabled = sample
  $('save').disabled = !keyOk
}
async function check(kind) {
  const path = $(kind).value.trim()
  if (!path) {
    $(kind + '-msg').textContent = ''
    return
  }
  show(kind + '-msg', await post('/api/check', { kind, path }))
}

async function load() {
  const s = await (await fetch('/api/state')).json()
  $('settings-path').textContent = s.settingsPath
  $('model').value = s.model
  $('base-url').value = s.baseUrl
  $('exports').value = s.exports
  $('company').value = s.company
  $('use-sample').checked = s.useSample
  if (s.maskedKey) $('key').placeholder = `Saved key ${s.maskedKey} (leave empty to keep it)`
  if (!s.firstRun) document.getElementById('h').textContent = 'Novaria Insight settings'
  refresh()
  if (s.exports) check('exports')
  if (s.company) check('company')
}

$('test-key').addEventListener('click', async () => {
  $('test-key').disabled = true
  $('key-msg').textContent = 'Testing…'
  $('key-msg').className = 'msg'
  const r = await post('/api/test-key', { key: $('key').value, baseUrl: $('base-url').value })
  keyOk = r.ok
  show('key-msg', r)
  $('test-key').disabled = false
  refresh()
})
for (const id of ['key', 'base-url']) {
  $(id).addEventListener('input', () => {
    keyOk = false
    refresh()
  })
}
for (const b of document.querySelectorAll('.browse')) {
  b.addEventListener('click', async () => {
    const r = await post('/api/browse', { kind: b.dataset.target })
    if (r.path) {
      $(b.dataset.target).value = r.path
      check(b.dataset.target)
    }
  })
}
for (const kind of ['exports', 'company']) $(kind).addEventListener('change', () => check(kind))
$('use-sample').addEventListener('change', refresh)

$('form').addEventListener('submit', async (e) => {
  e.preventDefault()
  $('save').disabled = true
  $('save-msg').className = 'msg'
  $('save-msg').textContent = 'Saving and starting the system (up to a minute the first time)…'
  const r = await post('/api/save', {
    key: $('key').value,
    model: $('model').value,
    baseUrl: $('base-url').value,
    exports: $('exports').value,
    company: $('company').value,
    useSample: $('use-sample').checked,
  })
  if (r.ok) {
    $('key').value = ''
    location.href = r.url
  }
  else {
    show('save-msg', r)
    refresh()
  }
})

load()
