<script setup lang="ts">
definePageMeta({ title: 'Administration' })
interface U { id: number, username: string, display_name: string, role: string, supplier_code: string | null, active: number, locked_until: string | null }
const users = ref<U[]>([])
const suppliers = ref<{ code: string, name: string }[]>([])
const audit = ref<Record<string, string>[]>([])
const runs = ref<Record<string, string>[]>([])
const usage = ref<Record<string, string>[]>([])
const form = reactive({ username: '', display_name: '', password: '', role: 'supplier', supplier_code: '' })
const error = ref('')
const message = ref('')
const busy = ref(false)
const search = ref('')
const roleName: Record<string, string> = { supplier: 'Supplier', item_manager: 'Item Manager', procurement: 'Procurement', admin: 'Administrator' }

const supplierName = (code: string | null) => suppliers.value.find(s => s.code === code)?.name ?? code ?? ''
const shown = computed(() => users.value.filter(u => !search.value || `${u.username} ${u.display_name} ${u.role}`.toLowerCase().includes(search.value.toLowerCase())))
const stats = computed(() => ({
  total: users.value.length,
  active: users.value.filter(u => u.active).length,
  suppliers: users.value.filter(u => u.role === 'supplier').length,
  internal: users.value.filter(u => u.role !== 'supplier').length,
}))

async function load() {
  try {
    ;[users.value, suppliers.value, audit.value, runs.value, usage.value] = await Promise.all([
      api<U[]>('/api/admin/users'), api('/api/admin/suppliers'), api('/api/admin/audit'), api('/api/admin/import-runs'), api('/api/admin/ai-usage')])
  }
  catch (e) { error.value = apiError(e) }
}
onMounted(load)

async function create() {
  error.value = ''
  message.value = ''
  try {
    await api('/api/admin/users', { method: 'POST', body: { ...form, supplier_code: form.role === 'supplier' ? form.supplier_code : null } })
    message.value = `Account ${form.username} created. Give the password to the person in a safe way.`
    Object.assign(form, { username: '', display_name: '', password: '' })
    await load()
  }
  catch (e) { error.value = apiError(e) }
}
async function act(u: U, action: string) {
  error.value = ''
  try { await api(`/api/admin/users/${u.id}`, { method: 'POST', body: { action } }); await load() }
  catch (e) { error.value = apiError(e) }
}
async function runImport() {
  busy.value = true
  error.value = ''
  try {
    const r = await api<{ summary: Record<string, string>, flags: string[] }>('/api/admin/import', { method: 'POST' })
    message.value = `Import done: ${r.summary.products} products, ${r.summary.bom_lines} BOM lines, ${r.summary.flags} flags.`
    await load()
  }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div>
    <p class="page-intro">Manage who can use Novaria Insight, keep the legacy data up to date, and review the audit trail.</p>
    <div class="stats">
      <StatCard label="Total accounts" :value="stats.total" tone="primary" />
      <StatCard label="Active accounts" :value="stats.active" tone="success" />
      <StatCard label="Supplier accounts" :value="stats.suppliers" />
      <StatCard label="Internal users" :value="stats.internal" />
    </div>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="message" class="ok" role="status">{{ message }}</p>

    <section id="create" class="card">
      <h2>Create account</h2>
      <form novalidate @submit.prevent="create">
        <div class="grid">
          <div><label for="u1">Username <span class="req">*</span></label><input id="u1" v-model="form.username" autocomplete="off" placeholder="no spaces"></div>
          <div><label for="u2">Full name <span class="req">*</span></label><input id="u2" v-model="form.display_name"></div>
          <div><label for="u3">Password <span class="req">*</span></label><input id="u3" v-model="form.password" type="password" autocomplete="new-password"><p class="help">12+ characters, upper and lower case, a digit</p></div>
          <div><label for="u4">Role <span class="req">*</span></label>
            <select id="u4" v-model="form.role"><option value="supplier">Supplier</option><option value="item_manager">Item Manager</option><option value="procurement">Procurement</option><option value="admin">Administrator</option></select>
          </div>
          <div v-if="form.role === 'supplier'"><label for="u5">Supplier (from SAP) <span class="req">*</span></label>
            <select id="u5" v-model="form.supplier_code"><option value="">Choose…</option><option v-for="s in suppliers" :key="s.code" :value="s.code">{{ s.name }} ({{ s.code }})</option></select>
          </div>
        </div>
        <p><button type="submit">Create account</button></p>
      </form>
    </section>

    <section id="accounts" class="card">
      <div class="card-head">
        <h2>Account list</h2>
        <div style="min-width: 240px"><label for="q" class="visually-hidden" style="margin: 0">Search accounts</label><input id="q" v-model="search" placeholder="Search username, name or role"></div>
      </div>
      <div class="table-wrap"><table>
        <thead><tr><th>Username</th><th>Name</th><th>Role</th><th>Supplier</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          <tr v-for="u in shown" :key="u.id">
            <td><strong>{{ u.username }}</strong></td><td>{{ u.display_name }}</td><td>{{ roleName[u.role] ?? u.role }}</td>
            <td>{{ supplierName(u.supplier_code) }}</td>
            <td><StatusBadge :status="u.active ? 'active' : 'disabled'" /> <span v-if="u.locked_until" class="badge danger">Locked</span></td>
            <td class="row">
              <button v-if="u.active" type="button" class="ghost" @click="act(u, 'disable')">Disable</button>
              <button v-else type="button" class="ghost" @click="act(u, 'enable')">Enable</button>
              <button v-if="u.locked_until" type="button" class="ghost" @click="act(u, 'unlock')">Unlock</button>
            </td>
          </tr>
        </tbody>
      </table></div>
      <p v-if="!shown.length" class="empty">No account matches.</p>
    </section>

    <section id="import" class="card">
      <div class="card-head">
        <h2>Legacy data import</h2>
        <button type="button" :disabled="busy" @click="runImport">{{ busy ? 'Importing…' : 'Run import now' }}</button>
      </div>
      <p class="small muted">Reads the SAP export files and last year's BOM sheets again. Read only: SAP is never changed.</p>
      <ul class="small"><li v-for="r in runs" :key="r.id">{{ r.at.replace('T', ' ').slice(0, 16) }} by {{ r.by_user }}: {{ r.summary }}<span v-if="r.flags !== '[]'" class="up"> · flags: {{ r.flags }}</span></li></ul>
      <h3>AI use per day</h3>
      <p v-if="!usage.length" class="small muted">No AI calls yet.</p>
      <ul class="small"><li v-for="u in usage" :key="u.day">{{ u.day }}: {{ u.calls }} calls, {{ u.tokens_in }} tokens in, {{ u.tokens_out }} out, USD {{ u.cost_usd }}</li></ul>
    </section>

    <section id="audit" class="card">
      <h2>Recent account and price activity (audit trail, cannot be changed)</h2>
      <div class="table-wrap"><table class="small">
        <thead><tr><th>When (UTC)</th><th>Who</th><th>Action</th><th>What</th><th>Old</th><th>New</th><th>Reason</th></tr></thead>
        <tbody><tr v-for="a in audit" :key="a.id"><td>{{ a.at.replace('T', ' ').slice(0, 19) }}</td><td>{{ a.username }}</td><td><span class="badge">{{ a.action }}</span></td><td>{{ a.entity }} {{ a.entity_id }}</td><td>{{ a.old_value }}</td><td>{{ a.new_value }}</td><td>{{ a.reason }}</td></tr></tbody>
      </table></div>
    </section>
  </div>
</template>
