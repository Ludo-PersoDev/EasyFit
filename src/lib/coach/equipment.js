// Matériel et lieu d'entraînement : décide si un exercice du catalogue est
// réalisable par l'utilisateur.
//
// Le champ `equipment` du catalogue (importé de wger) n'est pas fiable seul :
// près d'un quart des exercices n'ont aucun matériel renseigné (« Pull Ups on
// Machine », « Presse à cuisses »...) et d'autres sont classés à tort au poids
// du corps (« Tractions (prise large) »). On complète donc avec le nom, et un
// exercice sans matériel ni nom reconnu est réservé à la salle.

export const strip = (s) =>
  (s || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

// ---------------------------------------------------------------------------
// Lieux d'entraînement (profiles.training_locations, plusieurs choix possibles)
// ---------------------------------------------------------------------------

export const TRAINING_LOCATIONS = [
  { value: 'HOME', label: 'Sport chez moi', short: 'Maison', desc: 'Avec le matériel que tu as à la maison', icon: '🏠' },
  { value: 'OUTDOOR', label: 'Sport en extérieur', short: 'Extérieur', desc: 'Parc, stade, avec du matériel transportable', icon: '🌳' },
  { value: 'GYM', label: 'Sport en salle', short: 'Salle', desc: 'Machines, poulies et charges à disposition', icon: '🏋️' },
]

export const trainingLocations = (profile) => profile?.training_locations || []

// Une séance se déroule dans un seul lieu : les fonctions ci-dessous reçoivent le
// profil « sur place », avec ce lieu dans `location`.
export const profileAt = (profile, location) => ({ ...profile, location })

// Matériel trop encombrant pour être emporté dehors.
const NOT_PORTABLE = ['BARBELL', 'BENCH']

const PROFILE_EQUIPMENT = [
  'DUMBBELLS',
  'BARBELL',
  'RESISTANCE_BANDS',
  'PULLUP_BAR',
  'DIP_BARS',
  'WEIGHTED_VEST',
  'KETTLEBELL',
  'BENCH',
  'MAT',
]

// Options de matériel à proposer pour les lieux cochés. En salle, tout est disponible :
// la salle seule n'en demande aucun.
export function equipmentOptionsFor(locations, options) {
  if (locations.length === 0 || locations.includes('HOME')) return options
  if (locations.includes('OUTDOOR')) return options.filter((o) => !NOT_PORTABLE.includes(o.value))
  return []
}

// En plus des codes du profil :
// - GYM : machines, poulies et accessoires absents de la liste du profil
// - FURNITURE : chaise, table, marche... (partout sauf dehors)
// - SPACE : de quoi courir ou marcher (partout sauf à la maison)
// - POOL : piscine, jamais proposée
export function availableEquipment(profile) {
  const owned = profile?.equipment_access || []
  switch (profile?.location) {
    case 'GYM':
      return new Set([...PROFILE_EQUIPMENT, 'GYM', 'FURNITURE', 'SPACE'])
    case 'OUTDOOR':
      return new Set([...owned.filter((code) => !NOT_PORTABLE.includes(code)), 'SPACE'])
    case 'HOME':
      return new Set([...owned, 'FURNITURE'])
    default: // aucun lieu renseigné
      return new Set([...owned, 'FURNITURE', 'SPACE'])
  }
}

// ---------------------------------------------------------------------------
// Matériel requis par un exercice
// ---------------------------------------------------------------------------

const BODYWEIGHT_LABELS = ['poids du corps', 'none (bodyweight exercise)', 'none (bodyweight)']

const LABEL_TO_CODE = {
  haltere: 'DUMBBELLS',
  dumbbell: 'DUMBBELLS',
  barre: 'BARBELL',
  barbell: 'BARBELL',
  'sz-bar': 'BARBELL',
  'bande de resistance': 'RESISTANCE_BANDS',
  'resistance band': 'RESISTANCE_BANDS',
  'barre de traction': 'PULLUP_BAR',
  'pull-up bar': 'PULLUP_BAR',
  kettlebell: 'KETTLEBELL',
  banc: 'BENCH',
  'banc incline': 'BENCH',
  bench: 'BENCH',
  'incline bench': 'BENCH',
  'tapis de gym': 'MAT',
  'gym mat': 'MAT',
}

const LOADS = ['DUMBBELLS', 'BARBELL', 'KETTLEBELL']

// Règles sur le nom (sans accents, en minuscules). `A|B` : l'un ou l'autre suffit.
// `when` limite la règle selon les codes déjà déduits du champ `equipment`.
const NAME_RULES = [
  // Machines et accessoires de salle
  { test: /\bmachines?\b|\bmaquina\b|\bsmith\b|multipress|\bhack\b|hackenschmidt|pec deck|\bpendulum\b/, code: 'GYM' },
  { test: /poulie|\bpolea\b|pulley|\bcables?\b|pull ?down/, code: 'GYM', when: (c) => !c.has('RESISTANCE_BANDS') },
  { test: /presse a |leg press|leg extension|leg curl/, code: 'GYM', when: (c) => !c.has('RESISTANCE_BANDS') },
  { test: /\bassisted\b|pupitre|preacher|\bscott\b|roman chair|glute-ham|hyperextension|barre trap/, code: 'GYM' },
  { test: /\btrx\b|suspended|anneaux|\brings?\b|fingerboard|\bsloper\b/, code: 'GYM' },
  { test: /foam roll|blackroll|lax ball|\bbosu\b|\bballs?\b|ballon|flexbar|roue a|roue avec/, code: 'GYM' },
  { test: /tapis de course|treadmill|stair|elliptique|velo d'appartement|\bbike\b|cycli|sac de frappe/, code: 'GYM' },
  { test: /swim|schwimm|bobbing|kickboard|kick with board|stroke-and|wall-hold/, code: 'POOL' },

  // Matériel de la liste du profil
  {
    test: /\btractions?\b(?! australienne)|\bpull[- ]?ups?\b|\bchin[- ]?ups?\b|muscle-up|body-ups|front lever|back lever|deadhang|\bhanging\b/,
    code: 'PULLUP_BAR',
  },
  { test: /tractions? australienne|rowing inverse/, code: 'PULLUP_BAR|DIP_BARS' },
  { test: /\bdips?\b(?! (au sol|sur chaise|sur banc|entre))|barres paralleles/, code: 'DIP_BARS' },
  { test: /pompes lestees/, code: 'WEIGHTED_VEST' },
  { test: /corde a sauter|saut a la corde/, code: 'MAT' }, // option « Tapis de sol & Corde »
  { test: /elastique|\belastic\b|\bbanded\b|\bband\b(?! stretch)/, code: 'RESISTANCE_BANDS', when: (c) => !c.has('GYM') },
  { test: /haltere|dumbbell|\bdb\b/, code: 'DUMBBELLS', when: (c) => !c.has('BARBELL') && !c.has('KETTLEBELL') },
  { test: /a la barre\b|barbell|barre ez/, code: 'BARBELL', when: (c) => !c.has('PULLUP_BAR') },
  { test: /\bbancs?\b|\bbench\b|\bcouche\b|\binclined?\b|\bdecline\b/, code: 'BENCH', when: (c) => LOADS.some((l) => c.has(l)) },
  // wger ne garde qu'un matériel : « Banc » seul cache souvent des haltères.
  {
    test: /developpe|elevations?|extensions? des triceps|\bcurls?\b/,
    code: 'DUMBBELLS|BARBELL',
    when: (c) => c.has('BENCH') && !LOADS.some((l) => c.has(l)),
  },

  // Contexte
  { test: /\bbox\b|boite|dips sur|\btable\b|serviette|towel|doorframe|encadrement|sureleve|elevated|\bstep calf|deficit|incline push/, code: 'FURNITURE' },
  { test: /^run\b|jogging|\brunning\b|^walking$|^course\b|^fractionne$|^bronco$/, code: 'SPACE' },
]

// Exercices sans matériel renseigné dont le nom confirme qu'ils n'en demandent pas.
const KNOWN_BODYWEIGHT = new RegExp(
  [
    'stretch', 'etirement', 'breath', 'kegel', 'pelvic', 'battements', 'ciseaux', 'black widow', 'deadbug',
    'crunchs jambes', 'crunchs negatifs', 'releves? de buste', 'releves de jambes', 'cat-cow', "child's pose",
    'extensions du bas du dos', 'thoracic', 'cobra', 'retraction des omoplates', 'superman', '^ywt$',
    'wrist circles', 'handstand', 'neck cars', 'pompes', 'burpees', 'wall angels', 'wall-sit', 'puente',
    'ankle', 'iron cross', 'fire hydrant', 'happy baby', 'hip circles', 'hip crossover', 'levees de jambe',
    'limber', 'reverse nordic', 'pistol', 'pont fessier', 'roll-overs', '\\bsauts?\\b', 'snap down',
    'squat ->', 'squat cosaque', 'squat gaine', 'squat jumps', 'squats hindous', 'supported split squat',
    'mollets debout', 'lever du mollet', 'jogging', 'running', '^course', '^fractionne$',
    // Matériel identifié par NAME_RULES
    '\\btractions?\\b', 'chin-ups', 'deadhang', 'barres paralleles',
  ].join('|'),
)

/** Codes de matériel nécessaires pour réaliser l'exercice (tous requis). */
export function requiredEquipment(exercise) {
  const labels = (exercise.equipment || []).map(strip).filter(Boolean)
  const name = strip(exercise.name)
  const codes = new Set()
  for (const label of labels) {
    if (!BODYWEIGHT_LABELS.includes(label)) codes.add(LABEL_TO_CODE[label] || 'GYM')
  }
  for (const { test, code, when } of NAME_RULES) {
    if (test.test(name) && (!when || when(codes))) codes.add(code)
  }
  if (labels.length === 0 && codes.size === 0 && !KNOWN_BODYWEIGHT.test(name)) codes.add('GYM')
  return codes
}

export const isEquipmentOk = (exercise, available) =>
  [...requiredEquipment(exercise)].every((code) => code.split('|').some((c) => available.has(c)))

// Vrai si l'exercice se fait avec une charge ou un appareil, pas seulement au poids du corps.
export const usesLoad = (exercise) =>
  [...requiredEquipment(exercise)].some((code) => !['MAT', 'FURNITURE', 'SPACE'].includes(code))

// ---------------------------------------------------------------------------
// Charge max disponible (profiles.equipment_max_load), à la maison uniquement
// ---------------------------------------------------------------------------

export const LOADABLE_EQUIPMENT = [
  { value: 'DUMBBELLS', label: 'Haltères', hint: 'kg par haltère' },
  { value: 'BARBELL', label: 'Barre', hint: 'kg au total, barre comprise' },
  { value: 'KETTLEBELL', label: 'Kettlebell', hint: 'kg, la plus lourde' },
  { value: 'WEIGHTED_VEST', label: 'Gilet lesté', hint: 'kg au total' },
]

// Matériel coché dont il faut demander la charge max.
export function loadableEquipmentFor(locations, equipment) {
  if (!locations.includes('HOME')) return []
  return LOADABLE_EQUIPMENT.filter((o) => (equipment || []).includes(o.value))
}

// Ne garde que les charges valides du matériel coché.
export function cleanMaxLoads(equipment, maxLoads) {
  const entries = LOADABLE_EQUIPMENT.filter((o) => (equipment || []).includes(o.value))
    .map((o) => [o.value, Number(maxLoads?.[o.value])])
    .filter(([, kg]) => kg > 0)
  return Object.fromEntries(entries)
}

/** Charge max utilisable pour cet exercice, ou null si elle n'est pas limitée ou pas connue. */
export function maxLoadFor(exercise, profile) {
  if (profile?.location !== 'HOME') return null
  const owned = profile.equipment_access || []
  const loads = profile.equipment_max_load || {}
  const usable = [...requiredEquipment(exercise)]
    .flatMap((code) => code.split('|'))
    .filter((code) => owned.includes(code) && LOADABLE_EQUIPMENT.some((o) => o.value === code))
  if (usable.length === 0 || usable.some((code) => !(Number(loads[code]) > 0))) return null
  return Math.max(...usable.map((code) => Number(loads[code])))
}

// En dessous de ces charges, un mouvement de base se travaille en séries longues.
const LIGHT_LOAD = { DUMBBELLS: 10, KETTLEBELL: 12, BARBELL: 30 }

export function isLightLoad(exercise, profile) {
  const max = maxLoadFor(exercise, profile)
  if (max === null) return false
  const code = [...requiredEquipment(exercise)].flatMap((c) => c.split('|')).find((c) => LIGHT_LOAD[c])
  return Boolean(code) && max < LIGHT_LOAD[code]
}
