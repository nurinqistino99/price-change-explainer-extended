<script setup lang="ts">
import type { User } from '~/composables/useApi'

definePageMeta({ layout: 'auth' })
const username = ref('')
const password = ref('')
const show = ref(false)
const error = ref('')
const busy = ref(false)
const user = useUser()

onMounted(async () => {
  const s = await api<{ needs_setup: boolean }>('/api/setup').catch(() => ({ needs_setup: false }))
  if (s.needs_setup) await navigateTo('/setup')
  else if (user.value) await navigateTo(homeFor(user.value.role))
})

async function submit() {
  error.value = ''
  if (!username.value.trim() || !password.value) { error.value = 'Enter your username and password.'; return }
  busy.value = true
  try {
    const r = await api<{ user: User }>('/api/auth/login', { method: 'POST', body: { username: username.value, password: password.value } })
    user.value = r.user
    password.value = ''
    await navigateTo(homeFor(r.user.role))
  }
  catch (e) { error.value = apiError(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="auth-box">
    <AppLogo />
    <h1>Welcome Back</h1>
    <p class="muted">Sign in to manage your supplier pricing activities.</p>
    <form novalidate @submit.prevent="submit">
      <label for="username">Username</label>
      <input id="username" v-model="username" autocomplete="username" placeholder="for example: sinar" required>
      <label for="password">Password</label>
      <div class="pw">
        <input id="password" v-model="password" :type="show ? 'text' : 'password'" autocomplete="current-password" required>
        <button type="button" :aria-pressed="show" @click="show = !show">{{ show ? 'Hide' : 'Show' }}</button>
      </div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button type="submit" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
    </form>
    <p class="small muted" style="margin-top: 1.2rem">Accounts are created by the administrator. Forgotten password or locked account? Ask the administrator.</p>
  </div>
</template>
