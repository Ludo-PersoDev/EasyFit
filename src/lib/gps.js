// Suivi GPS : reconnaissance des activités et calcul du tracé (sans dépendance au navigateur).

// ---------------------------------------------------------------------------
// Reconnaissance des activités à partir du nom de l'exercice
// ---------------------------------------------------------------------------

const strip = (s) =>
  (s || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

// Cardio sur place ou sur machine : le GPS n'y mesure rien.
const STATIONARY =
  /\b(tapis|treadmill|sur place|appartement|stationary|recumbent|elliptique|elliptical|spinning|home ?trainer|indoor|interieur|en salle|machine|ergo\w*|cordes?|swim\w*|schwimmen|natation|nage|piscine)\b|^echauffement cardio|^mise en route/

const BIKE = /\b(velo|vtt|cyclisme|cycling|biking|bike|bicyclette)\b/

const FOOT =
  /\b(course|courir|run|running|jogging|footing|trail|trot|fractionnes?|intervalles?|interval|sprints?|marche|walk|walking|randonnee)\b/

/** @returns {'BIKE' | 'FOOT' | null} null si l'exercice ne se suit pas au GPS */
export function detectGpsActivity(name) {
  const text = strip(name)
  if (STATIONARY.test(text)) return null
  if (BIKE.test(text)) return 'BIKE'
  if (FOOT.test(text)) return 'FOOT'
  return null
}

/** Le choix enregistré (`enable_gps`) l'emporte ; sans choix, on se fie au nom. */
export function shouldTrackGps(exercise) {
  const isCardio = exercise.is_cardio || exercise.duration_minutes > 0
  if (!isCardio) return false
  return exercise.enable_gps ?? detectGpsActivity(exercise.exercise_name) !== null
}

// ---------------------------------------------------------------------------
// Calculs
// ---------------------------------------------------------------------------

export function distanceKm(a, b) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
}

export function formatPace(minutes, km) {
  if (!(minutes > 0) || !(km > 0)) return '--'
  const totalSeconds = Math.round((minutes * 60) / km)
  return `${Math.floor(totalSeconds / 60)}'${String(totalSeconds % 60).padStart(2, '0')}`
}

export function averageSpeed(minutes, km) {
  return minutes > 0 && km > 0 ? Number((km / (minutes / 60)).toFixed(1)) : 0
}

// ---------------------------------------------------------------------------
// Tracé d'un exercice
// ---------------------------------------------------------------------------

export const MAX_ACCURACY_M = 40
const MAX_SPEED_KMH = { FOOT: 45, BIKE: 90 }

/**
 * Accumule les positions d'un exercice. Une position trop imprécise ou qui
 * suppose une vitesse impossible est ignorée. Un déplacement plus petit que
 * l'imprécision du GPS attend la position suivante, pour ne pas gonfler la
 * distance à l'arrêt.
 */
export function createTrack(activity) {
  const maxAllowed = MAX_SPEED_KMH[activity] ?? MAX_SPEED_KMH.BIKE
  const track = { path: [], distanceKm: 0, currentSpeed: 0, maxSpeed: 0 }

  track.add = (position) => {
    const { latitude, longitude, accuracy, speed } = position.coords
    if (accuracy > MAX_ACCURACY_M) return
    const point = { lat: latitude, lng: longitude, time: position.timestamp }
    const last = track.path[track.path.length - 1]
    if (!last) {
      track.path.push(point)
      return
    }

    const hours = (point.time - last.time) / 3600000
    if (hours <= 0) return
    const dist = distanceKm(last, point)
    const measuredSpeed = dist / hours
    if (measuredSpeed > maxAllowed) return

    const hasSensorSpeed = typeof speed === 'number' && speed >= 0
    // À l'arrêt d'après le capteur, seul un déplacement net compte
    const isStill = hasSensorSpeed && speed < 0.3
    const minMoveKm = (isStill ? 15 : Math.min(10, Math.max(3, (accuracy || 0) / 2))) / 1000
    const moved = dist >= minMoveKm

    if (hasSensorSpeed) track.currentSpeed = speed * 3.6
    else if (moved) track.currentSpeed = measuredSpeed
    else if (hours * 3600 > 5) track.currentSpeed = 0

    if (!moved) return
    track.path.push(point)
    track.distanceKm += dist
    if (track.currentSpeed <= maxAllowed) {
      track.maxSpeed = Math.max(track.maxSpeed, Number(track.currentSpeed.toFixed(1)))
    }
  }

  return track
}
