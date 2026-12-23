// Phrase du coach pendant une séance, d'après ce qui se passe à l'écran.
//
// Uniquement du texte : la voix reste réservée aux annonces du chrono et du fractionné.

import { MAX_FADE, effortKind, fade, formatSpeed } from './cardio.js'
import { repRange } from './progression.js'

const isDone = (ex) => (ex.is_cardio ? ex.completed : ex.setsList.length > 0 && ex.setsList.every((s) => s.completed))

const say = (mood, text) => ({ mood, text })

// Vitesses des efforts déjà terminés dans cette séance, dans l'ordre.
const doneSpeeds = (exercises) =>
  exercises.filter((ex) => effortKind(ex.exercise_name) === 'interval' && ex.completed && ex.avgSpeed > 0).map((ex) => ex.avgSpeed)

function effortTip(exercise, exercises, goal) {
  const kind = effortKind(exercise.exercise_name)
  const activity = exercise.gpsActivity
  const speeds = doneSpeeds(exercises)
  const drop = fade(speeds)

  if (kind === 'interval') {
    if (goal?.caution) return say('worry', 'Reste facile sur cet effort. Si la douleur arrive, arrête-toi.')
    if (drop > MAX_FADE) return say('worry', 'Tu ralentis au fil des efforts. Lève un peu le pied pour tous les finir.')
    if (goal?.speed) return say('focus', `Vise ${formatSpeed(goal.speed, activity)}, et garde la même allure du début à la fin.`)
    if (speeds.length > 0) return say('focus', `Effort précédent : ${formatSpeed(speeds.at(-1), activity)}. Refais le même.`)
    return say('focus', 'Pars à une allure que tu peux tenir sur tous les efforts, pas seulement celui-ci.')
  }
  if (kind === 'easy') {
    if (/r[ée]cup/i.test(exercise.exercise_name)) {
      const before = speeds.length > 0 ? `Effort bouclé à ${formatSpeed(speeds.at(-1), activity)}. ` : ''
      return say('happy', `${before}Récupère vraiment : marche ou allure très lente.`)
    }
    if (/retour au calme/i.test(exercise.exercise_name)) return say('happy', 'Le plus dur est fait. Laisse ton souffle redescendre.')
    return say('happy', 'Doucement au début : tu dois pouvoir parler sans être essoufflé.')
  }
  if (goal?.caution) return say('worry', "Reste facile aujourd'hui. Si la douleur arrive, arrête-toi.")
  if (kind === 'tempo') return say('focus', goal?.speed ? `Vise ${formatSpeed(goal.speed, activity)}. Soutenu, mais régulier.` : 'Soutenu mais régulier : quelques mots possibles, pas une conversation.')
  // Les premières minutes sont trop irrégulières pour juger l'allure.
  if (goal?.speed && exercise.avgSpeed > goal.speed * 1.08 && exercise.distance_km > 0.8) {
    return say('worry', `Tu vas plus vite que d'habitude (${formatSpeed(goal.speed, activity)}). Ralentis si tu ne peux plus parler.`)
  }
  return say('happy', 'Garde une allure où tu peux encore parler.')
}

function restTip(lastSet) {
  if (!lastSet) return say('happy', 'Souffle, relâche les épaules.')
  const { low, high } = repRange(lastSet.exercise.targetReps)
  const reps = Number(lastSet.set.reps) || 0
  if (lastSet.exercise.caution) return say('happy', 'Une gêne ? Allège ou arrête cet exercice.')
  if (reps < low) return say('worry', 'Série difficile. Prends 30 secondes de plus, et allège si la suivante est pareille.')
  if (reps >= high) return say('cheer', "Haut de la fourchette ! Si toutes les séries y arrivent, on augmentera la prochaine fois.")
  return say('happy', 'Bonne série. Souffle, puis refais la même.')
}

/**
 * @param {object} params
 * @param {Array} params.blocks blocs d'exercices de l'écran d'exécution
 * @param {object|null} params.effort exercice de cardio dont le chrono tourne
 * @param {boolean} params.resting repos en cours
 * @param {{exercise: object, set: object}|null} params.lastSet dernière série cochée
 * @param {{speed: number|null, caution: boolean}|null} params.goal objectif tiré des séances précédentes
 */
export function liveTip({ blocks, effort, resting, lastSet, goal }) {
  const exercises = blocks.flatMap((b) => b.exercises)
  if (exercises.length === 0) return null
  if (effort) return effortTip(effort, exercises, goal)
  if (resting) return restTip(lastSet)

  const next = exercises.find((ex) => !isDone(ex))
  if (!next) return say('cheer', 'Tout est fait, bravo ! Enregistre ta séance et je te fais le bilan.')
  if (next.is_cardio) {
    return effortKind(next.exercise_name) === 'easy'
      ? say('happy', "Lance le chrono quand tu es prêt. On commence en douceur.")
      : say('happy', next.enableGps ? "Lance le chrono : le GPS me servira à comparer avec tes autres séances." : 'Lance le chrono quand tu es prêt.')
  }
  if (next.caution) return say('worry', `Prudence sur « ${next.exercise_name} » : ${next.caution}.`)
  if (next.showAiSuggestion) return say('focus', `J'ai un conseil pour toi sur « ${next.exercise_name} ».`)
  return say('happy', `À suivre : « ${next.exercise_name} ». Coche chaque série faite, c'est ce qui me permet de suivre tes progrès.`)
}
