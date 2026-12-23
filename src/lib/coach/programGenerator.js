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

import { estimateSeconds, lineSeconds } from './duration.js'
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

export function injuryRules(injuries) {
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

// Le catalogue n'a pas de catégorie « Etirements » : on les reconnaît à leur nom, et
// ils ne servent jamais d'exercice de renforcement.
const STRETCH_NAME =
  /stretch|etirement|mobility|cat-cow|vache et le chat|child's pose|position de l'enfant|cobra|happy baby|90\/90 hip|rotation thoracique|thoracic rotation|livre ouvert|sit & reach|toucher des orteils|dislocations|balancements de jambe|hip circles|wall angels|glissements muraux|deroule du buste|rock backs|squat breathing/

export function classifyExercise(exercise) {
  const name = strip(exercise.name)
  if (STRETCH_NAME.test(name)) return ['stretch']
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

export const SCHEMES = {
  HYPERTROPHY: {
    label: 'Hypertrophie',
    compound: { sets: 4, reps: 8, rest: 90 },
    isolation: { sets: 3, reps: 12, rest: 60 },
  },
  PURE_STRENGTH: {
    label: 'Force',
    compound: { sets: 5, reps: 5, rest: 180 },
    isolation: { sets: 3, reps: 6, rest: 120 },
  },
  GENERAL: {
    label: 'Renforcement',
    compound: { sets: 3, reps: 10, rest: 75 },
    isolation: { sets: 3, reps: 12, rest: 60 },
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
// Ajustements d'après le questionnaire de création de programme
// ---------------------------------------------------------------------------

/**
 * Réponses : { activity: 'REGULAR' | 'WEEKS' | 'MONTHS' | 'NEW',
 *              energy: 'LOW' | 'NORMAL' | 'HIGH', pain_zones: string[] }
 * - `gentle` : reprise après des mois ou débutant, donc niveau débutant et pas de force pure ;
 * - `setsDelta` : séries ajoutées ou retirées aux mouvements de base.
 */
function adjustments(profile, answers) {
  const gentle = ['MONTHS', 'NEW'].includes(answers?.activity)
  let setsDelta = gentle ? -1 : LEVEL_SET_DELTA[profile?.level_strength] ?? 0
  if (answers?.activity === 'WEEKS') setsDelta -= 1
  if (answers?.energy === 'LOW') setsDelta -= 1
  if (answers?.energy === 'HIGH' && !gentle && answers?.activity !== 'WEEKS') setsDelta += 1
  return { gentle, setsDelta: clamp(setsDelta, -2, 2) }
}

// Les douleurs du moment s'ajoutent aux contraintes du profil.
const withPainZones = (profile, zones) => ({
  ...profile,
  injuries_list: [...(profile?.injuries_list || []), ...(zones || []).map((zone) => ({ zone }))],
})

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
export function buildPool(exercises, profile) {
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
// `reserve: false` laisse l'appelant déclarer les exercices réellement gardés.
function pick(pattern, ctx, usedInSession, { reserve = true } = {}) {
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
  if (reserve) ctx.usedInProgram.add(choice.name)
  return choice
}

const warmupMinutes = (duration) => (duration <= 10 ? 2 : duration <= 20 ? 3 : 5)

function warmup(ctx) {
  const lines = [cardioLine(`Échauffement cardio léger (${warmupActivity(ctx.profile)})`, warmupMinutes(ctx.duration))]
  const usedInSession = new Set()
  if (ctx.duration <= 20) return lines
  const mobility = pick('stretch', ctx, usedInSession)
  if (mobility) lines.push(strengthLine(mobility.name, { sets: 1, reps: 10, rest: 0 }))
  return lines
}

// Longue séance qui n'a plus d'exercices ou de séries à ajouter : on finit en cardio léger.
function cardioFiller(seconds, ctx) {
  const minutes = Math.floor(seconds / 60)
  return minutes >= 5 ? [cardioLine(`Cardio modéré (${warmupActivity(ctx.profile)})`, minutes)] : []
}

function cooldown(ctx, count = ctx.duration <= 10 ? 0 : ctx.duration <= 20 ? 1 : 2) {
  const lines = []
  const usedInSession = new Set()
  for (let i = 0; i < count; i++) {
    const ex = pick('stretch', ctx, usedInSession)
    if (ex) lines.push(strengthLine(ex.name, { sets: 1, reps: 10, rest: 0 }))
  }
  return lines
}

// Nombre d'exercices en dessous duquel on préfère raccourcir les séries et les repos.
const minExercises = (duration) => (duration <= 10 ? 2 : duration < 45 ? 3 : 4)

function strengthSession(splitKey, schemeKey, ctx) {
  const split = STRENGTH_SPLITS[splitKey]
  const scheme = SCHEMES[schemeKey]
  const { setsDelta } = ctx.adjust
  const head = warmup(ctx)
  const tail = cooldown(ctx)
  const budget = ctx.duration * 60 - estimateSeconds([...head, ...tail])

  const usedInSession = new Set()
  const candidates = []
  for (const slot of split.slots) {
    const ex = pick(slot, ctx, usedInSession, { reserve: false })
    if (!ex) continue
    const compound = Boolean(PATTERNS[slot]?.compound)
    let base = compound ? scheme.compound : scheme.isolation
    // Charge disponible trop légère pour des séries courtes : on compense en répétitions.
    if (compound && isLightLoad(ex, ctx.profile)) {
      base = { ...base, reps: LIGHT_LOAD_SCHEME.reps, rest: Math.min(base.rest, LIGHT_LOAD_SCHEME.rest) }
    }
    const sets = clamp(base.sets + (compound ? setsDelta : Math.min(setsDelta, 0)), 2, 6)
    candidates.push(strengthLine(ex.name, { ...base, sets }))
  }

  // Séance courte : moins de séries, puis des repos plus courts, pour garder assez d'exercices.
  const shorten = (line, { cut, rest }) => ({
    ...line,
    sets: Math.max(2, line.sets - cut),
    rest_seconds: Math.max(Math.min(line.rest_seconds, 45), Math.round((line.rest_seconds * rest) / 15) * 15),
  })
  const options = [
    { cut: 0, rest: 1 },
    { cut: 1, rest: 1 },
    { cut: 2, rest: 1 },
    { cut: 2, rest: 0.75 },
    { cut: 4, rest: 0.75 },
    { cut: 4, rest: 0.5 },
  ]
  const wanted = Math.min(minExercises(ctx.duration), candidates.length)
  const fits = (option) =>
    estimateSeconds(candidates.slice(0, wanted).map((line) => shorten(line, option))) <= budget
  const option = options.find(fits) || options[options.length - 1]

  const main = []
  let used = 0
  for (const candidate of candidates) {
    const line = shorten(candidate, option)
    const cost = lineSeconds(line)
    if (main.length > 0 && used + cost > budget) break
    main.push(line)
    used += cost
  }

  // Temps restant : on ajoute des séries, en commençant par les mouvements prioritaires.
  const extraSets = setsDelta < 0 ? -setsDelta : 2
  const maxSets = main.map((line, i) => clamp(candidates[i].sets + extraSets, line.sets, 6))
  for (let added = true; added; ) {
    added = false
    main.forEach((line, i) => {
      const cost = line.reps * 3 + line.rest_seconds
      if (line.sets >= maxSets[i] || used + cost > budget) return
      line.sets++
      used += cost
      added = true
    })
  }

  main.forEach((line) => ctx.usedInProgram.add(line.exercise_name))
  main.push(...cardioFiller(budget - used, ctx))
  return { title: `${split.title} · ${scheme.label}`, exercises: [...head, ...main, ...tail] }
}

// Séances de course : chaque étape du fractionné est une ligne distincte.
const RUNNING_TYPES = ['ENDURANCE', 'INTERVALS', 'TEMPO', 'LONG']

function runningSession(index, ctx) {
  const level = ctx.cardioLevel
  const lowImpact = ctx.injuries.zones.has('ANKLE_FOOT') || ctx.injuries.zones.has('KNEE')
  const inGym = ctx.profile?.location === 'GYM'
  // En salle, « tapis » et « appartement » évitent aussi de lancer le suivi GPS.
  const run = inGym ? 'Course sur tapis' : 'Course'
  const bike = inGym ? "Vélo d'appartement" : 'Vélo'
  const activity = lowImpact ? bike : run
  const onTreadmill = inGym ? ' sur tapis' : ''
  const tail = cooldown(ctx)
  // Minutes entières pour les étapes, étirements déduits.
  const total = Math.floor(ctx.duration - estimateSeconds(tail) / 60)
  const warm = clamp(Math.round(total * 0.2), 2, 10)
  const cool = clamp(Math.round(total * 0.1), 1, 5)
  const main = total - warm - cool
  // En reprise, on alterne seulement endurance et fractionné court.
  const types = ctx.adjust.gentle ? RUNNING_TYPES.slice(0, 2) : RUNNING_TYPES
  const type = types[index % types.length]
  const lines = [cardioLine(`Échauffement · ${activity}, allure lente`, warm)]
  let title

  if (type === 'INTERVALS') {
    const work = level === 'BEGINNER' ? 1 : level === 'ADVANCED' ? 2 : 1.5
    const recover = level === 'ADVANCED' ? 1 : work
    const maxReps = level === 'BEGINNER' ? 8 : level === 'ADVANCED' ? 12 : 10
    const reps = clamp(Math.floor(main / (work + recover)), 2, maxReps)
    for (let i = 1; i <= reps; i++) {
      lines.push(cardioLine(`Fractionné ${i}/${reps} · ${activity}, allure rapide`, work))
      lines.push(cardioLine(`Récupération ${i}/${reps} · ${lowImpact ? `${activity}, allure lente` : `trot ou marche${onTreadmill}`}`, recover))
    }
    const left = Math.floor(main - reps * (work + recover))
    if (left > 0) lines.push(cardioLine(`Endurance fondamentale · ${activity}`, left))
    title = `Fractionné court · ${activity}`
  } else if (type === 'TEMPO') {
    const blocks = main < 13 ? 1 : level === 'BEGINNER' || main < 20 ? 2 : 3
    const blockMin = Math.floor((main - (blocks - 1) * 2) / blocks)
    const left = main - blocks * blockMin - (blocks - 1) * 2
    if (left > 0) lines.push(cardioLine(`Mise en jambes · ${activity}, allure modérée`, left))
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
  lines.push(...tail)
  return { title, exercises: lines }
}

// Circuit : les exercices s'enchaînent (super-set) avec un repos en fin de tour.
const HIIT_SLOTS = ['squat', 'push_horizontal', 'core', 'hinge', 'pull_horizontal', 'cardio', 'push_vertical', 'core']

function hiitSession(ctx) {
  const level = ctx.cardioLevel
  const baseRounds = level === 'BEGINNER' ? 3 : level === 'ADVANCED' ? 5 : 4
  const head = warmup(ctx)
  const tail = cooldown(ctx)
  const budget = ctx.duration * 60 - estimateSeconds([...head, ...tail])

  const usedInSession = new Set()
  const stations = []
  for (const slot of HIIT_SLOTS) {
    const ex = pick(slot, ctx, usedInSession, { reserve: false })
    if (ex) stations.push(ex)
  }
  const circuit = (count, rounds) =>
    stations
      .slice(0, count)
      .map((ex, i) => strengthLine(ex.name, { sets: rounds, reps: 15, rest: i === count - 1 ? 60 : 0 }, i > 0))

  // Combinaison tours × exercices la plus proche du temps disponible, sans le dépasser.
  // À durée voisine, on reste au plus près du nombre de tours prévu pour le niveau.
  let best = null
  for (let rounds = 2; rounds <= baseRounds + 2; rounds++) {
    for (let count = Math.min(3, stations.length); count <= stations.length; count++) {
      const left = budget - estimateSeconds(circuit(count, rounds))
      const score = (left < 0 ? 10000 - left : left) + Math.abs(rounds - baseRounds) * 60
      if (!best || score < best.score) best = { score, rounds, count }
    }
  }
  stations.slice(0, best.count).forEach((ex) => ctx.usedInProgram.add(ex.name))
  const main = circuit(best.count, best.rounds)
  main.push(...cardioFiller(budget - estimateSeconds(main), ctx))
  return { title: `HIIT · circuit ${best.rounds} tours`, exercises: [...head, ...main, ...tail] }
}

function mobilitySession(ctx) {
  const lines = [cardioLine(`Mise en route · ${warmupActivity(ctx.profile)}`, warmupMinutes(ctx.duration))]
  const usedInSession = new Set()
  const slots = ['stretch', 'stretch', 'core', 'stretch']
  const budget = ctx.duration * 60
  let misses = 0
  for (let i = 0; misses < slots.length; i++) {
    const ex = pick(slots[i % slots.length], ctx, usedInSession, { reserve: false })
    if (!ex) {
      misses++
      continue
    }
    misses = 0
    const line = strengthLine(ex.name, { sets: 2, reps: 10, rest: 30 })
    if (estimateSeconds([...lines, line]) > budget) break
    lines.push(line)
    ctx.usedInProgram.add(ex.name)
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
 * @param {number} params.duration durée d'une séance en minutes, échauffement et repos compris
 * @param {object} [params.answers] réponses au questionnaire, voir adjustments()
 * @param {() => number} [params.random] générateur aléatoire (pour les tests)
 * @returns {Array<{title: string, location: string|null, exercises: Array}>}
 */
export function generatePrograms({ profile, exercises, locations = trainingLocations(profile), sessionType, sessionsCount, duration, answers, random = Math.random }) {
  const adjust = adjustments(profile, answers)
  const count = clamp(Number(sessionsCount) || 3, 1, 7)
  const shared = {
    duration: clamp(Number(duration) || 45, 10, 120),
    adjust,
    cardioLevel: adjust.gentle ? 'BEGINNER' : profile?.level_cardio || 'INTERMEDIATE',
    random,
    usedInProgram: new Set(),
  }
  // Un contexte par lieu : une séance ne mélange jamais le matériel de deux endroits.
  const contexts = new Map()
  const contextAt = (location) => {
    if (!contexts.has(location)) {
      const local = profileAt(withPainZones(profile, answers?.pain_zones), location)
      contexts.set(location, { ...shared, profile: local, ...buildPool(exercises, local) })
    }
    return contexts.get(location)
  }
  const pickLocation = locationPicker(locations)

  const requested =
    sessionType === 'MIXED'
      ? mixedRotation(profile, locations)
      : [sessionType || 'GENERAL']
  // Pas de charges maximales en reprise : du renforcement à la place.
  const kinds = requested.map((kind) => (adjust.gentle && kind === 'PURE_STRENGTH' ? 'GENERAL' : kind))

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
