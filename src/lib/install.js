// Installation d'EasyFit : app Android à télécharger sur téléphone, PWA sur ordinateur.
import { shallowRef } from 'vue'
import { isNativeApp } from './nativeSession'

export const ANDROID_APK_URL = 'https://github.com/Ludo-PersoDev/EasyFit/releases/latest/download/EasyFit.apk'

const isAndroid = /android/i.test(navigator.userAgent)
export const isInstalledPwa = window.matchMedia('(display-mode: standalone)').matches

// Proposition d'installation du navigateur, gardée pour notre bouton
const installPrompt = shallowRef(null)

export function watchInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installPrompt.value = event
  })
  window.addEventListener('appinstalled', () => { installPrompt.value = null })
}

/** @returns {'android' | 'desktop' | null} ce qui peut être installé ici */
export function installTarget() {
  if (isNativeApp) return null
  if (isAndroid) return 'android'
  return installPrompt.value ? 'desktop' : null
}

export async function installPwa() {
  const event = installPrompt.value
  // Une proposition ne sert qu'une fois ; le navigateur en renvoie une si l'installation est refusée
  installPrompt.value = null
  await event.prompt()
}
