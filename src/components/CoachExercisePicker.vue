<template>
  <div class="space-y-3">
    <div class="relative">
      <AppIcon name="search" class="absolute left-4 top-1/2 -translate-y-1/2 text-ink-soft pointer-events-none" />
      <input v-model="query" type="search" aria-label="Rechercher un exercice" placeholder="Rechercher un exercice" class="field !pl-12" />
    </div>

    <p v-if="!query.trim() && own.length > 0" class="label">Tes exercices</p>
    <div v-if="results.length > 0" class="flex flex-wrap gap-2 max-h-72 overflow-y-auto">
      <button v-for="name in results" :key="name" type="button" @click="emit('select', name)" class="btn-soft !px-4 text-left">
        {{ name }}
      </button>
    </div>
    <p v-else class="text-ink-soft">{{ query.trim() ? 'Aucun exercice trouvé.' : `Tape le nom d'un exercice pour le trouver.` }}</p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { strip } from '../lib/coach/equipment'

const props = defineProps({
  own: { type: Array, required: true }, // noms des exercices déjà utilisés
  catalog: { type: Array, required: true }, // noms du catalogue
})
const emit = defineEmits(['select'])

const MAX_RESULTS = 20
const query = ref('')

const results = computed(() => {
  const words = strip(query.value).split(/\s+/).filter(Boolean)
  if (words.length === 0) return props.own
  const names = [...new Set([...props.own, ...props.catalog])]
  return names.filter((name) => words.every((word) => strip(name).includes(word))).slice(0, MAX_RESULTS)
})
</script>
