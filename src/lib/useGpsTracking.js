// Écoute du GPS pendant une séance. L'écoute reste ouverte entre deux étapes
// (fractionné) pour que l'étape suivante démarre sans rechercher le signal.
import { ref } from 'vue'
import { createTrack, MAX_ACCURACY_M } from './gps'
import { isNativeApp, onNative, startNativeGps, stopNativeGps } from './nativeSession'

const FRESH_POSITION_MS = 5000

export function useGpsTracking() {
  // off | searching | weak | ok | denied | disabled | unsupported
  const gpsStatus = ref('off')

  // Arrête l'écoute en cours, null si le GPS est coupé
  let stopWatch = null
  let track = null
  let onUpdate = null
  let lastPosition = null
  let wakeLock = null

  // Le navigateur coupe le GPS quand l'écran s'éteint : on le garde allumé.
  const keepScreenOn = async () => {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return
    try {
      const lock = await navigator.wakeLock.request('screen')
      if (stopWatch === null) lock.release()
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

  const watchInBrowser = () => {
    const watchId = navigator.geolocation.watchPosition(handlePosition, handleError, {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20000,
    })
    document.addEventListener('visibilitychange', keepScreenOn)
    keepScreenOn()
    return () => {
      navigator.geolocation.clearWatch(watchId)
      document.removeEventListener('visibilitychange', keepScreenOn)
      wakeLock?.release()
      wakeLock = null
    }
  }

  // Dans l'app Android, le suivi continue écran éteint : rien à garder allumé.
  const watchInApp = () => {
    const stopListening = [
      onNative('position', ({ timestamp, ...coords }) => handlePosition({ coords, timestamp })),
      onNative('gpsEnabled', ({ enabled }) => { gpsStatus.value = enabled ? 'searching' : 'disabled' }),
    ]
    const stop = () => {
      stopListening.forEach((stopOne) => stopOne())
      stopNativeGps()
    }
    startNativeGps()
      .catch(() => false)
      .then((granted) => {
        if (granted || stopWatch !== stop) return
        stopGps()
        gpsStatus.value = 'denied'
      })
    return stop
  }

  /** Ouvre le GPS sans tracer, pour qu'il soit prêt au premier tracé. */
  const openGps = () => {
    if (stopWatch !== null) return true
    if (!isNativeApp && !('geolocation' in navigator)) {
      gpsStatus.value = 'unsupported'
      return false
    }
    gpsStatus.value = 'searching'
    stopWatch = isNativeApp ? watchInApp() : watchInBrowser()
    return true
  }

  /** Démarre un nouveau tracé ; `callback(track)` est appelé à chaque position. */
  const startTrack = (activity, callback) => {
    if (!openGps()) return
    track = createTrack(activity)
    onUpdate = callback
    if (lastPosition && Date.now() - lastPosition.timestamp < FRESH_POSITION_MS) feed(lastPosition)
  }

  /** Termine le tracé en cours sans couper le GPS. */
  const endTrack = () => {
    track = null
    onUpdate = null
  }

  const stopGps = () => {
    endTrack()
    stopWatch?.()
    stopWatch = null
    lastPosition = null
    gpsStatus.value = 'off'
  }

  return { gpsStatus, openGps, startTrack, endTrack, stopGps }
}
