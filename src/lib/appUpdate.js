// Nouvelle version de l'app Android : l'app embarque ses écrans, elle ne se met pas à jour seule.
import { ref } from 'vue'
import { isNativeApp } from './nativeSession'

const LATEST_RELEASE_URL = 'https://api.github.com/repos/Ludo-PersoDev/EasyFit/releases/latest'
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000

// versionName de android/app/build.gradle (voir vite.config.js)
const APP_VERSION = __APP_VERSION__

/** Numéro de la version à télécharger, null si l'app est à jour. */
export const availableVersion = ref(null)

/** @returns {boolean} true si `a` est plus récente que `b` (« 1.10 » suit « 1.9 ») */
export function isNewer(a, b) {
  const [left, right] = [a, b].map((version) => version.split('.').map(Number))
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] || 0) - (right[i] || 0)
    if (diff !== 0) return diff > 0
  }
  return false
}

let lastCheck = 0

const checkUpdate = async () => {
  if (Date.now() - lastCheck < CHECK_EVERY_MS) return
  lastCheck = Date.now()
  try {
    const response = await fetch(LATEST_RELEASE_URL)
    if (!response.ok) throw new Error(`GitHub a répondu ${response.status}`)
    const release = await response.json()
    const version = release.tag_name.replace(/^v/, '')
    // Sans le fichier, le bouton mènerait à une page d'erreur
    const hasApk = release.assets.some((asset) => asset.name === 'EasyFit.apk')
    availableVersion.value = hasApk && isNewer(version, APP_VERSION) ? version : null
  } catch (error) {
    // Sans réseau, on réessaie au prochain retour dans l'app
    lastCheck = 0
    console.error('Recherche de mise à jour :', error)
  }
}

/** À appeler au démarrage. Sans effet sur le site, qui se met à jour tout seul. */
export function watchAppUpdate() {
  if (!isNativeApp) return
  checkUpdate()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkUpdate()
  })
}
