// Bips, voix et fins de minuteur. Dans l'app Android, c'est le téléphone qui s'en charge,
// écran éteint compris ; dans le navigateur, la page fait au mieux.
import {
  announceNative, clearNativeTimer, isNativeApp, onNative, ringNative,
  setNativeTimer, silenceNative, startSession, stopSession,
} from './nativeSession'

const REPEAT_MS = 1200

function createWebAlerts() {
  // Créé au premier appui puis réutilisé : sans geste, le téléphone bloque le son.
  let audioCtx = null
  let repeatInterval = null

  const unlock = () => {
    try {
      audioCtx ||= new (window.AudioContext || window.webkitAudioContext)()
      if (audioCtx.state === 'suspended') audioCtx.resume()
    } catch (e) {}
  }

  const beep = () => {
    unlock()
    try {
      const oscillator = audioCtx.createOscillator()
      const gainNode = audioCtx.createGain()

      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(880, audioCtx.currentTime)
      gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime)
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.4)

      oscillator.connect(gainNode)
      gainNode.connect(audioCtx.destination)

      oscillator.start()
      oscillator.stop(audioCtx.currentTime + 0.4)
    } catch (e) {}
  }

  const speak = (text) => {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel()
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = 'fr-FR'
        window.speechSynthesis.speak(utterance)
      }
    } catch (e) {}
  }

  const silence = () => {
    clearInterval(repeatInterval)
    repeatInterval = null
    try {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
    } catch (e) {}
  }

  const announce = (text) => {
    beep()
    speak(text)
  }

  const ring = (text) => {
    clearInterval(repeatInterval)
    announce(text)
    repeatInterval = setInterval(beep, REPEAT_MS)
  }

  return { unlock, announce, ring, silence, setTimer() {}, close: silence }
}

function createNativeAlerts({ onDeadline, onAlarmStopped }) {
  const timers = {}
  const stopListening = [
    onNative('deadline', onDeadline),
    onNative('alarmStopped', onAlarmStopped),
  ]

  // Un seul minuteur côté téléphone : le premier à échéance, sinon le chrono libre
  const sync = () => {
    const all = Object.values(timers).filter(Boolean)
    if (all.length === 0) {
      clearNativeTimer()
      return
    }
    all.sort((a, b) => (a.until ?? Infinity) - (b.until ?? Infinity))
    setNativeTimer(all[0])
  }

  return {
    unlock: startSession,
    announce: announceNative,
    ring: ringNative,
    silence: silenceNative,
    setTimer(name, timer) {
      if (!timer && !timers[name]) return
      timers[name] = timer
      if (timer) startSession()
      sync()
    },
    close({ dispose = false } = {}) {
      Object.keys(timers).forEach((name) => delete timers[name])
      stopSession()
      if (dispose) stopListening.forEach((stop) => stop())
    },
  }
}

/**
 * - `announce(texte)` : bip et voix, une fois ;
 * - `ring(texte)` : sonne jusqu'à `silence()` ;
 * - `setTimer(nom, { title, until | since, fallback })` : minuteur suivi écran éteint, null pour l'effacer ;
 * - `close()` : fin de la séance.
 *
 * `onDeadline` est appelé à la fin d'un minuteur même si les `setInterval` de la page dorment.
 */
export const useAlerts = (handlers) => (isNativeApp ? createNativeAlerts(handlers) : createWebAlerts())
