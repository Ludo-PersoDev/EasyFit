<template>
  <div class="space-y-3">
    <template v-if="guide">
      <p>{{ guide.start }}</p>
      <ol class="pl-5 space-y-1.5 list-decimal marker:font-semibold marker:text-brand">
        <li v-for="step in guide.steps" :key="step" class="pl-1">{{ step }}</li>
      </ol>
      <p class="p-3 rounded-2xl" :class="onWhite ? 'bg-brand-soft' : 'bg-white'"><span class="font-semibold">Attention :</span> {{ guide.caution }}</p>
    </template>
    <template v-else>
      <p>Cet exercice n'a pas encore d'explication.</p>
      <a :href="videoSearch" target="_blank" rel="noopener noreferrer" class="btn hover:bg-brand-muted text-brand" :class="onWhite ? 'bg-brand-soft' : 'bg-white'">Chercher une vidéo</a>
    </template>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  name: { type: String, required: true },
  // { start, steps, caution }, ou null si l'exercice n'a pas d'explication
  guide: { type: Object, default: null },
  onWhite: { type: Boolean, default: false }
})

const videoSearch = computed(() => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${props.name} exercice`)}`)
</script>
