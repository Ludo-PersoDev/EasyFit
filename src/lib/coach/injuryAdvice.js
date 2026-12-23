// Conseils prudents pour adapter un mouvement aux contraintes du profil.
//
// Ce sont des repères généraux d'entraînement, pas un avis médical : ils ne posent
// aucun diagnostic et renvoient vers un professionnel de santé en cas de douleur.
// Les mouvements « à éviter » sont exactement ceux que le générateur écarte des programmes.

import { profileAt, strip, trainingLocations } from './equipment.js'
import { buildPool, classifyExercise, injuryRules } from './programGenerator.js'

export const PRO = 'médecin ou kiné'
export const A_PRO = 'un médecin ou un kiné'

// `stressed` : mouvements gardés dans les programmes, mais qui sollicitent la zone.
const ZONES = {
  NECK: {
    label: 'cou',
    avoided: "haussements d'épaules lourds, mouvements derrière la nuque",
    stressed: ['push_vertical', 'core'],
    tips: [
      'Garde la nuque longue et le regard devant toi, sans avancer le menton.',
      'Aux abdos, ne tire pas sur la tête : le gainage est plus doux pour le cou.',
      'Relâche les épaules loin des oreilles, surtout quand la charge monte.',
    ],
  },
  SHOULDER: {
    label: 'épaule',
    avoided: 'poussées au-dessus de la tête, dips, tirage au menton, mouvements derrière la nuque',
    stressed: ['push_horizontal', 'chest_iso', 'shoulder_iso', 'pull_vertical'],
    tips: [
      "Garde les coudes à environ 45° du buste, plutôt qu'écartés à l'horizontale.",
      "Arrête la descente avant l'étirement marqué de l'épaule.",
      "Choisis une prise neutre (paumes face à face) quand c'est possible, et tire toujours devant toi.",
    ],
  },
  ELBOW_WRIST: {
    label: 'coude, poignet ou main',
    avoided: 'barre au front, dips, flexions de poignet chargées',
    stressed: ['push_horizontal', 'push_vertical', 'biceps', 'triceps', 'pull_horizontal', 'pull_vertical'],
    tips: [
      "Garde le poignet droit, dans l'alignement de l'avant-bras.",
      'Préfère les haltères en prise neutre à la barre droite.',
      'Ne verrouille pas les coudes en fin de mouvement. Aux pompes, des poignées ou des haltères au sol soulagent le poignet.',
    ],
  },
  LUMBAR: {
    label: 'bas du dos',
    avoided: 'soulevé de terre, good morning, rowing buste penché, swing, arraché et épaulé',
    stressed: ['hinge', 'squat', 'pull_horizontal', 'core'],
    tips: [
      'Gaine le ventre avant chaque répétition et garde le dos dans sa position naturelle.',
      "Descends seulement jusqu'où ton dos reste en place, même si c'est moins bas.",
      'Préfère les versions où le buste est soutenu : allongé, assis ou poitrine en appui.',
    ],
  },
  HIP: {
    label: 'hanche',
    avoided: 'fentes, squat bulgare, pistol squat, positions sumo',
    stressed: ['squat', 'hinge', 'leg_iso'],
    tips: [
      "Réduis la profondeur : arrête-toi avant le pincement à l'avant de la hanche.",
      'Essaie un écart de pieds un peu différent et garde celui qui ne gêne pas.',
      "Garde le bassin stable, sans basculer d'un côté.",
    ],
  },
  KNEE: {
    label: 'genou',
    avoided: 'sauts, fentes, squat bulgare, pistol squat',
    stressed: ['squat', 'leg_iso'],
    tips: [
      "Limite l'amplitude à la zone sans douleur, par exemple en t'asseyant sur une chaise ou un banc au squat.",
      "Garde le genou dans l'axe du pied, sans le laisser rentrer.",
      'Descends lentement, sur 3 secondes, et remonte sans à-coup.',
    ],
  },
  ANKLE_FOOT: {
    label: 'cheville ou pied',
    avoided: 'sauts, course à pied, sprints',
    stressed: ['squat', 'calves'],
    tips: [
      'Garde tout le pied en appui, talon compris.',
      'Si la cheville bloque au squat, descends moins bas ou surélève légèrement les talons.',
      'Tiens-toi à un appui pour les exercices sur une jambe. Pour le cardio, le vélo évite les impacts.',
    ],
  },
}

const IMPACTS = {
  TENDINOPATHY: 'Tendinopathie : évite les à-coups et les fortes tensions, et ne monte la charge que très progressivement.',
  FRACTURE_REHAB: `Fracture en consolidation : attends le feu vert de ton ${PRO} avant de charger cette zone.`,
  TEAR: `Déchirure ou élongation : pas d'étirement forcé ni de mouvement explosif, et une reprise validée par ton ${PRO}.`,
  SPRAIN_SEQUELA: "Instabilité : cherche d'abord des appuis stables et un mouvement lent, avant la charge.",
  CHRONIC_PAIN: "Douleur chronique : adapte l'amplitude et garde une intensité qui n'aggrave pas la gêne le lendemain.",
  STIFFNESS: 'Raideur : ajoute quelques minutes de mobilité douce avant la séance, sans forcer.',
  COMPENSATION: 'Compensation : travaille un côté à la fois avec une charge légère, et arrête la série quand le mouvement se déforme.',
  CHRONIC_FATIGUE: "Fatigue chronique : retire une série par exercice et garde de la marge plutôt que d'aller au bout.",
  MEDICAL_RESTRICTION: `Restriction médicale : les consignes de ton ${PRO} passent avant les miennes.`,
}

const CATEGORIES = ['pectoraux', 'epaules', 'dos', 'jambes', 'bras']

const SIDES = { LEFT: ' gauche', RIGHT: ' droit' }

const isActive = (injury) => injury.status !== 'LEGACY'

export const knownInjuries = (profile) =>
  (Array.isArray(profile?.injuries_list) ? profile.injuries_list : []).filter((injury) => ZONES[injury?.zone])

export function injuryLabel(injury) {
  // « côté » évite d'accorder gauche et droit avec chaque zone.
  const side = SIDES[injury.side] ? `, côté${SIDES[injury.side]}` : ''
  return `${ZONES[injury.zone].label}${side}${isActive(injury) ? '' : ' (ancien)'}`
}

export function zoneAdvice(injury) {
  const zone = ZONES[injury.zone]
  return { label: injuryLabel(injury), avoided: zone.avoided, tips: zone.tips, impact: IMPACTS[injury.specificImpact] || null }
}

/**
 * Contraintes concernées par un exercice.
 * `avoid` : le générateur l'écarte ; `adapt` : il sollicite la zone.
 */
export function exerciseInjuries(exercise, profile) {
  // Exercice hors catalogue : sans catégorie, on cherche dans toutes, pour ne pas rater une zone fragile.
  const patterns = exercise.category
    ? classifyExercise(exercise)
    : CATEGORIES.flatMap((category) => classifyExercise({ ...exercise, category }))
  const name = strip(exercise.name)
  return knownInjuries(profile).flatMap((injury) => {
    const rules = injuryRules([injury])
    const avoid = rules.keywords.some((k) => name.includes(k)) || patterns.some((p) => rules.patterns.has(p))
    const adapt = patterns.some((p) => ZONES[injury.zone].stressed.includes(p))
    if (!avoid && !adapt) return []
    return [{ injury, level: avoid ? 'avoid' : 'adapt', active: isActive(injury) }]
  })
}

/**
 * Raison de ne pas augmenter la difficulté d'un exercice, ou null.
 * Les contraintes anciennes (séquelles) ne bloquent pas la progression.
 */
export function progressionCaution(exercise, profile) {
  const active = exerciseInjuries(exercise, profile).filter((c) => c.active)
  if (active.length > 0) return `cet exercice sollicite une zone fragile (${active.map((c) => injuryLabel(c.injury)).join(' ; ')})`
  return fragileFor(profile, [])
}

/** Même chose pour une liste de zones, quel que soit l'exercice. */
export function fragileFor(profile, zones) {
  const active = knownInjuries(profile).filter(isActive)
  const concerned = active.filter((i) => zones.includes(i.zone))
  if (concerned.length > 0) return `tu as une zone fragile (${concerned.map(injuryLabel).join(' ; ')})`
  const restricted = active.some((i) => i.specificImpact === 'MEDICAL_RESTRICTION')
  return restricted ? `tu as une restriction médicale, demande d'abord l'accord de ton ${PRO}` : null
}

/**
 * Exercices du même type, réalisables sur un des lieux du profil et gardés malgré les
 * contraintes. Ceux que l'utilisateur fait déjà passent en premier, puis les noms les
 * plus courts, qui sont en général les versions de base.
 */
export function alternatives({ exercise, profile, catalog, familiar = [], count = 3 }) {
  const wanted = classifyExercise(exercise).filter((p) => p !== 'stretch')
  const places = trainingLocations(profile)
  const found = new Map()
  for (const place of places.length > 0 ? places : [null]) {
    const { pool } = buildPool(catalog, profileAt(profile, place))
    for (const pattern of wanted) for (const ex of pool[pattern] || []) found.set(ex.name, ex)
  }
  found.delete(exercise.name)
  const known = new Set(familiar)
  return [...found.keys()]
    .sort((a, b) => known.has(b) - known.has(a) || a.length - b.length || a.localeCompare(b))
    .slice(0, count)
}
