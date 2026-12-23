// Pont vers l'app Android : GPS, minuteurs et alertes écran éteint.
// Côté Android : android/app/src/main/java/fr/ludopersodev/easyfit/TrainingSessionPlugin.java
import { Capacitor, registerPlugin } from '@capacitor/core'

export const isNativeApp = Capacitor.isNativePlatform()

const TrainingSession = registerPlugin('TrainingSession')

// Les appels passent un par un : Android ne sait afficher qu'une demande d'autorisation à la fois.
let queue = Promise.resolve()
const send = (method, options) => {
  const result = queue.then(() => TrainingSession[method](options))
  queue = result.catch((error) => console.error(`App Android, ${method} :`, error))
  return result
}

let isStarted = false

/** À appeler suite à un appui : Android refuse de lancer le suivi depuis l'arrière-plan. */
export const startSession = () => {
  if (isStarted) return
  isStarted = true
  send('start').catch(() => { isStarted = false })
}

export const stopSession = () => {
  if (!isStarted) return
  isStarted = false
  queue = queue.then(() => TrainingSession.stop())
}

/** @returns {Promise<boolean>} false si la position exacte est refusée */
export const startNativeGps = async () => {
  const { granted } = await send('startGps')
  if (granted) isStarted = true
  return granted
}

// Un échec est déjà journalisé par `send`
const fire = (method, options) => { send(method, options).catch(() => {}) }

export const stopNativeGps = () => fire('stopGps')
export const setNativeTimer = (timer) => fire('setTimer', timer)
export const clearNativeTimer = () => fire('clearTimer')
export const announceNative = (text) => fire('announce', { text })
export const ringNative = (text) => fire('ring', { text })
export const silenceNative = () => fire('silence')

/** @returns {() => void} arrête l'écoute */
export const onNative = (event, callback) => {
  const handle = TrainingSession.addListener(event, callback)
  return () => { handle.then((h) => h.remove()) }
}
