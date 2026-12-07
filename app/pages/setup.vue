<script setup lang="ts">
// First run only: create the first administrator. The server refuses this once an administrator exists.
definePageMeta({ layout: 'auth' })
const form = reactive({ username: '', display_name: '', password: '', confirm: '' })
const error = ref('')
const done = ref(false)
onMounted(async () => {
  const s = await api<{ needs_setup: boolean }>('/api/setup').catch(() => ({ needs_setup: false }))
  if (!s.needs_setup) await navigateTo('/login')
})
async function submit() {
  error.value = ''
  if (!/^[a-zA-Z0-9._-]{3,64}$/.test(form.username)) { error.value = 'Username: 3-64 letters, digits, dot, dash or underscore (no spaces).'; return }
  if (form.password !== form.confirm) { error.value = 'The two passwords are not the same.'; return }
  if (form.password.length < 12) { error.value = 'Password must have at least 12 characters.'; return }
  try {
    await api('/api/setup', { method: 'POST', body: { username: form.username, display_name: form.display_name, password: form.password } })
    done.value = true
  }
  catch (e) { error.value = apiError(e) }
}
</script>

<template>
  <div class="auth-box">
    <AppLogo />
    <h1>First start</h1>
    <p class="muted">Create the administrator account. It can then create every other account.</p>
    <div v-if="done" class="ok" role="status">
      Administrator created. <NuxtLink to="/login">Sign in</NuxtLink> with the username <strong>{{ form.username }}</strong>.
    </div>
    <form v-else novalidate @submit.prevent="submit">
      <label for="su">Username <span class="req">*</span></label><input id="su" v-model="form.username" autocomplete="username" placeholder="for example: admin">
      <p class="help">Used to sign in. Letters, digits, dot, dash or underscore; no spaces.</p>
      <label for="sn">Full name <span class="req">*</span></label><input id="sn" v-model="form.display_name" autocomplete="name">
      <label for="sp">Password <span class="req">*</span></label>
      <input id="sp" v-model="form.password" type="password" autocomplete="new-password">
      <p class="help">At least 12 characters, with upper and lower case letters and a digit.</p>
      <label for="sc">Password again <span class="req">*</span></label><input id="sc" v-model="form.confirm" type="password" autocomplete="new-password">
      <p v-if="error" class="err" role="alert">{{ error }}</p>
      <button type="submit">Create administrator</button>
    </form>
  </div>
</template>
