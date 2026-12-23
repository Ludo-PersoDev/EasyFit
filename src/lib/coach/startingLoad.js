// Poids de départ estimé quand l'exercice n'a pas encore d'historique.
//
// C'est un repère volontairement prudent : dès la première séance enregistrée, la
// double progression (progression.js) repart des poids réellement utilisés.

import { requiredEquipment, strip } from './equipment.js'
import { classifyExercise } from './programGenerator.js'

// Charge de travail pour 10 répétitions, en fraction du poids du corps, pour un
// homme de niveau intermédiaire. Haltères : par haltère. Barre : au total.
const RATIOS = {
  DUMBBELLS: {
    push_horizontal: 0.2, chest_iso: 0.1, push_vertical: 0.13, shoulder_iso: 0.06,
    pull_horizontal: 0.2, pull_vertical: 0.15, squat: 0.18, hinge: 0.22, leg_iso: 0.06,
    biceps: 0.1, triceps: 0.08, calves: 0.18, core: 0.08,
  },
  BARBELL: {
    push_horizontal: 0.55, chest_iso: 0.25, push_vertical: 0.35, shoulder_iso: 0.2,
    pull_horizontal: 0.5, pull_vertical: 0.3, squat: 0.65, hinge: 0.75, leg_iso: 0.2,
    biceps: 0.28, triceps: 0.22, calves: 0.6, core: 0.15,
  },
  KETTLEBELL: {
    push_horizontal: 0.15, push_vertical: 0.13, pull_horizontal: 0.2, squat: 0.2,
    hinge: 0.2, biceps: 0.1, triceps: 0.08, core: 0.1,
  },
  WEIGHTED_VEST: { push_horizontal: 0.06, pull_vertical: 0.06, triceps: 0.06, squat: 0.1 },
}

const LEVEL_FACTOR = { BEGINNER: 0.65, INTERMEDIATE: 0.85, ADVANCED: 1.1 }
const GENDER_FACTOR = { MALE: 1, FEMALE: 0.65 }
const ACTIVITY_FACTOR = { WEEKS: 0.85, MONTHS: 0.7, NEW: 0.7 }
const CIRCUIT_FACTOR = 0.8 // exercices enchaînés, peu de repos

const SINGLE_LEG = /fente|lunge|split|bulgar|une jambe|unilateral|single|kickstand|step/
const TECHNICAL = /snatch|arrache|clean|epaule-|epaules-jetes|jerk|turkish|devil|thruster/
// L'haltère sert d'appui, pas de charge.
const HANDLES = /dumbbell push-up/

// Pas de charge réellement disponible sur le matériel.
const STEPS = {
  DUMBBELLS: (kg) => (kg < 10 ? 1 : 2),
  BARBELL: () => 2.5,
  KETTLEBELL: () => 4,
  WEIGHTED_VEST: () => 1,
}
const MINIMUM = { DUMBBELLS: 2, BARBELL: 10, KETTLEBELL: 4, WEIGHTED_VEST: 2 }

const UNIT = { DUMBBELLS: ' par haltère', BARBELL: ' au total' }

/**
 * @param {object} params
 * @param {object} params.exercise ligne du catalogue (name, category, equipment)
 * @param {object} params.profile level_strength, gender, equipment_access
 * @param {number} [params.bodyWeight] en kg
 * @param {number} [params.reps] répétitions programmées
 * @param {string} [params.activity] réponse au questionnaire : REGULAR | WEEKS | MONTHS | NEW
 * @param {boolean} [params.inCircuit] exercice en super-set ou en circuit
 * @param {number|null} [params.maxWeight] charge max disponible
 * @returns {{weight: number, unit: string} | null} null au poids du corps, avec un élastique
 *   ou sur machine, où les charges ne sont pas comparables d'un appareil à l'autre
 */
export function startingLoad({ exercise, profile, bodyWeight, reps, activity, inCircuit = false, maxWeight = null }) {
  const name = strip(exercise.name)
  const required = [...requiredEquipment(exercise)].flatMap((code) => code.split('|'))
  if (required.includes('GYM') || HANDLES.test(name)) return null

  const owned = profile?.equipment_access || []
  const usable = required.filter((code) => RATIOS[code])
  const tool = usable.find((code) => owned.includes(code)) || usable[0]
  if (!tool) return null

  const ratios = classifyExercise(exercise).map((pattern) => RATIOS[tool][pattern]).filter(Boolean)
  if (ratios.length === 0) return null

  const isFemale = profile?.gender === 'FEMALE'
  const targetReps = Number(reps) > 0 ? Number(reps) : 10
  let kg = Math.min(...ratios) * (Number(bodyWeight) > 0 ? Number(bodyWeight) : isFemale ? 60 : 70)
  kg *= LEVEL_FACTOR[profile?.level_strength] ?? LEVEL_FACTOR.BEGINNER
  kg *= GENDER_FACTOR[profile?.gender] ?? 0.8
  kg *= ACTIVITY_FACTOR[activity] ?? 1
  kg *= (1 + 10 / 30) / (1 + targetReps / 30) // plus de répétitions, moins lourd
  if (inCircuit) kg *= CIRCUIT_FACTOR
  if (SINGLE_LEG.test(name)) kg *= 0.65
  if (TECHNICAL.test(name)) kg *= 0.6

  const step = STEPS[tool](kg)
  const rounded = Math.max(MINIMUM[tool], Math.floor(kg / step) * step)
  const weight = Number(maxWeight) > 0 ? Math.min(rounded, Number(maxWeight)) : rounded
  return { weight, unit: UNIT[tool] || '' }
}
