<template>
  <dl class="grid grid-cols-2 sm:grid-cols-4 gap-2">
    <div v-for="stat in stats" :key="stat.label" class="p-3 rounded-2xl bg-white text-ink">
      <dt class="text-sm text-ink-soft">{{ stat.label }}</dt>
      <dd class="font-semibold">{{ stat.value }}</dd>
    </div>
  </dl>
</template>

<script setup>
defineProps({
  stats: { type: Array, required: true }
})
</script>
