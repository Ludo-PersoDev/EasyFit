<template>
  <!-- Explication dépliée sur place : pendant la séance, les minuteurs restent visibles -->
  <div class="p-4 rounded-3xl bg-white">
    <p v-if="loading" class="text-ink-soft">Chargement de l'explication...</p>
    <div v-else-if="failed" class="space-y-3">
      <p role="alert">Impossible de charger l'explication. Vérifie ta connexion.</p>
      <button @click="load" class="btn-soft w-full">Réessayer</button>
    </div>
    <GuideText v-else :name="name" :guide="guide" on-white />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import GuideText from './GuideText.vue'

const props = defineProps({
  name: { type: String, required: true }
})

const guide = ref(null)
const loading = ref(true)
const failed = ref(false)

const load = async () => {
  loading.value = true
  failed.value = false
  try {
    const { fetchGuides } = await import('../lib/exerciseGuides')
    guide.value = (await fetchGuides([props.name])).get(props.name)
  } catch (err) {
    console.error(err)
    failed.value = true
  } finally {
    loading.value = false
  }
}
load()
</script>
