<script setup lang="ts">
defineProps<{ label: string, value: string | number, tone?: 'default' | 'success' | 'warning' | 'danger' | 'primary', hint?: string }>()
</script>

<template>
  <div class="stat" :class="tone ?? 'default'">
    <span class="stat-label">{{ label }}</span>
    <span class="stat-value">{{ value }}</span>
    <span v-if="hint" class="stat-hint">{{ hint }}</span>
  </div>
</template>
