<template>
  <svg viewBox="0 0 300 300" role="img" :aria-label="`${done} sur ${total}`">
    <g fill="none" stroke-width="24" stroke-linecap="round">
      <circle v-if="total === 0" cx="150" cy="150" r="122" stroke="#6d64e0" />
      <circle
        v-for="n in total"
        :key="n"
        cx="150"
        cy="150"
        r="122"
        pathLength="360"
        :stroke-dasharray="`${segment} ${360 - segment}`"
        :transform="`rotate(${-90 + gap / 2 + (n - 1) * (360 / total)} 150 150)`"
        :stroke="n <= done ? '#34d399' : '#6d64e0'"
      />
    </g>
    <path d="M75 150h22l18-34 20 74 20-62 18 44 14-22h38" fill="none" stroke="#34d399" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
    <rect x="92" y="138" width="116" height="24" fill="#fff" />
    <rect x="82" y="116" width="20" height="68" rx="6" fill="#c7d2fe" />
    <rect x="198" y="116" width="20" height="68" rx="6" fill="#c7d2fe" />
    <rect x="68" y="128" width="11" height="44" rx="4" fill="#fff" />
    <rect x="221" y="128" width="11" height="44" rx="4" fill="#fff" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

// L'anneau du logo, découpé en autant de segments que de séances
const props = defineProps({
  done: { type: Number, default: 0 },
  total: { type: Number, default: 0 }
})

const gap = computed(() => Math.min(18, 180 / Math.max(props.total, 1)))
const segment = computed(() => 360 / Math.max(props.total, 1) - gap.value)
</script>
