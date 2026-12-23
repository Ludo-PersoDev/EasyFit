<template>
  <!-- Au-dessus de la barre d'onglets, sous les fenêtres ouvertes (z-50) -->
  <button
    v-if="!isTipShown"
    @click="open"
    aria-label="Parler à mon coach"
    title="Mon coach"
    class="fixed z-30 right-4 bottom-[calc(84px+env(safe-area-inset-bottom))] sm:right-8 sm:bottom-6 w-16 h-16 p-1 rounded-full bg-white border-2 border-brand-muted transition active:scale-95"
  >
    <CoachFace class="w-full h-full" />
  </button>

  <div v-if="isOpen" class="overlay" @click.self="close" @keydown.esc="close">
    <div ref="sheet" role="dialog" aria-modal="true" aria-labelledby="coach-title" tabindex="-1" class="sheet !p-0 flex flex-col !overflow-hidden outline-none !ring-0">
      <header class="shrink-0 flex items-center gap-3 p-4 pb-3">
        <CoachFace :mood="review ? 'cheer' : 'happy'" class="w-14 h-14" />
        <h3 id="coach-title" class="flex-1 text-2xl font-semibold">Mon coach</h3>
        <button @click="close" aria-label="Fermer" class="btn-icon bg-brand-soft text-brand"><AppIcon name="close" /></button>
      </header>
      <div class="flex-1 overflow-y-auto px-4 pt-1 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <CoachChat @leave="close" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppIcon from './AppIcon.vue'
import CoachChat from './CoachChat.vue'
import CoachFace from './CoachFace.vue'
import { useCoach } from '../lib/useCoach'

const route = useRoute()
const { tip, isOpen, review, refresh, open, close } = useCoach()

const sheet = ref(null)

// Sur l'accueil, la bulle de conseil montre déjà le visage
const isTipShown = computed(() => route.path === '/dashboard' && Boolean(tip.value))

let previousFocus = null
watch(isOpen, async (value) => {
  document.body.style.overflow = value ? 'hidden' : ''
  if (value) {
    previousFocus = document.activeElement
    await nextTick()
    sheet.value?.focus()
  } else {
    previousFocus?.focus?.()
  }
})

// Profil, planning ou séances ont pu changer d'un écran à l'autre
watch(() => route.path, refresh)
onMounted(refresh)
onUnmounted(() => {
  document.body.style.overflow = ''
  close()
})
</script>
