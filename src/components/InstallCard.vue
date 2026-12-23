<template>
  <section v-if="target && !isDismissed" class="p-5 rounded-3xl bg-ink text-white">
    <template v-if="target === 'desktop'">
      <h2 class="text-lg font-semibold">Installe EasyFit sur ton ordinateur</h2>
      <p class="mt-1 text-brand-muted">L'app s'ouvre dans sa propre fenêtre, avec son icône, et se met à jour toute seule.</p>
    </template>

    <template v-else-if="!hasDownloaded">
      <h2 class="text-lg font-semibold">EasyFit a son app Android</h2>
      <p class="mt-1 text-brand-muted">Le GPS et les alertes continuent écran éteint, et les alertes suivent le volume des alarmes.</p>
    </template>

    <template v-else>
      <h2 class="text-lg font-semibold">Installe l'app</h2>
      <ol class="mt-2 pl-5 space-y-1 list-decimal text-brand-muted">
        <li>Ouvre le fichier EasyFit.apk une fois téléchargé.</li>
        <li>Si Android le demande, autorise ton navigateur à installer des apps.</li>
        <li>Ouvre la nouvelle app et connecte-toi avec le même compte.</li>
        <li v-if="isInstalledPwa">Supprime l'ancienne icône : appuie longuement dessus, puis choisis « Désinstaller ». Tes séances restent sur ton compte.</li>
      </ol>
    </template>

    <div class="flex flex-wrap gap-2 mt-4">
      <button v-if="target === 'desktop'" @click="installPwa" class="btn-mint">
        <AppIcon name="download" class="!w-5 !h-5" />
        Installer
      </button>
      <a v-else :href="ANDROID_APK_URL" @click="hasDownloaded = true" class="btn-mint">
        <AppIcon name="download" class="!w-5 !h-5" />
        {{ hasDownloaded ? 'Télécharger à nouveau' : "Télécharger l'app" }}
      </a>
      <button v-if="dismissible" @click="dismiss" class="btn hover:bg-white/15">{{ hasDownloaded ? 'Fermer' : 'Plus tard' }}</button>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import { ANDROID_APK_URL, installPwa, installTarget, isInstalledPwa } from '../lib/install'

const props = defineProps({
  // Sans cette option, la carte reste affichée (profil)
  dismissible: { type: Boolean, default: false }
})

const DISMISSED_KEY = 'easyfit-install-dismissed-at'
const REMIND_AFTER_MS = 14 * 24 * 60 * 60 * 1000

const target = computed(installTarget)
const hasDownloaded = ref(false)
const isDismissed = ref(props.dismissible && Date.now() - Number(localStorage.getItem(DISMISSED_KEY)) < REMIND_AFTER_MS)

const dismiss = () => {
  localStorage.setItem(DISMISSED_KEY, Date.now())
  isDismissed.value = true
}
</script>
