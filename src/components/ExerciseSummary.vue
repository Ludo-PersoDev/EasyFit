<template>
  <ul v-if="lines.length > 0" class="space-y-1.5">
    <li v-for="(line, index) in lines" :key="index" class="flex items-baseline justify-between gap-4 leading-snug">
      <span class="min-w-0 break-words">{{ line.name }}</span>
      <span class="shrink-0 font-semibold tabular-nums">{{ line.amount }}</span>
    </li>
  </ul>
</template>

<script setup>
import { computed } from 'vue'
import { summarizeExercises } from '../lib/exerciseSummary'

const props = defineProps({
  exercises: { type: Array, default: () => [] }
})

const lines = computed(() => summarizeExercises(props.exercises))
</script>
