<script setup lang="ts">
const props = defineProps<{ status: string }>()
const label: Record<string, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', active: 'Active', disabled: 'Disabled', UP: 'Increase', DOWN: 'Decrease', NEW: 'New item', same: 'No change' }
const tone: Record<string, string> = { pending: 'warning', approved: 'success', rejected: 'danger', active: 'success', disabled: 'muted', UP: 'danger', DOWN: 'success', NEW: 'primary', same: 'muted' }
</script>

<template>
  <span class="badge" :class="tone[props.status] ?? 'muted'">{{ label[props.status] ?? props.status }}</span>
</template>
