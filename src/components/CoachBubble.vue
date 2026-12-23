<template>
  <!-- Le conseil du coach sur l'accueil, dans la page pour ne masquer aucun bouton -->
  <section class="flex items-end gap-2" aria-label="Conseil du coach">
    <CoachFace :mood="tip.mood" class="w-16 h-16" />
    <div class="relative flex-1 min-w-0 rounded-3xl rounded-bl-lg bg-ink text-white">
      <button @click="open" class="block w-full p-4 pr-12 text-left rounded-3xl">
        {{ keepTogether(tip.text) }}
        <span class="block mt-1 font-semibold text-mint">En parler</span>
      </button>
      <button @click="dismissTip" aria-label="Masquer ce conseil" class="btn-icon absolute top-0 right-0 hover:bg-white/15"><AppIcon name="close" class="!w-5 !h-5" /></button>
    </div>
  </section>
</template>

<script setup>
import AppIcon from './AppIcon.vue'
import CoachFace from './CoachFace.vue'
import { keepTogether } from '../lib/typography'
import { useCoach } from '../lib/useCoach'

const { tip, open, dismissTip } = useCoach()
</script>
