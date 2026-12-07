<script setup lang="ts">
definePageMeta({ title: 'Procurement' })
interface Supplier { supplier_name: string, sap_price: string, new_price: string | null, submission_id: number | null, effective_date: string | null, reason: string | null, effect: string }
interface Item { item: string, description: string, qty: string, old_cost: string | null, sap_cost: string, recost: string, delta_vs_old: string, delta_vs_sap: string, share_pct: string, status: string, suppliers: Supplier[], not_in_old_bom: boolean, unknown_to_sap: boolean }
interface Result { product: string, description: string, costing_date: string, as_of: string, old_total: string, sap_total: string, recost_total: string, change_vs_old: string, change_vs_sap: string, change_pct: string | null, items: Item[], ai: { status: string, text: string, note: string, seconds: number }, pending: { id: number, item_code: string, supplier: string, price: string, currency: string, per: number, effective_date: string, reason: string }[] }

const products = ref<{ id: string, description: string, has_old_bom: number }[]>([])
const product = ref('')
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur' }).format(new Date())
const asOf = ref(today)
const useAi = ref(true)
const result = ref<Result | null>(null)
const busy = ref(false)
const error = ref('')
const seconds = ref('')

onMounted(async () => {
  try { products.value = await api('/api/procurement/products') }
  catch (e) { error.value = apiError(e) }
})

async function run() {
  error.value = ''
  if (!product.value) { error.value = 'Choose a product.'; return }
  busy.value = true
  const t0 = performance.now()
  try {
    result.value = await api<Result>('/api/procurement/explain', { method: 'POST', body: { product: product.value, as_of: asOf.value, use_ai: useAi.value } })
    seconds.value = ((performance.now() - t0) / 1000).toFixed(1)
  }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
const changed = computed(() => result.value?.items.filter(i => i.status !== 'same') ?? [])
const ups = computed(() => changed.value.filter(i => Number(i.delta_vs_old) > 0))
const downs = computed(() => changed.value.filter(i => Number(i.delta_vs_old) < 0))
const explained = (i: Item) => i.suppliers.some(s => s.submission_id)
const unexplained = computed(() => changed.value.filter(i => !explained(i)))
const reasons = computed(() => changed.value.flatMap(i => i.suppliers.filter(s => s.submission_id).map(s => ({ ...s, item: i.item, description: i.description }))))
const sign = (v: string) => (Number(v) > 0 ? '+' : '') + v
</script>

<template>
  <div>
    <p class="page-intro">Choose a finished product to see its cost re-calculated with the approved supplier prices, compared with SAP today and last year's BOM, and why it changed.</p>
    <div class="stats">
      <StatCard label="Products available" :value="products.length" tone="primary" />
      <StatCard label="Items changed" :value="result ? changed.length : '–'" />
      <StatCard label="Items up" :value="result ? ups.length : '–'" tone="danger" />
      <StatCard label="Items down" :value="result ? downs.length : '–'" tone="success" />
    </div>

    <section id="analysis" class="card">
      <h2>Product analysis</h2>
      <form class="row" style="align-items: end" novalidate @submit.prevent="run">
        <div style="flex: 2 1 260px">
          <label for="prod">Finished product <span class="req">*</span></label>
          <select id="prod" v-model="product">
            <option value="">Choose a product…</option>
            <option v-for="p in products" :key="p.id" :value="p.id">{{ p.id }} {{ p.description }}{{ p.has_old_bom ? '' : ' (no old BOM)' }}</option>
          </select>
        </div>
        <div style="flex: 1 1 160px">
          <label for="asof">Approved prices in effect on</label>
          <input id="asof" v-model="asOf" type="date">
        </div>
        <label style="flex: 0 0 auto; font-weight: 500; display: flex; gap: .4rem; align-items: center"><input v-model="useAi" type="checkbox" style="width: auto; min-height: 0"> AI summary</label>
        <button type="submit" :disabled="busy">{{ busy ? 'Analysing…' : 'Analyse product' }}</button>
      </form>
      <p v-if="busy" class="loading" role="status">Re-costing the product{{ useAi ? ' and asking the AI (up to 30 seconds)' : '' }}…</p>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <p v-if="!products.length && !error" class="empty">No products yet. The administrator must run the import.</p>

      <template v-if="result">
        <h3 style="margin-top: 1.2rem">{{ result.product }} {{ result.description }}</h3>
        <p class="small muted">SAP costing date {{ result.costing_date }} · approved prices in effect on {{ result.as_of }} · answered in {{ seconds }} s · all amounts MYR per product</p>
        <div class="stats" style="margin-top: .6rem">
          <StatCard label="Previous year BOM cost" :value="result.old_total" />
          <StatCard label="Current SAP BOM cost" :value="result.sap_total" />
          <StatCard label="Re-costed with approved prices" :value="result.recost_total" tone="primary" />
          <StatCard label="Difference vs last year" :value="sign(result.change_vs_old)" :tone="Number(result.change_vs_old) > 0 ? 'danger' : 'success'" :hint="`${result.change_pct ?? '–'}% · ${sign(result.change_vs_sap)} vs SAP today`" />
        </div>
      </template>
    </section>

    <template v-if="result">
      <section id="ai" class="card">
        <div class="card-head">
          <h2>AI price explanation</h2>
          <span class="badge" :class="result.ai.status === 'ok' ? 'success' : 'warning'">{{ result.ai.status === 'ok' ? 'AI, checked against the submissions' : 'Without AI' }}</span>
        </div>
        <p v-if="result.ai.note" class="small muted">{{ result.ai.note }}</p>
        <p v-if="result.ai.status === 'ok'" style="white-space: pre-line">{{ result.ai.text }}</p>
        <pre v-else-if="result.ai.text" style="white-space: pre-wrap; font-family: inherit; margin: 0">{{ result.ai.text }}</pre>
        <p class="help">Each [S…] is a submission number. The AI only groups the suppliers' own reasons; check them below.</p>

        <div class="grid" style="margin-top: .8rem">
          <div>
            <h3 class="up">Items with increased cost ({{ ups.length }})</h3>
            <ul class="small"><li v-for="i in ups" :key="i.item">{{ i.item }} {{ i.description }}: {{ sign(i.delta_vs_old) }}</li></ul>
          </div>
          <div>
            <h3 class="down">Items with decreased cost ({{ downs.length }})</h3>
            <ul class="small"><li v-for="i in downs" :key="i.item">{{ i.item }} {{ i.description }}: {{ sign(i.delta_vs_old) }}</li></ul>
            <p v-if="!downs.length" class="small muted">None.</p>
          </div>
          <div>
            <h3>Unexplained cost changes ({{ unexplained.length }})</h3>
            <ul class="small"><li v-for="i in unexplained" :key="i.item">{{ i.item }} {{ i.description }}: No reason recorded.</li></ul>
            <p v-if="!unexplained.length" class="small muted">None.</p>
          </div>
        </div>

        <h3 style="margin-top: .8rem">Original supplier reasons</h3>
        <p v-if="!reasons.length" class="empty">No reason recorded. No approved submission is in effect for the changed items on this date.</p>
        <div v-else class="table-wrap"><table>
          <thead><tr><th>Submission</th><th>Item</th><th>Supplier</th><th>Effective</th><th class="num">New price</th><th class="num">Effect</th><th>Supplier's own words</th></tr></thead>
          <tbody><tr v-for="r in reasons" :key="r.submission_id!">
            <td>S{{ r.submission_id }}</td><td>{{ r.item }} {{ r.description }}</td><td>{{ r.supplier_name }}</td><td>{{ r.effective_date }}</td>
            <td class="num">{{ r.new_price }}<div class="small muted">SAP {{ r.sap_price }}</div></td>
            <td class="num" :class="Number(r.effect) > 0 ? 'up' : 'down'">{{ sign(r.effect) }}</td><td><q>{{ r.reason }}</q></td>
          </tr></tbody>
        </table></div>
      </section>

      <section id="bom" class="card">
        <h2>BOM comparison ({{ changed.length }} items changed)</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Item</th><th>Suppliers</th><th class="num">Previous year</th><th class="num">SAP today</th><th class="num">Re-costed</th><th class="num">Difference</th><th class="num">Share of change</th><th>Direction</th></tr></thead>
          <tbody>
            <tr v-for="i in changed" :key="i.item">
              <td><strong>{{ i.item }}</strong> {{ i.description }}<div v-if="i.unknown_to_sap" class="small up">no SAP price</div></td>
              <td class="small">{{ i.suppliers.map(s => s.supplier_name).join(', ') || '–' }}</td>
              <td class="num">{{ i.old_cost ?? '–' }}</td><td class="num">{{ i.sap_cost }}</td><td class="num">{{ i.recost }}</td>
              <td class="num" :class="Number(i.delta_vs_old) > 0 ? 'up' : 'down'">{{ sign(i.delta_vs_old) }}</td>
              <td class="num">{{ i.share_pct }}%</td>
              <td><StatusBadge :status="i.status" /></td>
            </tr>
          </tbody>
        </table></div>
      </section>

      <section v-if="result.pending.length" class="card">
        <h2>Waiting for approval (not in the figures above)</h2>
        <ul class="small">
          <li v-for="p in result.pending" :key="p.id">S{{ p.id }} · {{ p.supplier }} · {{ p.item_code }} · {{ p.price }} {{ p.currency }} / {{ p.per }} from {{ p.effective_date }}: <q>{{ p.reason }}</q></li>
        </ul>
      </section>
    </template>
  </div>
</template>
