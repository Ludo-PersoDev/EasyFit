// Suggestion de charge par « double progression », sans IA.
//
// Principe :
// - chaque exercice a une fourchette de répétitions (ex. 8 à 12) ;
// - tant que toutes les séries n'atteignent pas le haut de la fourchette, on garde
//   la charge et on vise une répétition de plus ;
// - quand toutes les séries atteignent le haut, on augmente la charge et on repart
//   du bas de la fourchette ;
// - après deux séances de suite en recul (ou sous le bas de la fourchette),
//   on recommande une décharge de 10 %.

const SMALL_MUSCLE_KEYWORDS = [
  'curl', 'biceps', 'triceps', 'extension', 'kickback', 'élévation', 'elevation',
  'raise', 'oiseau', 'fly', 'écarté', 'ecarte', 'mollet', 'calf', 'shrug',
  'haussement', 'face pull', 'avant-bras', 'forearm', 'poignet', 'wrist',
]
const HEAVY_LOWER_KEYWORDS = [
  'squat', 'soulevé', 'souleve', 'deadlift', 'presse', 'leg press', 'hip thrust',
]

const normalize = (s) => (s || '').toLowerCase()

export function weightIncrement(exerciseName) {
  const name = normalize(exerciseName)
  if (SMALL_MUSCLE_KEYWORDS.some((k) => name.includes(k))) return 1
  if (HEAVY_LOWER_KEYWORDS.some((k) => name.includes(k))) return 5
  return 2.5
}

// Fourchette de répétitions autour de l'objectif programmé.
// En force (6 reps ou moins), la fourchette est fixe : on monte la charge dès que
// toutes les séries sont validées.
export function repRange(targetReps) {
  const target = Number(targetReps) > 0 ? Number(targetReps) : 10
  if (target <= 6) return { low: target, high: target }
  return { low: Math.max(1, target - 2), high: target + 2 }
}

const roundToHalf = (x) => Math.round(x * 2) / 2
const formatKg = (x) => `${Number.isInteger(x) ? x : x.toFixed(1).replace('.', ',')} kg`

// Regroupe les logs (une ligne par série) en séances, de la plus ancienne à la plus récente.
// Une séance = un jour : selon l'écran, les séries sont enregistrées en un ou plusieurs appels.
export function groupSessions(logs) {
  const bySession = new Map()
  for (const log of logs || []) {
    if (!log || log.created_at == null) continue
    const key = String(log.created_at).slice(0, 10)
    if (!bySession.has(key)) bySession.set(key, [])
    bySession.get(key).push({
      weight: Number(log.weight) || 0,
      reps: Number(log.reps) || 0,
      set_number: Number(log.set_number) || 0,
    })
  }
  return [...bySession.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, sets]) => ({ date, sets: sets.sort((a, b) => a.set_number - b.set_number) }))
    .filter((s) => s.sets.length > 0)
}

const topWeight = (session) => Math.max(...session.sets.map((s) => s.weight))
const repsAtTop = (session) => {
  const w = topWeight(session)
  return session.sets.filter((s) => s.weight === w).map((s) => s.reps)
}
const totalReps = (session) => repsAtTop(session).reduce((a, b) => a + b, 0)

// Une séance « en recul » : à charge égale ou supérieure, moins de répétitions
// que la précédente, ou une série sous le bas de la fourchette.
function isRegression(current, previous, low) {
  const below = repsAtTop(current).some((r) => r < low)
  if (!previous) return below
  const sameOrHeavier = topWeight(current) >= topWeight(previous)
  return below || (sameOrHeavier && totalReps(current) < totalReps(previous))
}

/**
 * @param {object} params
 * @param {string} params.exerciseName
 * @param {Array<{weight:number,reps:number,set_number:number,created_at:string}>} params.history
 *        séries des dernières semaines pour CET exercice
 * @param {number} [params.targetReps] répétitions programmées dans la séance
 * @param {number} [params.currentWeight] charge actuellement saisie / programmée
 * @returns {{weight:number, reps:number, text:string, kind:string} | null}
 */
export function suggestProgression({ exerciseName, history, targetReps, currentWeight }) {
  const { low, high } = repRange(targetReps)
  const sessions = groupSessions(history)
  const fallbackWeight = Number(currentWeight) || 0

  if (sessions.length === 0) {
    if (fallbackWeight > 0) {
      return {
        kind: 'base',
        weight: fallbackWeight,
        reps: low,
        text: `Pas encore d'historique : commence à ${formatKg(fallbackWeight)} × ${low} reps.`,
      }
    }
    return {
      kind: 'discover',
      weight: 0,
      reps: low,
      text: `Première fois : choisis une charge qui te laisse 2 reps en réserve sur ${low} reps.`,
    }
  }

  const last = sessions[sessions.length - 1]
  const prev = sessions[sessions.length - 2]
  const prevPrev = sessions[sessions.length - 3]
  const weight = topWeight(last)
  const reps = repsAtTop(last)
  const minReps = Math.min(...reps)
  const bodyweight = weight === 0

  // 1. Décharge après deux séances de suite en recul.
  if (!bodyweight && prev && isRegression(last, prev, low) && isRegression(prev, prevPrev, low)) {
    const deload = Math.max(0, roundToHalf(weight * 0.9))
    return {
      kind: 'deload',
      weight: deload,
      reps: low,
      text: `Deux séances en recul : allège à ${formatKg(deload)} × ${low} reps pour récupérer, puis reprends la progression.`,
    }
  }

  // 2. Toutes les séries au haut de la fourchette : on monte.
  if (reps.every((r) => r >= high)) {
    if (bodyweight) {
      return {
        kind: 'harder',
        weight: 0,
        reps: high + 1,
        text: `Toutes tes séries à ${high} reps : passe à ${high + 1} reps, ou ajoute du lest (gilet, haltère) et repars à ${low}.`,
      }
    }
    const next = weight + weightIncrement(exerciseName)
    return {
      kind: 'increase',
      weight: next,
      reps: low,
      text: `Objectif atteint à ${formatKg(weight)} : passe à ${formatKg(next)} × ${low} reps.`,
    }
  }

  // 3. Sinon : même charge, une répétition de plus sur la série la plus faible.
  const nextReps = Math.min(high, Math.max(low, minReps + 1))
  const trend = prev && totalReps(last) > totalReps(prev) && topWeight(last) >= topWeight(prev)
    ? 'Belle progression. '
    : ''
  return {
    kind: 'reps',
    weight,
    reps: nextReps,
    text: bodyweight
      ? `${trend}Vise ${nextReps} reps sur chaque série.`
      : `${trend}Garde ${formatKg(weight)} et vise ${nextReps} reps sur chaque série (objectif ${high} avant d'augmenter).`,
  }
}
