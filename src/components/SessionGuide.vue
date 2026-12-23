<template>
  <!-- Sorti de la carte : elle est dans un bloc coloré et repliable -->
  <Teleport to="body">
    <div class="overlay" @click.self="$emit('close')" @keydown.esc="$emit('close')">
      <div ref="sheet" role="dialog" aria-modal="true" aria-labelledby="session-guide-title" tabindex="-1" class="sheet outline-none !ring-0 text-ink">
        <button @click="$emit('close')" aria-label="Fermer" class="btn-icon absolute top-4 right-4 bg-brand-soft text-brand">
          <AppIcon name="close" />
        </button>

        <h3 id="session-guide-title" class="pr-14 text-2xl font-semibold leading-tight">Comment faire les exercices</h3>
        <p class="mt-1 pr-14 text-ink-soft break-words">{{ title }}</p>

        <p v-if="loading" class="py-10 text-center text-ink-soft">Chargement des explications...</p>

        <div v-else-if="failed" class="mt-5 space-y-3">
          <p role="alert" class="p-4 rounded-2xl bg-red-50 text-red-700">Impossible de charger les explications. Vérifie ta connexion.</p>
          <button @click="load" class="btn-soft w-full">Réessayer</button>
        </div>

        <div v-else class="mt-5 space-y-2">
          <details v-for="(item, index) in items" :key="item.name" :open="index === 0" class="guide rounded-3xl bg-brand-soft">
            <summary class="flex items-center gap-3 min-h-[56px] py-3 pl-4 pr-3 cursor-pointer list-none rounded-3xl">
              <span class="flex-1 min-w-0 font-semibold leading-snug break-words">{{ item.name }}</span>
              <AppIcon name="chevron" class="chevron text-brand transition-transform" />
            </summary>

            <div v-if="item.guide" class="px-4 pb-4 space-y-3">
              <p>{{ item.guide.start }}</p>
              <ol class="pl-5 space-y-1.5 list-decimal marker:font-semibold marker:text-brand">
                <li v-for="step in item.guide.steps" :key="step" class="pl-1">{{ step }}</li>
              </ol>
              <p class="p-3 rounded-2xl bg-white"><span class="font-semibold">Attention :</span> {{ item.guide.caution }}</p>
            </div>
            <div v-else class="px-4 pb-4 space-y-3">
              <p>Cet exercice n'a pas encore d'explication.</p>
              <a :href="videoSearch(item.name)" target="_blank" rel="noopener noreferrer" class="btn bg-white hover:bg-brand-muted text-brand">Chercher une vidéo</a>
            </div>
          </details>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import AppIcon from './AppIcon.vue'

const props = defineProps({
  title: { type: String, required: true },
  exercises: { type: Array, required: true }
})

defineEmits(['close'])

const sheet = ref(null)
const items = ref([])
const loading = ref(true)
const failed = ref(false)

// « Fractionné 1/8 », « 2/8 »… s'expliquent une seule fois
const withoutCount = (name) => name.replace(/\s+\d+(\/\d+)?(?= ·|$)/, '')

const videoSearch = (name) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} exercice`)}`

const load = async () => {
  loading.value = true
  failed.value = false
  try {
    const { fetchGuides } = await import('../lib/exerciseGuides')
    const guides = await fetchGuides(props.exercises.map((ex) => ex.exercise_name).filter(Boolean))
    const unique = new Map()
    for (const [name, guide] of guides) {
      const label = guide ? withoutCount(name) : name
      if (!unique.has(label)) unique.set(label, { name: label, guide })
    }
    items.value = [...unique.values()]
  } catch (err) {
    console.error(err)
    failed.value = true
  } finally {
    loading.value = false
  }
}

let previousFocus = null
onMounted(() => {
  previousFocus = document.activeElement
  document.body.style.overflow = 'hidden'
  nextTick(() => sheet.value?.focus())
  load()
})
onUnmounted(() => {
  document.body.style.overflow = ''
  previousFocus?.focus?.()
})
</script>

<style scoped>
.guide summary::-webkit-details-marker {
  display: none;
}

.guide[open] .chevron {
  transform: rotate(180deg);
}
</style>
