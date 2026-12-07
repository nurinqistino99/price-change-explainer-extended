<script setup lang="ts">
const user = useUser()
await navigateTo(homeFor(user.value?.role))
</script>

<template>
  <p class="loading">Loading Novaria Insight…</p>
</template>
