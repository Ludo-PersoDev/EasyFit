<template>
  <section v-if="availableVersion && !isDismissed" class="p-5 rounded-3xl bg-ink text-white">
    <h2 class="text-lg font-semibold">Nouvelle version disponible</h2>
    <p class="mt-1 text-brand-muted">
      {{ hasDownloaded
        ? "Une fois le téléchargement fini, ouvre EasyFit.apk et confirme l'installation."
        : `EasyFit ${availableVersion} s'installe par-dessus celle-ci. Tu restes connecté et tes séances sont conservées.` }}
    </p>
    <div class="flex flex-wrap gap-2 mt-4">
      <!-- S'ouvre dans le navigateur du téléphone, qui télécharge le fichier -->
      <a :href="ANDROID_APK_URL" @click="hasDownloaded = true" class="btn-mint">
        <AppIcon name="download" class="!w-5 !h-5" />
        {{ hasDownloaded ? 'Télécharger à nouveau' : 'Télécharger' }}
      </a>
      <button v-if="dismissible" @click="isDismissed = true" class="btn hover:bg-white/15">Plus tard</button>
    </div>
  </section>
</template>

<script setup>
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { ANDROID_APK_URL } from '../lib/install'
import { availableVersion } from '../lib/appUpdate'

defineProps({
  // Sans cette option, la carte reste affichée (profil)
  dismissible: { type: Boolean, default: false }
})

const hasDownloaded = ref(false)
const isDismissed = ref(false)
</script>
