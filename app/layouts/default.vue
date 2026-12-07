<script setup lang="ts">
const user = useUser()
const route = useRoute()
const open = ref(false)
watch(() => route.fullPath, () => { open.value = false })

const roleName: Record<string, string> = { supplier: 'Supplier', item_manager: 'Item Manager', procurement: 'Procurement', admin: 'Administrator' }
// icon paths (24x24, stroke)
const I = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  users: 'M16 19v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 19v-1a4 4 0 0 0-3-3.9M16 2.1a4 4 0 0 1 0 7.8',
  plus: 'M12 5v14M5 12h14',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  clock: 'M12 7v5l3 3M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z',
  check: 'M20 6L9 17l-5-5',
  x: 'M18 6L6 18M6 6l12 12',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
  chart: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  layers: 'M12 2l10 5-10 5L2 7l10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
  spark: 'M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3z',
  shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  db: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
}
type Link = { to: string, label: string, icon: string, external?: boolean }
const menus: Record<string, Link[]> = {
  admin: [
    { to: '/admin', label: 'Dashboard', icon: I.home },
    { to: '/admin#create', label: 'Create Account', icon: I.plus },
    { to: '/admin#accounts', label: 'Account List', icon: I.users },
    { to: '/admin#import', label: 'Legacy Data Import', icon: I.db },
    { to: '/admin#audit', label: 'Audit Trail', icon: I.shield },
  ],
  item_manager: [
    { to: '/manager', label: 'Dashboard', icon: I.home },
    { to: '/manager?status=pending', label: 'Pending Submissions', icon: I.clock },
    { to: '/manager?status=approved', label: 'Approved Submissions', icon: I.check },
    { to: '/manager?status=rejected', label: 'Rejected Submissions', icon: I.x },
    { to: '/manager?status=all', label: 'Price History', icon: I.history },
    { to: '/api/manager/export', label: 'SAP Export', icon: I.download, external: true },
    { to: '/procurement', label: 'Product Analysis', icon: I.chart },
  ],
  supplier: [
    { to: '/supplier', label: 'Dashboard', icon: I.home },
    { to: '/supplier#new', label: 'Submit New Price', icon: I.plus },
    { to: '/supplier#history', label: 'My Submissions', icon: I.history },
  ],
  procurement: [
    { to: '/procurement', label: 'Dashboard', icon: I.home },
    { to: '/procurement#analysis', label: 'Product Analysis', icon: I.chart },
    { to: '/procurement#bom', label: 'BOM Comparison', icon: I.layers },
    { to: '/procurement#ai', label: 'AI Price Explanation', icon: I.spark },
  ],
}
const links = computed(() => menus[user.value?.role ?? ''] ?? [])
const isActive = (to: string) => route.fullPath === to || (to === route.path && !route.hash && !Object.keys(route.query).length)
const title = computed(() => (route.meta.title as string) || 'Novaria Insight')
const initials = computed(() => (user.value?.display_name ?? '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())

async function signOut() {
  await api('/api/auth/logout', { method: 'POST' }).catch(() => {})
  user.value = null
  await navigateTo('/login')
}
</script>

<template>
  <div class="shell">
    <a class="skip" href="#main">Skip to content</a>
    <aside class="sidebar" :class="{ open }" aria-label="Main navigation">
      <AppLogo light />
      <nav class="side-nav">
        <span class="side-label">{{ roleName[user?.role ?? ''] ?? '' }}</span>
        <template v-for="l in links" :key="l.to">
          <a v-if="l.external" :href="l.to" download>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="l.icon" /></svg>{{ l.label }}
          </a>
          <NuxtLink v-else :to="l.to" :class="{ active: isActive(l.to) }" :aria-current="isActive(l.to) ? 'page' : undefined">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="l.icon" /></svg>{{ l.label }}
          </NuxtLink>
        </template>
      </nav>
      <div v-if="user" class="side-user">
        <span class="avatar" aria-hidden="true">{{ initials }}</span>
        <span class="who"><strong>{{ user.display_name }}</strong>{{ roleName[user.role] }}</span>
        <button type="button" @click="signOut">Sign out</button>
      </div>
    </aside>
    <div>
      <header class="topbar">
        <div class="row">
          <button class="menu-btn" type="button" aria-label="Open menu" @click="open = !open">☰</button>
          <div>
            <div class="crumb">Novaria Insight / {{ roleName[user?.role ?? ''] ?? '' }}</div>
            <h1>{{ title }}</h1>
          </div>
        </div>
        <span v-if="user" class="role-pill">{{ user.display_name }} · {{ roleName[user.role] }}</span>
      </header>
      <main id="main" class="content">
        <slot />
      </main>
    </div>
  </div>
</template>
