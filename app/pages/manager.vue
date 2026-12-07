<script setup lang="ts">
definePageMeta({ title: 'Item Manager' })
interface Sub { id: number, supplier: string, supplier_code: string, item_code: string, item: string, price: string, currency: string, per: number, effective_date: string, reason: string, previous_price: string | null, change_pct: string | null, flagged: number, flag_note: string | null, status: string, decision_reason: string | null, decided_by: string | null, decided_at: string | null, created_at: string }
const route = useRoute()
const all = ref<Sub[]>([])
const loading = ref(false)
const error = ref('')
const message = ref('')
const openId = ref<number | null>(null)
const note = ref('')

const status = computed(() => String(route.query.status || 'dashboard'))
const titles: Record<string, string> = { dashboard: 'Overview', pending: 'Pending submissions', approved: 'Approved submissions', rejected: 'Rejected submissions', all: 'Price history (all submissions)' }
const list = computed(() => status.value === 'dashboard' || status.value === 'all' ? all.value : all.value.filter(s => s.status === status.value))
const pending = computed(() => all.value.filter(s => s.status === 'pending'))
const flagged = computed(() => pending.value.filter(s => s.flagged))
const count = (st: string) => all.value.filter(s => s.status === st).length
const opened = computed(() => all.value.find(s => s.id === openId.value) ?? null)

async function load() {
  loading.value = true
  error.value = ''
  try { all.value = await api<Sub[]>('/api/manager/submissions', { query: { status: 'all' } }) }
  catch (e) { error.value = apiError(e) }
  finally { loading.value = false }
}
onMounted(load)

function review(s: Sub) {
  openId.value = s.id
  note.value = ''
  message.value = ''
  nextTick(() => document.getElementById('review')?.scrollIntoView({ behavior: 'smooth' }))
}

async function decide(decision: 'approve' | 'reject') {
  const s = opened.value
  if (!s) return
  error.value = ''
  if (decision === 'reject' && note.value.trim().length < 5) { error.value = 'Write the reason for the rejection (at least 5 characters).'; return }
  try {
    await api(`/api/manager/submissions/${s.id}`, { method: 'POST', body: { decision, reason: note.value.trim() } })
    message.value = `Submission ${s.id} ${decision === 'approve' ? 'approved' : 'rejected'}.`
    openId.value = null
    await load()
  }
  catch (e) { error.value = apiError(e) }
}
const pct = (v: string | null) => (v === null ? '–' : (Number(v) > 0 ? '+' : '') + v + '%')
</script>

<template>
  <div>
    <p class="page-intro">Review the prices suppliers submit, approve or reject them with a reason, and export approved prices for SAP.</p>
    <div class="stats">
      <StatCard label="Total submissions" :value="all.length" tone="primary" />
      <StatCard label="Pending review" :value="count('pending')" tone="warning" />
      <StatCard label="Approved" :value="count('approved')" tone="success" />
      <StatCard label="Rejected" :value="count('rejected')" tone="danger" />
      <StatCard label="Flagged changes" :value="flagged.length" tone="danger" hint="pending, above the limit" />
    </div>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="message" class="ok" role="status">{{ message }}</p>

    <section v-if="opened" id="review" class="card" aria-labelledby="rev-h">
      <div class="card-head">
        <h2 id="rev-h">Review submission {{ opened.id }}</h2>
        <StatusBadge :status="opened.status" />
      </div>
      <p v-if="opened.flagged" class="warn"><strong>Unusual change:</strong> {{ opened.flag_note }}. Check the supplier's quotation before approving.</p>
      <div class="grid">
        <dl class="facts">
          <dt>Supplier</dt><dd>{{ opened.supplier }} ({{ opened.supplier_code }})</dd>
          <dt>Item</dt><dd>{{ opened.item_code }} {{ opened.item }}</dd>
          <dt>Previous price</dt><dd>{{ opened.previous_price ?? 'no price' }}</dd>
          <dt>Submitted price</dt><dd><strong>{{ opened.price }} {{ opened.currency }} per {{ opened.per }}</strong></dd>
          <dt>Change</dt><dd :class="Number(opened.change_pct) > 0 ? 'up' : 'down'">{{ pct(opened.change_pct) }}</dd>
          <dt>Effective date</dt><dd>{{ opened.effective_date }}</dd>
          <dt>Submitted</dt><dd>{{ opened.created_at.slice(0, 16).replace('T', ' ') }} UTC</dd>
        </dl>
        <div>
          <div class="small muted">Supplier's original reason</div>
          <p class="quote">{{ opened.reason }}</p>
          <p v-if="opened.decision_reason" class="small">Decision note by {{ opened.decided_by }}: {{ opened.decision_reason }}</p>
        </div>
      </div>
      <div v-if="opened.status === 'pending'">
        <label for="note">Your note (required to reject)</label>
        <input id="note" v-model="note" maxlength="500" placeholder="For example: matches the signed quotation">
        <p class="row" style="margin-top: .8rem">
          <button type="button" @click="decide('approve')">Approve submission</button>
          <button type="button" class="danger" @click="decide('reject')">Reject submission</button>
          <button type="button" class="ghost" @click="openId = null">Close</button>
        </p>
        <p class="help">Only you decide. The AI never approves prices.</p>
      </div>
      <p v-else><button type="button" class="ghost" @click="openId = null">Close</button></p>
    </section>

    <section v-if="status === 'dashboard' && flagged.length" class="card">
      <h2>Price changes requiring attention</h2>
      <ul>
        <li v-for="s in flagged" :key="s.id"><a href="#review" @click.prevent="review(s)">Submission {{ s.id }}</a>: {{ s.supplier }}, {{ s.item_code }} {{ s.item }} – {{ s.flag_note }}</li>
      </ul>
    </section>

    <section class="card">
      <div class="card-head">
        <h2>{{ titles[status] ?? 'Submissions' }}</h2>
        <a class="button ghost" href="/api/manager/export" download>Download approved prices for SAP (CSV)</a>
      </div>
      <p v-if="loading" class="loading" role="status">Loading…</p>
      <p v-else-if="!list.length" class="empty">Nothing here.</p>
      <div v-else class="table-wrap"><table>
        <thead><tr><th>No.</th><th>Supplier</th><th>Item</th><th class="num">Previous price</th><th class="num">New price</th><th class="num">Change</th><th>Effective</th><th>Submitted</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          <tr v-for="s in list" :key="s.id">
            <td>{{ s.id }}</td><td>{{ s.supplier }}</td><td>{{ s.item_code }} {{ s.item }}</td>
            <td class="num">{{ s.previous_price ?? '–' }}</td>
            <td class="num"><strong>{{ s.price }} {{ s.currency }}</strong> / {{ s.per }}</td>
            <td class="num" :class="Number(s.change_pct) > 0 ? 'up' : 'down'">{{ pct(s.change_pct) }} <span v-if="s.flagged" class="badge danger">check</span></td>
            <td>{{ s.effective_date }}</td><td class="small">{{ s.created_at.slice(0, 10) }}</td>
            <td><StatusBadge :status="s.status" /></td>
            <td><button type="button" class="ghost" @click="review(s)">{{ s.status === 'pending' ? 'Review' : 'View' }}</button></td>
          </tr>
        </tbody>
      </table></div>
    </section>
  </div>
</template>
