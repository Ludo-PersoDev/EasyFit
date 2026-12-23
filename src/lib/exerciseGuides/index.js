// Explications des exercices (position de départ, étapes, point de vigilance).
//
// Les textes sont rangés par famille et reliés aux exercices du catalogue par
// leur identifiant wger. Module assez lourd : à charger avec import() au moment
// où l'utilisateur ouvre une explication.

import { supabase } from '../supabase'
import arms from './arms'
import cardioMobility from './cardioMobility'
import core from './core'
import legs from './legs'
import pull from './pull'
import push from './push'

const byId = new Map()
for (const [ids, start, steps, caution] of [...legs, ...push, ...pull, ...arms, ...core, ...cardioMobility]) {
  const guide = { start, steps, caution }
  for (const id of ids) byId.set(id, guide)
}

const EASY_PACE = {
  start: 'Choisis une activité douce : marche, vélo ou course très lente.',
  steps: ['Commence très doucement.', 'Garde une allure où tu peux parler sans effort.', 'Laisse ta respiration se poser.'],
  caution: 'Tu dois finir en forme, pas essoufflé.',
}

// Lignes de cardio écrites par le coach : elles ne sont pas dans le catalogue.
const COACH_LINES = [
  [/^(échauffement|mise en route|mise en jambes)/i, {
    start: 'Choisis une des activités indiquées, à allure facile.',
    steps: ['Commence très doucement.', 'Accélère un peu à chaque minute.', 'Ajoute des cercles de bras et de hanches si tu fais ensuite de la musculation.'],
    caution: 'Tu dois avoir chaud, sans être essoufflé.',
  }],
  [/^(récupération|retour au calme)/i, EASY_PACE],
  [/^fractionné/i, byId.get(10002)],
  [/^allure soutenue/i, {
    start: 'Échauffe-toi avant de commencer.',
    steps: ['Prends une allure où tu ne peux dire que quelques mots.', 'Garde la même vitesse pendant tout le bloc.', 'Ralentis pendant la récupération prévue.'],
    caution: 'Pars un peu moins vite que tu ne le voudrais.',
  }],
  [/^(endurance fondamentale|sortie longue|cardio modéré)/i, {
    start: "Fais l'activité indiquée, épaules relâchées.",
    steps: ['Commence doucement pendant quelques minutes.', 'Garde une allure où tu peux parler.', 'Termine en ralentissant.'],
    caution: 'Si tu ne peux plus parler, ralentis.',
  }],
]

// Fiches déjà trouvées : une fois la séance ouverte, elles restent lisibles sans réseau
const known = new Map()

/**
 * Explications d'une liste de noms d'exercices.
 * Renvoie une Map nom → { start: string, steps: string[], caution: string },
 * ou null pour un exercice sans explication. Lève une erreur si le catalogue
 * est inaccessible.
 */
export async function fetchGuides(names) {
  const missing = new Map()
  for (const name of names) {
    if (known.has(name)) continue
    missing.set(name, COACH_LINES.find(([pattern]) => pattern.test(name))?.[1] ?? null)
  }
  // Le catalogue a le dernier mot : « Échauffement en fentes 3D » y a sa propre fiche.
  if (missing.size > 0) {
    const { data, error } = await supabase.from('exercises').select('name, wger_id').in('name', [...missing.keys()])
    if (error) throw error
    for (const { name, wger_id } of data) {
      if (byId.has(wger_id)) missing.set(name, byId.get(wger_id))
    }
    for (const [name, guide] of missing) known.set(name, guide)
  }
  return new Map(names.map((name) => [name, known.get(name)]))
}
