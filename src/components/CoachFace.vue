<template>
  <!-- Le visage du coach : la menthe et l'indigo du logo, avec un bandeau de sport -->
  <svg viewBox="0 0 100 100" aria-hidden="true" class="shrink-0">
    <circle cx="50" cy="50" r="46" fill="#34d399" />
    <!-- Bandeau -->
    <path d="M7.2 33A46 46 0 0 1 92.8 33Q50 21 7.2 33Z" fill="#34d399" />
    <path d="M6.4 35.5Q50 20 93.6 35.5L95.8 47Q50 31 4.2 47Z" fill="#4338ca" />
    <path d="M36 34.5h6l3.5-6 5 11 3.5-5h10" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />

    <g fill="none" stroke="#1e1b4b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <!-- Sourcils -->
      <path v-if="mood === 'focus'" d="M28 50q5-1.5 10 .5M72 50q-5-1.5-10 .5" />
      <path v-else-if="mood === 'worry'" d="M28 51l10-4M72 51l-10-4" />

      <!-- Yeux -->
      <path v-if="mood === 'cheer'" d="M27 60q6-8 12 0M61 60q6-8 12 0" />
      <g v-else class="eyes" fill="#1e1b4b" stroke="none">
        <ellipse cx="33.5" cy="59" rx="4.8" ry="6" />
        <ellipse cx="66.5" cy="59" rx="4.8" ry="6" />
        <circle cx="35.2" cy="56.8" r="1.6" fill="#fff" />
        <circle cx="68.2" cy="56.8" r="1.6" fill="#fff" />
      </g>

      <!-- Bouche -->
      <path v-if="mood === 'cheer'" d="M36 71q14 0 28 0q-2 14-14 14t-14-14z" fill="#1e1b4b" />
      <path v-else-if="mood === 'focus'" d="M39 74.5q11 7 22 0" />
      <path v-else-if="mood === 'worry'" d="M42 78q8-5 16 0" />
      <path v-else d="M38 73q12 11 24 0" />
    </g>
  </svg>
</template>

<script setup>
defineProps({
  mood: { type: String, default: 'happy' }, // happy | cheer | focus | worry
})
</script>

<style scoped>
.eyes {
  transform-box: fill-box;
  transform-origin: center;
  animation: blink 5s infinite;
}

@keyframes blink {
  0%,
  95%,
  100% {
    transform: scaleY(1);
  }
  97.5% {
    transform: scaleY(0.1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .eyes {
    animation: none;
  }
}
</style>
