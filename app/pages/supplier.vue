<script setup lang="ts">
definePageMeta({ title: 'Supplier Dashboard' })
interface Item { code: string, description: string, current: { price: string, currency: string, per: string, from: string } | null }
interface Sub { id: number, item_code: string, item: string, price: string, currency: string, per: number, effective_date: string, reason: string, status: string, decision_reason: string | null, created_at: string, change_pct: string | null, flagged: number }

const items = ref<Item[]>([])
const history = ref<Sub[]>([])
const loading = ref(true)
const loadError = ref('')
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date())
const form = reactive({ item_code: '', price: '', currency: 'MYR', per: 1, effective_date: today, reason: '' })
const errors = reactive<Record<string, string>>({})
const message = ref('')
const error = ref('')
const busy = ref(false)
const filter = ref('all')
const tabName: Record<string, string> = { all: 'All', pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }

const selected = computed(() => items.value.find(i => i.code === form.item_code))
watch(selected, (s) => { if (s?.current) { form.currency = s.current.currency; form.per = Number(s.current.per) || 1 } })
const count = (st: string) => history.value.filter(h => h.status === st).length
const shown = computed(() => history.value.filter(h => filter.value === 'all' || h.status === filter.value))

async function load() {
  loading.value = true
  try {
    ;[items.value, history.value] = await Promise.all([api<Item[]>('/api/supplier/items'), api<Sub[]>('/api/supplier/submissions')])
    loadError.value = ''
  }
  catch (e) { loadError.value = apiError(e) }
  finally { loading.value = false }
}
onMounted(load)

function check(): boolean {
  for (const k of Object.keys(errors)) errors[k] = ''
  if (!form.item_code) errors.item_code = 'Choose an item.'
  if (!/^\d{1,9}(\.\d{1,4})?$/.test(form.price.trim()) || Number(form.price) <= 0) errors.price = 'Enter a price above 0 with at most 4 decimals, for example 12.50.'
  if (!/^[A-Z]{3}$/.test(form.currency)) errors.currency = 'Choose a currency.'
  if (![1, 100, 1000].includes(Number(form.per))) errors.per = 'Choose 1, 100 or 1000.'
  if (!form.effective_date || form.effective_date < today) errors.effective_date = 'The date cannot be in the past.'
  if (form.reason.trim().length < 5) errors.reason = 'Give the reason for the change (at least 5 characters).'
  return !Object.values(errors).some(Boolean)
}

async function submit() {
  message.value = ''
  error.value = ''
  if (!check()) return
  busy.value = true
  try {
    const r = await api<{ id: number, flagged: boolean, flag_note: string | null }>('/api/supplier/submissions', { method: 'POST', body: { ...form, per: Number(form.per) } })
    message.value = `Submitted (number ${r.id}). The item manager will review it.` + (r.flagged ? ` Note: ${r.flag_note}; the item manager will check it closely.` : '')
    form.price = ''
    form.reason = ''
    await load()
  }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div>
    <p class="page-intro">Submit your new prices with the reason for each change, and follow the decision on each submission.</p>
    <div class="stats">
      <StatCard label="Total submissions" :value="history.length" tone="primary" />
      <StatCard label="Pending" :value="count('pending')" tone="warning" />
      <StatCard label="Approved" :value="count('approved')" tone="success" />
      <StatCard label="Rejected" :value="count('rejected')" tone="danger" />
    </div>

    <section id="new" class="card" aria-labelledby="new-h">
      <h2 id="new-h">Submit new price</h2>
      <p v-if="loading" class="loading" role="status">Loading your items…</p>
      <p v-else-if="loadError" class="err" role="alert">{{ loadError }}</p>
      <form v-else novalidate @submit.prevent="submit">
        <label for="item">Item <span class="req">*</span></label>
        <select id="item" v-model="form.item_code" :aria-invalid="!!errors.item_code" aria-describedby="item-err">
          <option value="">Choose one of your items…</option>
          <option v-for="i in items" :key="i.code" :value="i.code">{{ i.code }} {{ i.description }}</option>
        </select>
        <p v-if="errors.item_code" id="item-err" class="field-err">{{ errors.item_code }}</p>
        <p v-if="selected?.current" class="help">Current price: <strong>{{ selected.current.price }} {{ selected.current.currency }}</strong> per {{ selected.current.per }} ({{ selected.current.from }})</p>
        <div class="grid">
          <div>
            <label for="price">New price <span class="req">*</span></label>
            <input id="price" v-model="form.price" inputmode="decimal" placeholder="12.50" :aria-invalid="!!errors.price" aria-describedby="price-err">
            <p v-if="errors.price" id="price-err" class="field-err">{{ errors.price }}</p>
          </div>
          <div>
            <label for="cur">Currency <span class="req">*</span></label>
            <select id="cur" v-model="form.currency"><option v-for="c in ['MYR', 'USD', 'EUR', 'CNY']" :key="c">{{ c }}</option></select>
          </div>
          <div>
            <label for="per">Price per <span class="req">*</span></label>
            <select id="per" v-model.number="form.per"><option :value="1">1 unit</option><option :value="100">100 units</option><option :value="1000">1000 units</option></select>
          </div>
          <div>
            <label for="eff">Effective date <span class="req">*</span></label>
            <input id="eff" v-model="form.effective_date" type="date" :min="today" :aria-invalid="!!errors.effective_date" aria-describedby="eff-err">
            <p v-if="errors.effective_date" id="eff-err" class="field-err">{{ errors.effective_date }}</p>
          </div>
        </div>
        <label for="reason">Reason for price change <span class="req">*</span></label>
        <textarea
          id="reason" v-model="form.reason" maxlength="500" :aria-invalid="!!errors.reason" aria-describedby="reason-help reason-err"
          placeholder="For example: aluminium ingot price up 8% since June"
        />
        <p id="reason-help" class="help">Please explain why your price has changed, for example material cost, transportation cost or production cost. Procurement shows your words to customers.</p>
        <p v-if="errors.reason" id="reason-err" class="field-err">{{ errors.reason }}</p>
        <p v-if="error" class="err" role="alert">{{ error }}</p>
        <p v-if="message" class="ok" role="status">{{ message }}</p>
        <button type="submit" :disabled="busy">{{ busy ? 'Submitting…' : 'Submit price' }}</button>
      </form>
    </section>

    <section id="history" class="card" aria-labelledby="hist-h">
      <h2 id="hist-h">My submissions</h2>
      <div class="tabs" role="tablist">
        <button v-for="f in ['all', 'pending', 'approved', 'rejected']" :key="f" type="button" role="tab" :aria-selected="filter === f" :class="{ on: filter === f }" @click="filter = f">
          {{ tabName[f] }}
        </button>
      </div>
      <p v-if="!loading && !shown.length" class="empty">No submissions here yet.</p>
      <div v-else class="table-wrap">
        <table>
          <thead><tr><th>No.</th><th>Item</th><th class="num">Submitted price</th><th>Currency</th><th>Effective</th><th>Submitted</th><th>Reason</th><th>Status</th></tr></thead>
          <tbody>
            <tr v-for="s in shown" :key="s.id">
              <td>{{ s.id }}</td><td>{{ s.item_code }} {{ s.item }}</td>
              <td class="num">{{ s.price }} / {{ s.per }}</td><td>{{ s.currency }}</td><td>{{ s.effective_date }}</td>
              <td class="small">{{ s.created_at.slice(0, 10) }}</td>
              <td>{{ s.reason }}</td>
              <td><StatusBadge :status="s.status" /><div v-if="s.decision_reason" class="small muted">{{ s.decision_reason }}</div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>
