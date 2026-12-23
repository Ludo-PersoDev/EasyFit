// Générateur de programmes à partir de modèles, sans IA.
//
// Chaque séance est décrite par des « créneaux » (poussée horizontale, tirage
// vertical, squat...). Le moteur remplit chaque créneau avec un exercice du
// catalogue compatible avec le lieu, le matériel et les blessures du profil, puis fixe
// séries, répétitions et repos selon l'orientation choisie.
//
// Le résultat a le même format que l'ancienne réponse de Gemini :
// [{ title, exercises: [{ exercise_name, sets, reps, duration_minutes,
//    distance_km, rest_seconds, is_cardio, is_superset }] }]

import { strip, availableEquipment, isEquipmentOk, isLightLoad, profileAt, trainingLocations, usesLoad, TRAINING_LOCATIONS } from './equipment.js'

// ---------------------------------------------------------------------------
// Utilitaires
// ---------------------------------------------------------------------------

const hasAny = (text, keywords) => keywords.some((k) => text.includes(k))
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))

function shuffle(list, random) {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ---------------------------------------------------------------------------
// Blessures : zone -> mouvements à éviter
// ---------------------------------------------------------------------------

const JUMP_KEYWORDS = ['saut', 'jump', 'burpee', 'sauté', 'saute', 'plyo', 'box jump', 'corde a sauter', 'skipping']

const INJURY_EXCLUSIONS = {
  NECK: { patterns: [], keywords: ['shrug', 'haussement', 'nuque', 'behind neck', 'neck'] },
  SHOULDER: {
    patterns: ['push_vertical'],
    keywords: ['dips', 'dip ', 'upright', 'menton', 'nuque', 'behind neck', 'overhead', 'snatch', 'arraché', 'arrache'],
  },
  ELBOW_WRIST: { patterns: [], keywords: ['barre au front', 'skull', 'dips', 'french press', 'poignet', 'wrist'] },
  LUMBAR: {
    patterns: [],
    keywords: ['souleve de terre', 'deadlift', 'good morning', 'rowing barre', 'bent over', 'penche', 'clean', 'snatch', 'swing'],
  },
  HIP: { patterns: [], keywords: ['fente', 'lunge', 'pistol', 'sumo', 'split squat', 'bulgare', 'bulgarian'] },
  KNEE: { patterns: [], keywords: [...JUMP_KEYWORDS, 'fente', 'lunge', 'pistol', 'bulgare', 'bulgarian', 'sissy'] },
  ANKLE_FOOT: { patterns: [], keywords: [...JUMP_KEYWORDS, 'course', 'running', 'run ', 'sprint'] },
}

function injuryRules(injuries) {
  const patterns = new Set()
  const keywords = new Set()
  const zones = new Set()
  for (const injury of Array.isArray(injuries) ? injuries : []) {
    const rule = INJURY_EXCLUSIONS[injury?.zone]
    if (!rule) continue
    zones.add(injury.zone)
    rule.patterns.forEach((p) => patterns.add(p))
    rule.keywords.forEach((k) => keywords.add(strip(k)))
  }
  return { patterns, keywords: [...keywords], zones }
}

// ---------------------------------------------------------------------------
// Classification des exercices du catalogue en schémas de mouvement
// ---------------------------------------------------------------------------

const PATTERNS = {
  push_horizontal: {
    categories: ['pectoraux', 'chest'],
    keywords: ['developpe', 'pompe', 'push-up', 'push up', 'pushup', 'bench press', 'press'],
    compound: true,
  },
  chest_iso: { categories: ['pectoraux', 'chest'], keywords: ['ecarte', 'fly', 'butterfly', 'pull-over', 'pullover'] },
  push_vertical: {
    categories: ['epaules', 'shoulders'],
    keywords: ['developpe', 'militaire', 'press', 'overhead', 'arnold', 'pike'],
    compound: true,
  },
  shoulder_iso: {
    categories: ['epaules', 'shoulders'],
    keywords: ['elevation', 'raise', 'oiseau', 'face pull', 'rear delt'],
  },
  pull_horizontal: {
    categories: ['dos', 'back'],
    keywords: ['rowing', 'row', 'tirage horizontal', 'inverted', 'australian'],
    compound: true,
  },
  pull_vertical: {
    categories: ['dos', 'back'],
    keywords: ['traction', 'pull-up', 'pull up', 'pullup', 'chin', 'tirage vertical', 'pulldown', 'lat '],
    compound: true,
  },
  squat: {
    categories: ['jambes', 'legs'],
    keywords: ['squat', 'fente', 'lunge', 'presse', 'leg press', 'step-up', 'step up', 'pistol', 'bulgare', 'bulgarian'],
    compound: true,
  },
  hinge: {
    categories: ['jambes', 'legs', 'dos', 'back'],
    keywords: ['souleve', 'deadlift', 'hip thrust', 'pont', 'bridge', 'good morning', 'swing', 'romanian', 'roumain'],
    compound: true,
  },
  leg_iso: {
    categories: ['jambes', 'legs'],
    keywords: ['leg curl', 'leg extension', 'extension', 'curl', 'adduct', 'abduct', 'kickback'],
  },
  biceps: { categories: ['bras', 'arms'], keywords: ['curl', 'biceps'] },
  triceps: {
    categories: ['bras', 'arms'],
    keywords: ['extension', 'triceps', 'dips', 'kickback', 'barre au front', 'skull', 'french', 'diamond', 'diamant'],
  },
  calves: { categories: ['mollets', 'calves'], keywords: [] },
  core: { categories: ['abdominaux', 'abs'], keywords: [] },
  cardio: { categories: ['cardio'], keywords: [] },
  stretch: { categories: ['etirements', 'stretching'], keywords: [] },
}

export function classifyExercise(exercise) {
  const name = strip(exercise.name)
  const category = strip(exercise.category)
  const matches = []
  for (const [pattern, def] of Object.entries(PATTERNS)) {
    if (!def.categories.includes(category)) continue
    if (def.keywords.length === 0 || hasAny(name, def.keywords)) matches.push(pattern)
  }
  return matches
}

// ---------------------------------------------------------------------------
// Paramètres d'entraînement par orientation
// ---------------------------------------------------------------------------

const SCHEMES = {
  HYPERTROPHY: {
    label: 'Hypertrophie',
    compound: { sets: 4, reps: 8, rest: 90 },
    isolation: { sets: 3, reps: 12, rest: 60 },
    minutesPerExercise: 8,
  },
  PURE_STRENGTH: {
    label: 'Force',
    compound: { sets: 5, reps: 5, rest: 180 },
    isolation: { sets: 3, reps: 6, rest: 120 },
    minutesPerExercise: 13,
  },
  GENERAL: {
    label: 'Renforcement',
    compound: { sets: 3, reps: 10, rest: 75 },
    isolation: { sets: 3, reps: 12, rest: 60 },
    minutesPerExercise: 7,
  },
}

const LIGHT_LOAD_SCHEME = { reps: 15, rest: 75 }

const LEVEL_SET_DELTA = { BEGINNER: -1, INTERMEDIATE: 0, ADVANCED: 1 }

// Ordre de priorité des créneaux : les premiers sont toujours gardés,
// les suivants seulement si la durée le permet.
const STRENGTH_SPLITS = {
  FULL_A: { title: 'Full body A', slots: ['squat', 'push_horizontal', 'pull_horizontal', 'hinge', 'push_vertical', 'core', 'biceps', 'triceps', 'calves'] },
  FULL_B: { title: 'Full body B', slots: ['hinge', 'pull_vertical', 'push_vertical', 'squat', 'push_horizontal', 'core', 'shoulder_iso', 'leg_iso', 'biceps'] },
  FULL_C: { title: 'Full body C', slots: ['squat', 'pull_vertical', 'push_horizontal', 'hinge', 'pull_horizontal', 'core', 'triceps', 'calves', 'shoulder_iso'] },
  UPPER: { title: 'Haut du corps', slots: ['push_horizontal', 'pull_horizontal', 'push_vertical', 'pull_vertical', 'shoulder_iso', 'biceps', 'triceps', 'chest_iso'] },
  LOWER: { title: 'Bas du corps', slots: ['squat', 'hinge', 'leg_iso', 'calves', 'core', 'squat', 'hinge'] },
  PUSH: { title: 'Push (poussée)', slots: ['push_horizontal', 'push_vertical', 'chest_iso', 'triceps', 'shoulder_iso', 'push_horizontal', 'triceps'] },
  PULL: { title: 'Pull (tirage)', slots: ['pull_vertical', 'pull_horizontal', 'hinge', 'biceps', 'shoulder_iso', 'pull_horizontal', 'biceps'] },
  LEGS: { title: 'Legs (jambes)', slots: ['squat', 'hinge', 'leg_iso', 'calves', 'core', 'squat', 'leg_iso'] },
}

function strengthRotation(count) {
  if (count <= 3) return ['FULL_A', 'FULL_B', 'FULL_C']
  if (count === 4) return ['UPPER', 'LOWER']
  return ['PUSH', 'PULL', 'LEGS', 'UPPER', 'LOWER']
}

// Orientation « Mixte » : enchaînement de types de séances selon l'objectif du profil.
const MIXED_ROTATIONS = {
  HYPERTROPHY: ['HYPERTROPHY'],
  STRENGTH: ['PURE_STRENGTH'],
  WEIGHT_LOSS: ['HIIT', 'GENERAL', 'RUNNING_CARDIO'],
  ENDURANCE: ['RUNNING_CARDIO', 'GENERAL', 'RUNNING_CARDIO', 'MOBILITY'],
  HEALTH: ['GENERAL', 'RUNNING_CARDIO', 'MOBILITY'],
}

// À la maison seulement, la course d'un programme mixte devient un circuit cardio.
// L'orientation « Course » choisie explicitement reste respectée.
function mixedRotation(profile, locations) {
  const kinds = MIXED_ROTATIONS[profile?.goal] || MIXED_ROTATIONS.HEALTH
  if (locations.length !== 1 || locations[0] !== 'HOME') return kinds
  return kinds.map((kind) => (kind === 'RUNNING_CARDIO' ? 'HIIT' : kind))
}

// Choisit le lieu de chaque séance quand il y en a plusieurs : la course se fait
// dehors si possible, sinon en salle ; le reste alterne entre maison et salle.
function locationPicker(locations) {
  const indoor = locations.filter((l) => l !== 'OUTDOOR')
  const others = indoor.length > 0 ? indoor : locations
  let index = 0
  return (kind) => {
    if (kind === 'RUNNING_CARDIO') return ['OUTDOOR', 'GYM', 'HOME'].find((l) => locations.includes(l))
    // Décalage à chaque tour (maison, salle, salle, maison) pour ne pas lier un lieu
    // à un type de séance, ex. toujours le haut du corps à la maison.
    const i = index++
    return others[(i + Math.floor(i / others.length)) % others.length]
  }
}

// Cardio léger d'échauffement réalisable sur le lieu d'entraînement.
const WARMUP_ACTIVITY = {
  HOME: 'marche sur place, montées de genoux',
  OUTDOOR: 'marche rapide, footing',
  GYM: 'vélo, rameur, tapis',
}
const warmupActivity = (profile) => WARMUP_ACTIVITY[profile?.location] || 'marche, footing'

// ---------------------------------------------------------------------------
// Construction des lignes
// ---------------------------------------------------------------------------

const strengthLine = (name, { sets, reps, rest }, isSuperset = false) => ({
  exercise_name: name,
  sets,
  reps,
  duration_minutes: null,
  distance_km: null,
  rest_seconds: rest,
  is_cardio: false,
  is_superset: isSuperset,
})

const cardioLine = (name, minutes, rest = 0) => ({
  exercise_name: name,
  sets: 0,
  reps: 0,
  duration_minutes: minutes,
  distance_km: null,
  rest_seconds: rest,
  is_cardio: true,
  is_superset: false,
})

// Sélectionne les exercices du catalogue compatibles, indexés par schéma.
function buildPool(exercises, profile) {
  const available = availableEquipment(profile)
  const injuries = injuryRules(profile?.injuries_list)
  const pool = {}
  for (const ex of exercises || []) {
    if (!ex?.name) continue
    if (!isEquipmentOk(ex, available)) continue
    const name = strip(ex.name)
    if (injuries.keywords.some((k) => name.includes(k))) continue
    for (const pattern of classifyExercise(ex)) {
      if (injuries.patterns.has(pattern)) continue
      ;(pool[pattern] ||= []).push(ex)
    }
  }
  const hasLoadEquipment = profile?.location === 'GYM' || (profile?.equipment_access || []).length > 0
  return { pool, injuries, hasLoadEquipment }
}

// Choisit un exercice pour un créneau, en évitant les doublons dans la séance
// puis dans le programme ; les exercices avec charge sont privilégiés pour les
// mouvements de base quand le profil a du matériel.
function pick(pattern, ctx, usedInSession) {
  const candidates = ctx.pool[pattern] || []
  if (candidates.length === 0) return null
  const fresh = candidates.filter((ex) => !usedInSession.has(ex.name))
  if (fresh.length === 0) return null
  const neverUsed = fresh.filter((ex) => !ctx.usedInProgram.has(ex.name))
  let list = neverUsed.length > 0 ? neverUsed : fresh
  if (PATTERNS[pattern]?.compound && ctx.hasLoadEquipment) {
    const loaded = list.filter(usesLoad)
    if (loaded.length > 0) list = loaded
  }
  const choice = shuffle(list, ctx.random)[0]
  usedInSession.add(choice.name)
  ctx.usedInProgram.add(choice.name)
  return choice
}

function warmup(ctx) {
  const lines = [cardioLine(`Échauffement cardio léger (${warmupActivity(ctx.profile)})`, 5)]
  const usedInSession = new Set()
  const mobility = pick('stretch', ctx, usedInSession)
  if (mobility) lines.push(strengthLine(mobility.name, { sets: 1, reps: 10, rest: 0 }))
  return lines
}

function cooldown(ctx, count = 2) {
  const lines = []
  const usedInSession = new Set()
  for (let i = 0; i < count; i++) {
    const ex = pick('stretch', ctx, usedInSession)
    if (ex) lines.push(strengthLine(ex.name, { sets: 1, reps: 10, rest: 0 }))
  }
  return lines
}

function strengthSession(splitKey, schemeKey, ctx) {
  const split = STRENGTH_SPLITS[splitKey]
  const scheme = SCHEMES[schemeKey]
  const delta = LEVEL_SET_DELTA[ctx.profile?.level_strength] ?? 0
  const mainMinutes = Math.max(10, ctx.duration - 12)
  const target = clamp(Math.round(mainMinutes / scheme.minutesPerExercise), 2, split.slots.length)

  const lines = [...warmup(ctx)]
  const usedInSession = new Set()
  let added = 0
  for (const slot of split.slots) {
    if (added >= target) break
    const ex = pick(slot, ctx, usedInSession)
    if (!ex) continue
    let base = PATTERNS[slot]?.compound ? scheme.compound : scheme.isolation
    // Charge disponible trop légère pour des séries courtes : on compense en répétitions.
    if (PATTERNS[slot]?.compound && isLightLoad(ex, ctx.profile)) {
      base = { ...base, reps: LIGHT_LOAD_SCHEME.reps, rest: Math.min(base.rest, LIGHT_LOAD_SCHEME.rest) }
    }
    const sets = clamp(base.sets + (PATTERNS[slot]?.compound ? delta : Math.min(delta, 0)), 2, 6)
    lines.push(strengthLine(ex.name, { ...base, sets }))
    added++
  }
  lines.push(...cooldown(ctx))
  return { title: `${split.title} · ${scheme.label}`, exercises: lines }
}

// Séances de course : chaque étape du fractionné est une ligne distincte.
const RUNNING_TYPES = ['ENDURANCE', 'INTERVALS', 'TEMPO', 'LONG']

function runningSession(index, ctx) {
  const level = ctx.profile?.level_cardio || 'INTERMEDIATE'
  const lowImpact = ctx.injuries.zones.has('ANKLE_FOOT') || ctx.injuries.zones.has('KNEE')
  const inGym = ctx.profile?.location === 'GYM'
  // En salle, « tapis » et « appartement » évitent aussi de lancer le suivi GPS.
  const run = inGym ? 'Course sur tapis' : 'Course'
  const bike = inGym ? "Vélo d'appartement" : 'Vélo'
  const activity = lowImpact ? bike : run
  const onTreadmill = inGym ? ' sur tapis' : ''
  const warm = 10
  const cool = 5
  const main = Math.max(10, ctx.duration - warm - cool)
  const type = RUNNING_TYPES[index % RUNNING_TYPES.length]
  const lines = [cardioLine(`Échauffement · ${activity}, allure lente`, warm)]
  let title

  if (type === 'INTERVALS') {
    const work = level === 'BEGINNER' ? 1 : level === 'ADVANCED' ? 2 : 1.5
    const recover = level === 'ADVANCED' ? 1 : work
    const maxReps = level === 'BEGINNER' ? 8 : level === 'ADVANCED' ? 12 : 10
    const reps = clamp(Math.floor(main / (work + recover)), 3, maxReps)
    for (let i = 1; i <= reps; i++) {
      lines.push(cardioLine(`Fractionné ${i}/${reps} · ${activity}, allure rapide`, work))
      lines.push(cardioLine(`Récupération ${i}/${reps} · trot ou marche${onTreadmill}`, recover))
    }
    title = `Fractionné court · ${activity}`
  } else if (type === 'TEMPO') {
    const blocks = level === 'BEGINNER' ? 2 : 3
    const blockMin = Math.max(3, Math.floor((main - (blocks - 1) * 2) / blocks))
    for (let i = 1; i <= blocks; i++) {
      lines.push(cardioLine(`Allure soutenue ${i}/${blocks} · ${activity}`, blockMin))
      if (i < blocks) lines.push(cardioLine(`Récupération ${i} · ${activity}, allure lente`, 2))
    }
    title = `Tempo · ${activity}`
  } else if (type === 'LONG') {
    lines.push(cardioLine(`Sortie longue · ${activity} en aisance respiratoire`, main))
    title = `Sortie longue · ${activity}`
  } else {
    lines.push(cardioLine(`Endurance fondamentale · ${activity}`, main))
    title = `Endurance · ${activity}`
  }

  lines.push(cardioLine(`Retour au calme · marche${onTreadmill}`, cool))
  lines.push(...cooldown(ctx, 2))
  return { title, exercises: lines }
}

// Circuit : les exercices s'enchaînent (super-set) avec un repos en fin de tour.
const HIIT_SLOTS = ['squat', 'push_horizontal', 'core', 'hinge', 'pull_horizontal', 'cardio', 'push_vertical', 'core']

function hiitSession(ctx) {
  const level = ctx.profile?.level_cardio || 'INTERMEDIATE'
  const rounds = level === 'BEGINNER' ? 3 : level === 'ADVANCED' ? 5 : 4
  const stations = clamp(Math.round((ctx.duration - 10) / (rounds * 1.5)), 4, HIIT_SLOTS.length)
  const lines = [...warmup(ctx)]
  const usedInSession = new Set()
  const circuit = []
  for (const slot of HIIT_SLOTS) {
    if (circuit.length >= stations) break
    const ex = pick(slot, ctx, usedInSession)
    if (ex) circuit.push(ex)
  }
  circuit.forEach((ex, i) => {
    const last = i === circuit.length - 1
    lines.push(strengthLine(ex.name, { sets: rounds, reps: 15, rest: last ? 60 : 0 }, i > 0))
  })
  lines.push(...cooldown(ctx))
  return { title: `HIIT · circuit ${rounds} tours`, exercises: lines }
}

function mobilitySession(ctx) {
  const count = clamp(Math.round(ctx.duration / 4), 4, 15)
  const lines = [cardioLine(`Mise en route · ${warmupActivity(ctx.profile)}`, 5)]
  const usedInSession = new Set()
  const slots = ['stretch', 'stretch', 'core', 'stretch']
  for (let i = 0; lines.length - 1 < count && i < count * 3; i++) {
    const ex = pick(slots[i % slots.length], ctx, usedInSession)
    if (ex) lines.push(strengthLine(ex.name, { sets: 2, reps: 10, rest: 30 }))
  }
  return { title: 'Mobilité & récupération', exercises: lines }
}

// ---------------------------------------------------------------------------
// Point d'entrée
// ---------------------------------------------------------------------------

/**
 * @param {object} params
 * @param {object} params.profile ligne de la table profiles
 * @param {Array} params.exercises catalogue (id, name, category, equipment, muscle_group)
 * @param {string[]} [params.locations] lieux à utiliser, par défaut ceux du profil
 * @param {string} params.sessionType MIXED | HYPERTROPHY | PURE_STRENGTH | RUNNING_CARDIO | MOBILITY | HIIT
 * @param {number} params.sessionsCount 1 à 7
 * @param {number} params.duration durée visée par séance, en minutes
 * @param {() => number} [params.random] générateur aléatoire (pour les tests)
 * @returns {Array<{title: string, location: string|null, exercises: Array}>}
 */
export function generatePrograms({ profile, exercises, locations = trainingLocations(profile), sessionType, sessionsCount, duration, random = Math.random }) {
  const count = clamp(Number(sessionsCount) || 3, 1, 7)
  const shared = {
    duration: clamp(Number(duration) || 45, 20, 120),
    random,
    usedInProgram: new Set(),
  }
  // Un contexte par lieu : une séance ne mélange jamais le matériel de deux endroits.
  const contexts = new Map()
  const contextAt = (location) => {
    if (!contexts.has(location)) {
      const local = profileAt(profile, location)
      contexts.set(location, { ...shared, profile: local, ...buildPool(exercises, local) })
    }
    return contexts.get(location)
  }
  const pickLocation = locationPicker(locations)

  const kinds =
    sessionType === 'MIXED'
      ? mixedRotation(profile, locations)
      : [sessionType || 'GENERAL']

  // Nombre de séances de musculation dans le programme, pour choisir le découpage.
  const strengthKinds = ['HYPERTROPHY', 'PURE_STRENGTH', 'GENERAL']
  const strengthCount = Array.from({ length: count }, (_, i) => kinds[i % kinds.length]).filter((k) =>
    strengthKinds.includes(k),
  ).length
  const rotation = strengthRotation(strengthCount)

  const sessions = []
  let strengthIndex = 0
  let runningIndex = 0
  for (let i = 0; i < count; i++) {
    const kind = kinds[i % kinds.length]
    const location = pickLocation(kind) ?? null
    const ctx = contextAt(location)
    let session
    if (strengthKinds.includes(kind)) {
      session = strengthSession(rotation[strengthIndex++ % rotation.length], kind, ctx)
    } else if (kind === 'RUNNING_CARDIO') {
      session = runningSession(runningIndex++, ctx)
    } else if (kind === 'HIIT') {
      session = hiitSession(ctx)
    } else if (kind === 'MOBILITY') {
      session = mobilitySession(ctx)
    }
    if (!session) continue
    const place = locations.length > 1 && TRAINING_LOCATIONS.find((l) => l.value === location)
    sessions.push({ ...session, title: place ? `${session.title} · ${place.short}` : session.title, location })
  }

  // Numérote les séances qui portent le même titre (ex. deux « Haut du corps »).
  const seen = {}
  for (const s of sessions) {
    seen[s.title] = (seen[s.title] || 0) + 1
  }
  const counter = {}
  for (const s of sessions) {
    if (seen[s.title] > 1) {
      counter[s.title] = (counter[s.title] || 0) + 1
      s.title = `${s.title} (${counter[s.title]})`
    }
  }

  return sessions.filter((s) => s.exercises.some((e) => !e.exercise_name.startsWith('Échauffement')))
}
