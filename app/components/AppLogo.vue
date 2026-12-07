<script setup lang="ts">
defineProps<{ size?: number, light?: boolean }>()
</script>

<template>
  <span class="logo" :class="{ light }">
    <svg :width="size ?? 32" :height="size ?? 32" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0F766E" />
      <polyline points="7,22 13,15 18,19 25,9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="25" cy="9" r="2.4" fill="#fff" />
      <circle cx="13" cy="15" r="1.8" fill="#fff" />
    </svg>
    <span class="logo-text">
      <strong>Novaria Insight</strong>
      <small>Supplier &amp; Cost Intelligence</small>
    </span>
  </span>
</template>
