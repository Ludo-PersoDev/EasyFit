// Le coach : questions guidées, conseils spontanés et bilans, sans IA.
//
// Chaque réponse est tirée du profil, de l'historique et des règles déjà utilisées par
// le générateur et la double progression, pour que le coach ne se contredise jamais
// d'un écran à l'autre. Module sans réseau : tout vient de `ctx` (voir coachContext.js).

import { detectGpsActivity } from '../gps.js'
import { localToday } from '../schedule.js'
import { cardioFollowUp, cardioLine, effortKind, fade, formatSpeed, mainKind } from './cardio.js'
import { strip, usesLoad } from './equipment.js'
import { A_PRO, PRO, alternatives, exerciseInjuries, fragileFor, injuryLabel, knownInjuries, zoneAdvice } from './injuryAdvice.js'
import { computeLoads } from './loads.js'
import { SCHEMES, classifyExercise } from './programGenerator.js'
import { PLATEAU_SESSIONS, compareSessions, formatKg, groupSessions, isSpontaneous, repRange, suggestProgression, weightIncrement } from './progression.js'

export const TOPICS = [
  {
    label: 'Mes blessures',
    questions: [
      { id: 'injuries', label: "Comment m'entraîner avec mes blessures ?" },
      { id: 'injury_exercise', label: 'Cet exercice est-il adapté à mes blessures ?', needsExercise: true },
      { id: 'pain', label: "J'ai mal pendant un exercice" },
    ],
  },
  {
    label: 'Charges et répétitions',
    questions: [
      { id: 'when_increase', label: 'Quand augmenter les charges ou les répétitions ?' },
      { id: 'target', label: 'Que viser sur un exercice ?', needsExercise: true },
      { id: 'reps_goal', label: 'Combien de répétitions et de repos pour mon objectif ?' },
      { id: 'stuck', label: 'Je ne progresse plus' },
    ],
  },
  {
    label: 'Course, vélo et fractionné',
    questions: [
      { id: 'cardio', label: 'Où en est mon cardio ?' },
      { id: 'intervals', label: 'Comment réussir mon fractionné ?' },
    ],
  },
  {
    label: 'Mon rythme',
    questions: [
      { id: 'volume', label: "Est-ce que je m'entraîne assez ?" },
      { id: 'comeback', label: 'Comment reprendre après une pause ?' },
      { id: 'soreness', label: "J'ai des courbatures, je fais quoi ?" },
    ],
  },
]

const QUESTIONS = new Map(TOPICS.flatMap((t) => t.questions).map((q) => [q.id, q]))

// ---------------------------------------------------------------------------
// Blocs d'une réponse
// ---------------------------------------------------------------------------

const text = (value) => ({ type: 'text', text: value })
const list = (title, items) => ({ type: 'list', title, items })
const warning = (value) => ({ type: 'warning', text: value })

const STOP_IF_PAIN = warning(`Si la douleur apparaît ou augmente, arrête l'exercice. Si elle persiste, vois ${A_PRO}.`)

const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`

// ---------------------------------------------------------------------------
// Lecture du contexte
// ---------------------------------------------------------------------------

const isCardio = (line) => Boolean(line.is_cardio || line.duration_minutes > 0)

const findExercise = (ctx, name) => ctx.catalog.find((ex) => ex.name === name) || { name }

/** Exercices de renforcement des séances et de l'historique, sans doublon. */
export function ownExercises(ctx) {
  const names = [
    ...ctx.logs.map((log) => log.exercise_name),
    ...ctx.workouts.flatMap((w) => w.workout_exercises.filter((line) => !isCardio(line)).map((line) => line.exercise_name)),
  ]
  return [...new Set(names)]
    .filter((name) => !classifyExercise(findExercise(ctx, name)).includes('stretch'))
    .sort((a, b) => a.localeCompare(b, 'fr'))
}

const trainedExercises = (ctx) => ownExercises(ctx).filter((name) => ctx.logs.some((log) => log.exercise_name === name))

// Réponse au questionnaire du programme le plus récent (les séances sont triées ainsi).
const currentActivity = (ctx) => ctx.workouts.find((w) => w.programs?.questionnaire?.activity)?.programs.questionnaire.activity

const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000)

// Même calcul que dans la séance en cours, avec la séance la plus récente contenant l'exercice.
function progressionOf(ctx, name) {
  const workout = ctx.workouts.find((w) => w.workout_exercises.some((line) => line.exercise_name === name))
  const lines = workout?.workout_exercises || [{ exercise_name: name }]
  const line = lines.find((l) => l.exercise_name === name)
  const load = computeLoads({
    profile: ctx.profile,
    catalog: ctx.catalog,
    bodyWeight: ctx.bodyWeight,
    exercises: lines,
    location: workout?.training_location,
    activity: workout?.programs?.questionnaire?.activity ?? currentActivity(ctx),
  })[name]
  const history = ctx.logs.filter((log) => log.exercise_name === name)
  return {
    suggestion: suggestProgression({
      exerciseName: name,
      history,
      targetReps: line.reps,
      currentWeight: line.weight,
      maxWeight: load.max,
      caution: load.caution,
    }),
    sessions: groupSessions(history),
    start: load.start,
    caution: load.caution,
    range: repRange(line.reps),
  }
}

const activeConcerns = (ctx, name) => exerciseInjuries(findExercise(ctx, name), ctx.profile).filter((c) => c.active)

const zonesOf = (concerns) => concerns.map((c) => injuryLabel(c.injury)).join(' ; ')

// ---------------------------------------------------------------------------
// Réponses
// ---------------------------------------------------------------------------

const NO_INJURY = {
  blocks: [
    text("Tu n'as aucune blessure enregistrée dans ton profil. Ajoute-la, avec sa zone et son statut : j'adapterai mes conseils et tes prochains programmes."),
  ],
  link: { to: '/profile', label: 'Compléter mon profil' },
  next: [{ id: 'pain' }],
}

function injuries(ctx) {
  const known = knownInjuries(ctx.profile)
  if (known.length === 0) return NO_INJURY
  const blocks = known.flatMap((injury) => {
    const advice = zoneAdvice(injury)
    return [
      list(advice.label, advice.tips),
      ...(advice.impact ? [text(advice.impact)] : []),
      text(`Je laisse de côté dans tes programmes : ${advice.avoided}.`),
    ]
  })
  return { blocks: [...blocks, STOP_IF_PAIN], next: [{ id: 'injury_exercise' }, { id: 'pain' }] }
}

function injuryExercise(ctx, name) {
  if (knownInjuries(ctx.profile).length === 0) return NO_INJURY
  const exercise = findExercise(ctx, name)
  const concerns = exerciseInjuries(exercise, ctx.profile)
  const next = [{ id: 'target', exercise: name }, { id: 'injury_exercise' }]

  if (concerns.length === 0) {
    const unknown = classifyExercise(exercise).length === 0
    return {
      blocks: [
        text(
          unknown
            ? `Je ne connais pas assez « ${name} » pour savoir s'il sollicite ta zone fragile. Commence très léger, avec un mouvement lent.`
            : `« ${name} » ne fait pas partie des mouvements que je surveille pour tes contraintes. Tu peux le faire en montant progressivement.`,
        ),
        STOP_IF_PAIN,
      ],
      next,
    }
  }

  const avoid = concerns.filter((c) => c.level === 'avoid')
  const blocks = []
  if (avoid.some((c) => c.active)) {
    blocks.push(text(`Je te déconseille « ${name} » pour le moment. Il fait partie des mouvements que j'écarte pour : ${zonesOf(avoid.filter((c) => c.active))}.`))
  } else if (avoid.length > 0) {
    blocks.push(text(`« ${name} » sollicite beaucoup une zone déjà blessée : ${zonesOf(avoid)}. Je l'écarte de tes programmes. Ne le reprends que si ton ${PRO} est d'accord, très léger au début.`))
  } else {
    blocks.push(text(`« ${name} » est possible, mais il sollicite : ${zonesOf(concerns)}. Adapte-le ainsi.`))
  }

  if (avoid.length > 0) {
    const others = alternatives({ exercise, profile: ctx.profile, catalog: ctx.catalog, familiar: ownExercises(ctx) })
    blocks.push(
      others.length > 0
        ? list('À la place, essaie en léger', others)
        : text("Je n'ai pas de remplaçant du même type qui respecte ton matériel et tes contraintes. Passe-le plutôt que de forcer."),
    )
  } else {
    for (const { injury } of concerns) {
      const advice = zoneAdvice(injury)
      blocks.push(list(advice.label, advice.tips))
      if (advice.impact) blocks.push(text(advice.impact))
    }
  }
  blocks.push(STOP_IF_PAIN)
  return { blocks, next: avoid.some((c) => c.active) ? [{ id: 'injury_exercise' }, { id: 'injuries' }] : next }
}

function pain() {
  return {
    blocks: [
      list("Tout de suite", [
        "Arrête l'exercice, sans finir la série.",
        'Ne cherche pas à étirer ou à tester la zone en forçant.',
        'Continue la séance seulement avec des mouvements qui ne la sollicitent pas et ne font pas mal.',
      ]),
      text("Une brûlure dans le muscle en fin de série est normale. Une douleur vive, dans une articulation ou d'un seul côté ne l'est pas."),
      list(`Consulte ${A_PRO} si`, [
        'la douleur dure plus de quelques jours ou revient à chaque séance ;',
        'la zone gonfle, se bloque ou devient instable ;',
        'tu ressens des fourmillements ou une perte de force.',
      ]),
      warning("Douleur dans la poitrine, malaise ou essoufflement anormal : arrête tout et appelle le 15 ou le 112."),
    ],
    link: { to: '/profile', label: 'Ajouter cette douleur à mon profil' },
    next: [{ id: 'injuries' }, { id: 'injury_exercise' }],
  }
}

function whenIncrease(ctx) {
  const blocks = [
    text("Augmente d'abord les répétitions, puis la charge."),
    list('La règle', [
      `Chaque exercice a une fourchette. Pour 10 répétitions prévues, c'est ${repRange(10).low} à ${repRange(10).high}.`,
      'Garde la même charge et gagne une répétition par série, séance après séance.',
      'Quand toutes tes séries atteignent le haut de la fourchette, monte la charge et repars du bas.',
      `Monte par petits pas : ${formatKg(weightIncrement('curl'))} pour les petits muscles, ${formatKg(weightIncrement('développé'))} en général, ${formatKg(weightIncrement('squat'))} pour le squat et le soulevé de terre.`,
    ]),
  ]

  const trained = trainedExercises(ctx)
  if (trained.length === 0) {
    blocks.push(text("Je n'ai pas encore de série enregistrée ces 4 dernières semaines. Après ta prochaine séance, je te dirai quels exercices sont prêts."))
    return { blocks, next: [{ id: 'target' }, { id: 'reps_goal' }] }
  }

  const ready = []
  const hold = []
  const fragile = []
  for (const name of trained) {
    const { suggestion } = progressionOf(ctx, name)
    if (['increase', 'plateau_up'].includes(suggestion.kind)) ready.push(`${name} : ${formatKg(suggestion.weight)} × ${suggestion.reps}`)
    else if (suggestion.kind === 'harder') ready.push(`${name} : ${plural(suggestion.reps, 'répétition')}`)
    else if (['plateau_hold', 'stabilize'].includes(suggestion.kind)) hold.push(suggestion.weight > 0 ? `${name} : reste à ${formatKg(suggestion.weight)}` : name)
    else if (suggestion.kind === 'protect') fragile.push(name)
  }
  if (ready.length > 0) blocks.push(list('Prêts à monter dès la prochaine séance', ready))
  if (hold.length > 0) blocks.push(list("À stabiliser, n'augmente pas encore", hold))
  if (fragile.length > 0) blocks.push(list('À ne pas pousser, à cause de tes contraintes', fragile))
  if (ready.length + fragile.length === 0) {
    blocks.push(text("D'après tes 4 dernières semaines, aucun exercice n'est encore prêt à monter en charge. Continue à gagner des répétitions."))
  }
  return { blocks, next: [{ id: 'target' }, { id: 'stuck' }] }
}

// « 12 déc. : 60 kg × 10, 10, 9 », ou le détail si la charge change d'une série à l'autre.
function sessionLine({ date, sets }) {
  const day = new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  const sameWeight = sets.every((s) => s.weight === sets[0].weight)
  if (!sameWeight) return `${day} : ${sets.map((s) => `${formatKg(s.weight)} × ${s.reps}`).join(', ')}`
  const reps = sets.map((s) => s.reps).join(', ')
  return sets[0].weight > 0 ? `${day} : ${formatKg(sets[0].weight)} × ${reps}` : `${day} : ${reps} reps`
}

function target(ctx, name) {
  const exercise = findExercise(ctx, name)
  const next = [{ id: 'target' }, { id: 'when_increase' }]
  const active = activeConcerns(ctx, name)
  if (active.some((c) => c.level === 'avoid')) {
    return {
      blocks: [text(`Je ne te donne pas de charge pour « ${name} » : il fait partie des mouvements que j'écarte pour ${zonesOf(active.filter((c) => c.level === 'avoid'))}.`)],
      next: [{ id: 'injury_exercise', exercise: name, label: 'Par quoi le remplacer ?' }, { id: 'target' }],
    }
  }

  const { suggestion, sessions, start, range, caution } = progressionOf(ctx, name)
  const blocks = []
  if (sessions.length > 0) {
    blocks.push(list(`« ${name} », tes dernières séances`, sessions.slice(-PLATEAU_SESSIONS).map(sessionLine)))
    blocks.push(text(suggestion.text))
    if (sessions.length < PLATEAU_SESSIONS) {
      blocks.push(text(`Il me faut ${PLATEAU_SESSIONS} séances sur cet exercice en 4 semaines pour repérer une stagnation. Tu en as ${sessions.length}.`))
    }
  } else if (suggestion.kind === 'base') {
    blocks.push(text(suggestion.text))
  } else if (start) {
    blocks.push(
      text(`Pas de série récente sur « ${name} ». Commence autour de ${formatKg(start.weight)}${start.unit}, pour ${range.low === range.high ? range.low : `${range.low} à ${range.high}`} répétitions.`),
      text("C'est une estimation prudente d'après ton profil. Si tu finis avec plus de 3 répétitions en réserve, monte un peu ; si ta technique se dégrade, baisse."),
    )
    if (caution) blocks.push(text(`Commence nettement plus léger : ${caution}.`))
  } else if (usesLoad(exercise)) {
    blocks.push(text(suggestion.text))
  } else {
    blocks.push(text(`Pas de série récente sur « ${name} ». Vise ${range.low} à ${range.high} répétitions par série, en t'arrêtant quand il t'en reste environ 2 en réserve.`))
    if (caution) blocks.push(text(`Commence nettement plus doucement : ${caution}.`))
  }

  if (exerciseInjuries(exercise, ctx.profile).length > 0) {
    blocks.push(STOP_IF_PAIN)
    next.unshift({ id: 'injury_exercise', exercise: name, label: 'Comment adapter ce mouvement ?' })
  }
  return { blocks, next }
}

const GOALS = {
  HYPERTROPHY: { scheme: 'HYPERTROPHY', label: 'prendre du muscle' },
  STRENGTH: { scheme: 'PURE_STRENGTH', label: 'gagner en force' },
  WEIGHT_LOSS: { scheme: 'GENERAL', label: 'perdre du poids' },
  ENDURANCE: { scheme: 'GENERAL', label: "gagner en endurance" },
  HEALTH: { scheme: 'GENERAL', label: 'rester en forme' },
}

const formatRest = (seconds) => {
  const minutes = Math.floor(seconds / 60)
  const rest = seconds % 60
  if (minutes === 0) return `${rest} s`
  return rest ? `${minutes} min ${rest}` : `${minutes} min`
}

function repsGoal(ctx) {
  const goal = GOALS[ctx.profile.goal] || GOALS.HEALTH
  // Comme le générateur : pas de force pure en reprise ou quand on débute.
  const gentle = goal.scheme === 'PURE_STRENGTH' && ['MONTHS', 'NEW'].includes(currentActivity(ctx))
  const { compound, isolation } = SCHEMES[gentle ? 'GENERAL' : goal.scheme]
  const line = (label, s) => `${label} : ${s.sets} séries de ${s.reps}, avec ${formatRest(s.rest)} de repos.`
  const blocks = [
    list(`Pour ${goal.label}`, [
      line('Mouvements de base (squat, développé, rowing)', compound),
      line("Exercices d'isolation (curl, élévations, mollets)", isolation),
    ]),
  ]
  if (gentle) blocks.push(text('Tu reprends ou tu débutes : quelques semaines de renforcement classique avant de travailler lourd.'))
  blocks.push(text("Termine tes séries avec environ 2 répétitions en réserve. Si tu n'arrives plus à tenir ta technique, prends 30 secondes de repos en plus."))
  if (Object.keys(ctx.profile.equipment_max_load || {}).length > 0) {
    blocks.push(text("Si ta charge max à la maison devient trop légère, monte les répétitions jusqu'à 20, puis ralentis la descente."))
  }
  return { blocks, next: [{ id: 'when_increase' }, { id: 'target' }] }
}

function stuck(ctx) {
  const trained = trainedExercises(ctx).map((name) => ({ name, ...progressionOf(ctx, name) }))
  const stalled = trained.filter(({ suggestion }) => ['plateau_up', 'plateau_hold', 'deload'].includes(suggestion.kind))
  const enough = trained.some(({ sessions }) => sessions.length >= PLATEAU_SESSIONS)
  const blocks = stalled.flatMap(({ name, sessions, suggestion }) => [
    list(name, sessions.slice(-PLATEAU_SESSIONS).map(sessionLine)),
    text(suggestion.text),
  ])
  const fragile = trained.filter(({ suggestion }) => suggestion.kind === 'protect').map(({ name }) => name)
  if (fragile.length > 0) blocks.push(list("Pas de progression à chercher pour l'instant, à cause de tes contraintes", fragile))
  if (!enough) {
    blocks.push(text(`Je n'ai pas encore assez de recul : il me faut ${PLATEAU_SESSIONS} séances sur un même exercice en 4 semaines pour repérer une stagnation.`))
  } else if (stalled.length + fragile.length === 0) {
    blocks.push(text("Sur tes 4 dernières semaines, je ne vois aucune stagnation. Une séance moins bonne de temps en temps est normale."))
  }
  blocks.push(
    list('À vérifier, dans cet ordre', [
      'Le sommeil et les repas des derniers jours.',
      'Le repos entre les séries : trop court, il coûte des répétitions.',
      'La régularité : le même exercice au moins une fois par semaine.',
      "Le pas de charge : reviens au poids précédent et gagne d'abord une répétition par série.",
    ]),
  )
  return { blocks, next: [{ id: 'reps_goal' }, { id: 'volume' }] }
}

function cardio(ctx) {
  const followed = cardioFollowUp(ctx.cardioLogs, ctx.profile)
  if (followed.length === 0) {
    return {
      blocks: [
        text("Je n'ai pas de séance de cardio enregistrée ces 4 dernières semaines."),
        list('Pour bien commencer', [
          'Cours ou roule à une allure où tu peux parler.',
          "Allonge avant d'accélérer, d'environ 10 % à la fois.",
          "Active le suivi GPS dehors : je comparerai tes allures d'une séance à l'autre.",
        ]),
      ],
      next: [{ id: 'intervals' }],
    }
  }
  const blocks = followed.flatMap(({ label, sessions, advice }) => [
    list(label, sessions.slice(-PLATEAU_SESSIONS).map(cardioLine)),
    text(advice.text),
  ])
  return { blocks, next: [{ id: 'intervals' }, { id: 'volume' }] }
}

function intervals(ctx) {
  const last = cardioFollowUp(ctx.cardioLogs, ctx.profile).find(({ sessions }) => sessions.at(-1).kind === 'interval')
  const blocks = []
  if (last) blocks.push(list('Tes derniers fractionnés', last.sessions.slice(-PLATEAU_SESSIONS).map(cardioLine)), text(last.advice.text))
  blocks.push(
    list('Pendant la séance', [
      "Pars à une allure que tu peux répéter jusqu'au dernier effort. Le premier doit sembler presque facile.",
      'Récupère vraiment entre les efforts : marche ou allure très lente.',
      'Si tu ralentis nettement, écourte la séance plutôt que de forcer.',
    ]),
    list("D'une séance à l'autre", [
      "Cherche d'abord des efforts réguliers.",
      "Accélère de 2 % environ quand trois séances se ressemblent.",
      'Garde au moins 48 heures entre deux fractionnés.',
    ]),
  )
  return { blocks, next: [{ id: 'cardio' }, { id: 'pain' }] }
}

const WINDOW_DAYS = 28

function volume(ctx, today) {
  const recent = ctx.completedDates.filter((date) => {
    const days = daysBetween(date, today)
    return days >= 0 && days < WINDOW_DAYS
  })
  if (recent.length === 0) {
    return {
      blocks: [text('Aucune séance terminée ces 4 dernières semaines. Vise 2 séances courtes cette semaine : la régularité compte plus que la durée.')],
      next: [{ id: 'comeback' }],
    }
  }
  const perWeek = recent.length / 4
  const average = perWeek.toFixed(1).replace('.', ',').replace(',0', '')
  const blocks = [text(`Tu as terminé ${plural(recent.length, 'séance')} en 4 semaines, soit ${average} par semaine en moyenne.`)]
  if (perWeek < 2) blocks.push(text("C'est un début. Ajoute une séance par semaine, même de 20 minutes, avant d'allonger les autres."))
  else if (perWeek <= 5) blocks.push(text("C'est un bon rythme. Garde-le, et laisse environ 48 heures avant de retravailler lourd le même muscle."))
  else blocks.push(text("C'est beaucoup. Garde au moins un jour de repos complet par semaine, surtout si tes charges stagnent."))
  blocks.push(text("Repère de l'OMS pour un adulte : 150 à 300 minutes d'activité modérée par semaine, et du renforcement au moins 2 jours."))
  return { blocks, next: [{ id: 'stuck' }, { id: 'soreness' }] }
}

function comeback(ctx, today) {
  const last = ctx.completedDates.find((date) => date <= today)
  const days = last ? daysBetween(last, today) : null
  const blocks = []
  if (days === null) blocks.push(text("Je n'ai pas encore de séance terminée dans ton historique."))
  else if (days < 14) blocks.push(text(`${days === 0 ? "Ta dernière séance date d'aujourd'hui" : `Ta dernière séance date d'il y a ${plural(days, 'jour')}`} : tu n'as rien perdu, reprends aux mêmes charges.`))
  else if (days < 56) blocks.push(text(`Ta dernière séance date d'il y a ${plural(days, 'jour')} : reprends environ 15 % plus léger, avec une série de moins par exercice.`))
  else blocks.push(text(`Ta dernière séance date d'il y a ${plural(days, 'jour')} : reprends environ 30 % plus léger, avec une série de moins par exercice.`))
  if (days === null || days >= 14) {
    blocks.push(
      list('Les deux premières semaines', [
        'Fais 2 ou 3 séances courtes, sur tout le corps.',
        'Garde 3 répétitions en réserve sur chaque série.',
        'Remonte ensuite charge par charge, avec la règle habituelle.',
      ]),
    )
    blocks.push(warning(`Si ta pause vient d'une blessure ou d'une maladie, demande d'abord l'accord de ton ${PRO}.`))
  }
  return { blocks, next: [{ id: 'when_increase' }, { id: 'soreness' }] }
}

function soreness() {
  return {
    blocks: [
      text("Des courbatures un ou deux jours après la séance sont normales, surtout après un nouvel exercice ou une reprise."),
      list('Que faire', [
        "Bouge doucement : marche, vélo tranquille, mobilité.",
        "Travaille d'autres muscles en attendant.",
        "Reprends le muscle concerné quand la gêne est légère et disparaît à l'échauffement.",
      ]),
      warning(`Une douleur vive, d'un seul côté, dans une articulation ou qui dure plus de 5 jours n'est pas une courbature : vois ${A_PRO}. Muscle très gonflé ou urines foncées : consulte en urgence.`),
    ],
    next: [{ id: 'pain' }, { id: 'volume' }],
  }
}

const ANSWERS = {
  injuries,
  injury_exercise: injuryExercise,
  pain,
  when_increase: whenIncrease,
  target,
  reps_goal: repsGoal,
  stuck,
  cardio,
  intervals,
  volume: (ctx, _exercise, today) => volume(ctx, today),
  comeback: (ctx, _exercise, today) => comeback(ctx, today),
  soreness,
}

// ---------------------------------------------------------------------------
// Point d'entrée
// ---------------------------------------------------------------------------

/** Question prête à afficher : { id, label, needsExercise, exercise }. */
export function questionOf({ id, exercise = null, label }) {
  const question = QUESTIONS.get(id)
  return { ...question, label: label || question.label, exercise }
}

/** Vrai s'il faut demander un exercice avant de répondre. */
export function asksExercise(ctx, question) {
  if (!question.needsExercise || question.exercise) return false
  return question.id !== 'injury_exercise' || knownInjuries(ctx.profile).length > 0
}

/**
 * @param {object} ctx voir loadCoachContext()
 * @param {{id: string, exercise?: string|null}} question
 * @param {string} [today] date locale AAAA-MM-JJ
 * @returns {{blocks: Array, link?: {to: string, label: string}, next: Array}}
 *   `next` : questions à proposer ensuite, au format de questionOf()
 */
export function answer(ctx, question, today = localToday()) {
  const result = ANSWERS[question.id](ctx, question.exercise, today)
  return { ...result, next: result.next.map(questionOf) }
}

const INSIGHT_LABELS = {
  deload: 'À alléger',
  steady: 'Allure à régulariser',
  plateau_up: 'Stagnation, à relancer',
  up: 'Stagnation, à relancer',
  plateau_hold: 'Stagnation, à stabiliser',
  hold: 'En retrait, à stabiliser',
  increase: 'Prêt à augmenter',
  harder: 'Prêt à augmenter',
  stabilize: 'À stabiliser',
}
const INSIGHT_ORDER = Object.keys(INSIGHT_LABELS)

/**
 * Ce que le coach signale de lui-même, le plus utile d'abord.
 * @returns {Array<{subject: string, key: string, label: string, text: string}>}
 */
export function insights(ctx) {
  const strength = trainedExercises(ctx)
    .map((name) => ({ subject: name, key: name, advice: progressionOf(ctx, name).suggestion }))
    .filter(({ advice }) => isSpontaneous(advice))
  const cardioItems = cardioFollowUp(ctx.cardioLogs, ctx.profile)
    .map(({ key, label, advice }) => ({ subject: label, key, advice }))
    .filter(({ advice }) => INSIGHT_LABELS[advice.kind])
  return [...strength, ...cardioItems]
    .sort((a, b) => INSIGHT_ORDER.indexOf(a.advice.kind) - INSIGHT_ORDER.indexOf(b.advice.kind))
    .map(({ subject, key, advice }) => ({ subject, key, label: INSIGHT_LABELS[advice.kind], text: advice.text }))
}

const insightBlocks = (items) => items.map((item) => list(`${item.subject} : ${item.label.toLowerCase()}`, [item.text]))

/** Premier message de la conversation : ce que le coach a vu, et ce qui lui manque encore. */
export function greeting(ctx) {
  const hello = `Salut${ctx.profile.first_name ? ` ${ctx.profile.first_name}` : ''} !`
  const trained = trainedExercises(ctx)
  const followed = cardioFollowUp(ctx.cardioLogs, ctx.profile)
  if (trained.length + followed.length === 0) {
    return {
      blocks: [
        text(`${hello} Je n'ai pas encore de séance enregistrée ces 4 dernières semaines. Coche tes séries et lance le chrono : dès ${PLATEAU_SESSIONS} séances sur un même exercice, je repère les stagnations et je te dis quand augmenter ou stabiliser.`),
        text("En attendant, je réponds d'après ton profil."),
      ],
    }
  }
  const items = insights(ctx)
  if (items.length > 0) {
    return { blocks: [text(`${hello} J'ai regardé tes 4 dernières semaines. Voici ce que je remarque.`), ...insightBlocks(items.slice(0, 4))] }
  }
  const most = Math.max(0, ...trained.map((name) => progressionOf(ctx, name).sessions.length), ...followed.map((f) => f.sessions.length))
  return {
    blocks: [
      text(
        most < PLATEAU_SESSIONS
          ? `${hello} J'ai regardé tes 4 dernières semaines. Il me faut ${PLATEAU_SESSIONS} séances sur un même exercice pour repérer une stagnation, tu en es à ${most}.`
          : `${hello} J'ai regardé tes 4 dernières semaines : rien à signaler, continue comme ça.`,
      ),
    ],
  }
}

/**
 * Bulle affichée sur l'accueil avant une séance, ou null.
 * @returns {{mood: string, text: string} | null}
 */
export function beforeSession(ctx, today = localToday()) {
  const items = insights(ctx)
  const planned = ctx.planned.find((p) => p.scheduled_date === today)
  const workout = planned && ctx.workouts.find((w) => w.id === planned.workout_id)
  if (!workout) {
    return items.length > 0 ? { mood: 'focus', text: `${items[0].subject} : ${items[0].text}` } : null
  }

  const names = workout.workout_exercises.map((line) => line.exercise_name)
  const kind = mainKind(workout.workout_exercises.filter(isCardio).map((line) => line.exercise_name))
  const hasStrength = workout.workout_exercises.some((line) => !isCardio(line) && !classifyExercise(findExercise(ctx, line.exercise_name)).includes('stretch'))
  const fragile = workout.workout_exercises.find((line) => !isCardio(line) && activeConcerns(ctx, line.exercise_name).length > 0)
  if (fragile) {
    return { mood: 'worry', text: `Prudence aujourd'hui sur « ${fragile.exercise_name} » : ${zonesOf(activeConcerns(ctx, fragile.exercise_name))}. Touche-moi pour savoir comment l'adapter.` }
  }
  const item = items.find((i) => names.includes(i.key))
  if (item) return { mood: 'focus', text: `Pour ta séance du jour, ${item.subject} : ${item.text}` }

  if (!hasStrength && kind) {
    const line = workout.workout_exercises.find((l) => isCardio(l) && effortKind(l.exercise_name) === kind)
    const goal = cardioGoal(ctx, line.exercise_name)
    if (goal.advice) return { mood: goal.caution ? 'worry' : 'focus', text: `Pour ta séance du jour : ${goal.advice.text}` }
    if (goal.caution) return { mood: 'worry', text: `Cardio au programme, mais ${goal.caution}. Reste sur un effort facile.` }
    return {
      mood: 'happy',
      text: kind === 'interval' ? "Fractionné aujourd'hui : pars à une allure que tu peux tenir jusqu'au dernier effort." : "Cardio aujourd'hui : garde une allure où tu peux encore parler.",
    }
  }
  return { mood: 'happy', text: `Au programme : « ${workout.title} ». Échauffe-toi bien et coche chaque série, je te ferai le bilan après.` }
}

/** Objectif d'un effort de cardio, d'après les séances du même type. */
export function cardioGoal(ctx, name) {
  const activity = detectGpsActivity(name)
  const kind = effortKind(name)
  const key = kind === 'free' ? strip(name) : `${kind}:${activity}`
  const advice = cardioFollowUp(ctx.cardioLogs, ctx.profile).find((f) => f.key === key)?.advice || null
  return { advice, speed: advice?.targetSpeed ?? null, caution: fragileFor(ctx.profile, activity === 'FOOT' ? ['KNEE', 'ANKLE_FOOT'] : []) }
}

/** Bilan juste après une séance enregistrée : { blocks }, ou null si rien n'a été enregistré. */
export function sessionReview(ctx, scheduledId) {
  const mine = (log) => log.scheduled_workout_id === scheduledId
  const names = trainedExercises(ctx).filter((name) => ctx.logs.some((log) => mine(log) && log.exercise_name === name))
  const lines = names.map((name) => {
    const [previous, current] = progressionOf(ctx, name).sessions.slice(-2)
    return `${name} : ${current ? compareSessions(current, previous) : 'premier repère enregistré'}`
  })
  const follow = cardioFollowUp(ctx.cardioLogs, ctx.profile).filter(({ sessions }) => sessions.at(-1).id === scheduledId)
  if (lines.length + follow.length === 0) return null

  const blocks = [text('Séance enregistrée, bravo ! Voici le bilan.')]
  if (lines.length > 0) blocks.push(list('Par rapport à la dernière fois', lines))
  for (const { label, sessions, advice } of follow) {
    const { efforts, activity } = sessions.at(-1)
    const drop = fade(efforts.map((e) => e.speed))
    const details = sessions.slice(-2).map(cardioLine)
    if (drop !== null) details.push(`Du premier au dernier effort : ${efforts.map((e) => formatSpeed(e.speed, activity)).join(', ')}`)
    blocks.push(list(label, details), text(`La prochaine fois : ${advice.text}`))
  }
  const items = insights(ctx).filter((item) => names.includes(item.key))
  if (items.length > 0) blocks.push(list('La prochaine fois', items.slice(0, 3).map((item) => `${item.subject} : ${item.text}`)))
  blocks.push(text("Une douleur pendant la séance ? Dis-le-moi plus bas, avec « J'ai mal pendant un exercice »."))
  return { blocks }
}
