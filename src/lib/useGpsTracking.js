// Écoute du GPS pendant une séance. L'écoute reste ouverte entre deux étapes
// (fractionné) pour que l'étape suivante démarre sans rechercher le signal.
import { ref } from 'vue'
import { createTrack, MAX_ACCURACY_M } from './gps'

const FRESH_POSITION_MS = 5000

export function useGpsTracking() {
  // off | searching | weak | ok | denied | unsupported
  const gpsStatus = ref('off')

  let watchId = null
  let track = null
  let onUpdate = null
  let lastPosition = null
  let wakeLock = null

  // Le navigateur coupe le GPS quand l'écran s'éteint : on le garde allumé.
  const keepScreenOn = async () => {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (watchId === null) lock.release()
      else wakeLock = lock
    } catch (e) {
      // Refusé par le système (batterie faible, par exemple) : le suivi continue.
    }
  }

  const feed = (position) => {
    if (!track) return
    track.add(position)
    onUpdate(track)
  }

  const handlePosition = (position) => {
    lastPosition = position
    gpsStatus.value = position.coords.accuracy > MAX_ACCURACY_M ? 'weak' : 'ok'
    feed(position)
  }

  const handleError = (error) => {
    console.error('Erreur GPS :', error)
    if (error.code === error.PERMISSION_DENIED) {
      stopGps()
      gpsStatus.value = 'denied'
    } else {
      gpsStatus.value = 'searching'
    }
  }

  /** Démarre un nouveau tracé ; `callback(track)` est appelé à chaque position. */
  const startTrack = (activity, callback) => {
    if (!('geolocation' in navigator)) {
      gpsStatus.value = 'unsupported'
      return
    }
    track = createTrack(activity)
    onUpdate = callback

    if (watchId === null) {
      gpsStatus.value = 'searching'
      watchId = navigator.geolocation.watchPosition(handlePosition, handleError, {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      })
      document.addEventListener('visibilitychange', keepScreenOn)
      keepScreenOn()
    } else if (lastPosition && Date.now() - lastPosition.timestamp < FRESH_POSITION_MS) {
      feed(lastPosition)
    }
  }

  /** Termine le tracé en cours sans couper le GPS. */
  const endTrack = () => {
    track = null
    onUpdate = null
  }

  const stopGps = () => {
    endTrack()
    if (watchId !== null) navigator.geolocation.clearWatch(watchId)
    watchId = null
    lastPosition = null
    gpsStatus.value = 'off'
    document.removeEventListener('visibilitychange', keepScreenOn)
    wakeLock?.release()
    wakeLock = null
  }

  return { gpsStatus, startTrack, endTrack, stopGps }
}
