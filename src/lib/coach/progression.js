// Suggestion de charge par « double progression », sans IA.
//
// Principe :
// - chaque exercice a une fourchette de répétitions (ex. 8 à 12) ;
// - tant que toutes les séries n'atteignent pas le haut de la fourchette, on garde
//   la charge et on vise une répétition de plus ;
// - quand toutes les séries atteignent le haut, on augmente la charge et on repart
//   du bas de la fourchette ;
// - après deux séances de suite en recul (ou sous le bas de la fourchette),
//   on recommande une décharge de 10 % ;
// - trois séances sans gagner de répétition signalent une stagnation : on augmente un
//   peu la charge s'il y a de la marge, sinon on la stabilise ;
// - juste après une augmentation, on stabilise avant de monter encore ;
// - sur une zone fragile, on ne pousse jamais ;
// - à la charge max disponible (sport à la maison), on progresse en répétitions,
//   puis en ralentissant le mouvement.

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

// Au-delà, ajouter des répétitions apporte peu : on ralentit le mouvement.
const MAX_USEFUL_REPS = 20

const roundToHalf = (x) => Math.round(x * 2) / 2
export const formatKg = (x) => `${Number.isInteger(x) ? x : x.toFixed(1).replace('.', ',')} kg`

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

export const topWeight = (session) => Math.max(...session.sets.map((s) => s.weight))
const repsAtTop = (session) => {
  const w = topWeight(session)
  return session.sets.filter((s) => s.weight === w).map((s) => s.reps)
}

// Écart de répétitions entre deux séances, sur les séries présentes dans les deux : une
// série non faite n'est pas un recul.
function repsGained(current, previous) {
  const a = repsAtTop(current)
  const b = repsAtTop(previous)
  const count = Math.min(a.length, b.length)
  const sum = (reps) => reps.slice(0, count).reduce((x, y) => x + y, 0)
  return sum(a) - sum(b)
}

/** Évolution entre deux séances du même exercice, en quelques mots. */
export function compareSessions(current, previous) {
  const kg = topWeight(current) - topWeight(previous)
  const reps = repsGained(current, previous)
  const signedReps = `${reps > 0 ? '+' : '-'}${Math.abs(reps)} rep${Math.abs(reps) > 1 ? 's' : ''}`
  if (kg !== 0) return `${kg > 0 ? '+' : '-'}${formatKg(Math.abs(kg))}`
  return reps === 0 ? 'stable' : `${signedReps} à la même charge`
}

export const PLATEAU_SESSIONS = 3

// Stagnation : même charge sur les dernières séances, sans gagner de répétition.
function isPlateau(sessions) {
  if (sessions.length < PLATEAU_SESSIONS) return false
  const [first, ...rest] = sessions.slice(-PLATEAU_SESSIONS)
  return rest.every((s) => topWeight(s) === topWeight(first) && repsGained(s, first) <= 0)
}

// Au-delà, la marche est trop haute pour un exercice qui stagne.
const MAX_PLATEAU_JUMP = 0.1

// Conseils que le coach donne de lui-même, sans attendre une question.
const SPONTANEOUS = ['increase', 'harder', 'plateau_up', 'plateau_hold', 'stabilize', 'deload']
export const isSpontaneous = (suggestion) => SPONTANEOUS.includes(suggestion?.kind)

// Conseils qui demandent un effort de plus.
const PUSHES = ['increase', 'harder', 'plateau_up', 'plateau_hold', 'stabilize', 'reps', 'max_load', 'tempo', 'capped']

// Une séance « en recul » : à charge égale ou supérieure, moins de répétitions
// que la précédente, ou une série sous le bas de la fourchette.
function isRegression(current, previous, low) {
  const below = repsAtTop(current).some((r) => r < low)
  if (!previous) return below
  const sameOrHeavier = topWeight(current) >= topWeight(previous)
  return below || (sameOrHeavier && repsGained(current, previous) < 0)
}

/**
 * @param {object} params
 * @param {string} params.exerciseName
 * @param {Array<{weight:number,reps:number,set_number:number,created_at:string}>} params.history
 *        séries des dernières semaines pour CET exercice
 * @param {number} [params.targetReps] répétitions programmées dans la séance
 * @param {number} [params.currentWeight] charge actuellement saisie / programmée
 * @param {number|null} [params.maxWeight] charge max disponible, null si non limitée
 * @param {string|null} [params.caution] raison de ne pas pousser (zone fragile), voir injuryAdvice.js
 * @returns {{weight:number, reps:number, text:string, kind:string}}
 */
export function suggestProgression({ caution = null, ...params }) {
  const suggestion = progression(params)
  if (!caution) return suggestion
  if (!PUSHES.includes(suggestion.kind)) {
    return suggestion.kind === 'deload'
      ? suggestion
      : { ...suggestion, text: `${suggestion.text} Commence nettement plus léger : ${caution}.` }
  }
  const last = groupSessions(params.history).at(-1)
  const weight = suggestion.kind === 'capped' ? suggestion.weight : topWeight(last)
  return {
    kind: 'protect',
    weight,
    reps: Math.min(...repsAtTop(last)),
    text: `${weight > 0 ? `Garde ${formatKg(weight)} au maximum` : 'Garde ce niveau'}, sans chercher plus de répétitions : ${caution}. Reprends la progression quand le mouvement ne fait mal ni pendant, ni après la séance.`,
  }
}

function progression({ exerciseName, history, targetReps, currentWeight, maxWeight = null }) {
  const max = Number(maxWeight) > 0 ? Number(maxWeight) : Infinity
  const { low, high } = repRange(targetReps)
  const sessions = groupSessions(history)
  const fallbackWeight = Math.min(Number(currentWeight) || 0, max)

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
      text: `Première fois : choisis une charge qui te laisse 2 reps en réserve sur ${low} reps${max < Infinity ? ` (${formatKg(max)} maximum chez toi)` : ''}.`,
    }
  }

  const last = sessions[sessions.length - 1]
  const prev = sessions[sessions.length - 2]
  const prevPrev = sessions[sessions.length - 3]
  const weight = topWeight(last)
  const reps = repsAtTop(last)
  const minReps = Math.min(...reps)
  const bodyweight = weight === 0
  // Une seule série faite, contre plusieurs la fois d'avant : trop peu pour conseiller d'augmenter.
  const partial = Boolean(prev) && reps.length === 1 && repsAtTop(prev).length > 1

  // 1. Décharge après deux séances de suite en recul.
  if (!bodyweight && prev && isRegression(last, prev, low) && isRegression(prev, prevPrev, low)) {
    const deload = Math.min(max, Math.max(0, roundToHalf(weight * 0.9)))
    return {
      kind: 'deload',
      weight: deload,
      reps: low,
      text: `Deux séances en recul : allège à ${formatKg(deload)} × ${low} reps pour récupérer, puis reprends la progression.`,
    }
  }

  // 2. Dernière séance plus lourde que ce qui est disponible (ex. faite en salle).
  if (weight > max) {
    return {
      kind: 'capped',
      weight: max,
      reps: high,
      text: `Tu as ${formatKg(max)} maximum chez toi : prends cette charge et vise ${high} reps ou plus.`,
    }
  }

  // 3. Toutes les séries au haut de la fourchette : on monte.
  if (!partial && reps.every((r) => r >= high)) {
    if (bodyweight) {
      return {
        kind: 'harder',
        weight: 0,
        reps: high + 1,
        text: `Toutes tes séries à ${high} reps : passe à ${high + 1} reps, ou ajoute du lest (gilet, haltère) et repars à ${low}.`,
      }
    }
    if (weight === max) {
      if (minReps >= MAX_USEFUL_REPS) {
        return {
          kind: 'tempo',
          weight,
          reps: high,
          text: `Charge max atteinte (${formatKg(max)}) et ${minReps} reps : reviens à ${high} reps en descendant sur 3 secondes, ou travaille un côté à la fois.`,
        }
      }
      return {
        kind: 'max_load',
        weight,
        reps: minReps + 1,
        text: `Charge max atteinte (${formatKg(max)}) : progresse en répétitions, vise ${minReps + 1} reps sur chaque série.`,
      }
    }
    const next = Math.min(max, weight + weightIncrement(exerciseName))
    const again = prev && topWeight(prev) === weight && repsAtTop(prev).every((r) => r >= high)
    return {
      kind: 'increase',
      weight: next,
      reps: low,
      text: again
        ? `Objectif déjà atteint deux séances de suite à ${formatKg(weight)} : la charge est devenue trop légère. Passe à ${formatKg(next)} × ${low} reps.`
        : `Objectif atteint à ${formatKg(weight)} : passe à ${formatKg(next)} × ${low} reps.`,
    }
  }

  // 4. Stagnation : on monte un peu s'il reste de la marge, sinon on stabilise.
  if (!partial && isPlateau(sessions)) {
    const count = PLATEAU_SESSIONS
    if (bodyweight) {
      return {
        kind: 'plateau_hold',
        weight: 0,
        reps: minReps,
        text: `Tu stagnes depuis ${count} séances : garde ${minReps} reps, mais descends sur 3 secondes ou ajoute une série.`,
      }
    }
    const next = weight + weightIncrement(exerciseName)
    const average = reps.reduce((a, b) => a + b, 0) / reps.length
    const hasMargin = minReps > low && average >= (low + high) / 2
    if (hasMargin && next <= max && next <= weight * (1 + MAX_PLATEAU_JUMP)) {
      return {
        kind: 'plateau_up',
        weight: next,
        reps: low,
        text: `Tu stagnes à ${formatKg(weight)} depuis ${count} séances, avec de la marge : relance-toi à ${formatKg(next)} × ${low} reps.`,
      }
    }
    const goal = Math.min(high, Math.max(low, minReps + 1))
    return {
      kind: 'plateau_hold',
      weight,
      reps: goal,
      text: `Tu stagnes à ${formatKg(weight)} depuis ${count} séances : n'augmente pas, stabilise. Repose-toi 30 secondes de plus entre les séries et vise ${goal} reps partout.`,
    }
  }

  // 5. La charge vient de monter : on la stabilise avant d'aller plus haut.
  if (prev && weight > topWeight(prev) && topWeight(prev) > 0) {
    const goal = Math.min(high, Math.max(low, minReps + 1))
    return {
      kind: 'stabilize',
      weight,
      reps: goal,
      text:
        minReps < low
          ? `Tu viens de passer de ${formatKg(topWeight(prev))} à ${formatKg(weight)} et c'est encore lourd : n'augmente pas, vise ${goal} reps. Si tu restes en dessous, reviens à ${formatKg(topWeight(prev))}.`
          : `Tu viens de passer de ${formatKg(topWeight(prev))} à ${formatKg(weight)} : stabilise cette charge, vise ${goal} reps partout avant d'augmenter encore.`,
    }
  }

  // 6. Sinon : même charge, une répétition de plus sur la série la plus faible.
  const nextReps = Math.min(high, Math.max(low, minReps + 1))
  const trend = prev && repsGained(last, prev) > 0 && topWeight(last) >= topWeight(prev)
    ? 'Belle progression. '
    : ''
  return {
    kind: 'reps',
    weight,
    reps: nextReps,
    text: bodyweight
      ? `${trend}Vise ${nextReps} reps sur chaque série.`
      : `${trend}Garde ${formatKg(weight)} et vise ${nextReps} reps sur chaque série (objectif ${high}${weight === max ? '' : " avant d'augmenter"}).`,
  }
}
