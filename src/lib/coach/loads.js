// Charges d'une séance : maximum disponible, poids de départ et zone fragile, par exercice.
import { supabase } from '../supabase.js'
import { progressionCaution } from './injuryAdvice.js'
import { maxLoadFor, profileAt, trainingLocations } from './equipment.js'
import { startingLoad } from './startingLoad.js'

/**
 * `exercises` : lignes de workout_exercises. `location` est le lieu de la séance ; sans
 * lieu (séance créée à la main), on ne limite que si l'utilisateur s'entraîne uniquement
 * chez lui. `activity` vient du questionnaire du programme.
 *
 * Renvoie { nom d'exercice: { max: kg|null, start: {weight, unit}|null, caution: texte|null } }. En cas
 * d'échec, aucune charge : la séance reste utilisable.
 */
export async function fetchLoads({ userId, exercises, location, activity }) {
  if (exercises.length === 0) return {}
  const names = [...new Set(exercises.map((ex) => ex.exercise_name))]
  const [{ data: profile }, { data: catalog }, { data: measures }] = await Promise.all([
    supabase
      .from('profiles')
      .select('training_locations, equipment_access, equipment_max_load, level_strength, gender, injuries_list')
      .eq('id', userId)
      .single(),
    supabase.from('exercises').select('name, category, equipment').in('name', names),
    supabase
      .from('body_measurements')
      .select('weight')
      .eq('user_id', userId)
      .gt('weight', 0)
      .order('recorded_at', { ascending: false })
      .limit(1),
  ])
  if (!profile) return {}
  return computeLoads({ profile, catalog, bodyWeight: measures?.[0]?.weight, exercises, location, activity })
}

/** Même calcul, à partir de données déjà chargées. */
export function computeLoads({ profile, catalog, bodyWeight, exercises, location, activity }) {
  const places = trainingLocations(profile)
  const localProfile = profileAt(profile, location || (places.length === 1 ? places[0] : null))
  // Lieu inconnu : par prudence, le poids de départ respecte quand même la limite de la maison.
  const homeProfile = profileAt(profile, places.includes('HOME') && !location ? 'HOME' : localProfile.location)

  const loads = {}
  exercises.forEach((ex, i) => {
    // Exercice hors catalogue : le matériel est déduit du nom seul.
    const found = (catalog || []).filter((c) => c.name === ex.exercise_name)
    const matches = found.length > 0 ? found : [{ name: ex.exercise_name }]
    const maxOf = (p) => {
      const known = matches.map((m) => maxLoadFor(m, p)).filter((kg) => kg !== null)
      return known.length > 0 ? Math.max(...known) : null
    }
    const start = startingLoad({
      exercise: matches[0],
      profile,
      bodyWeight,
      reps: ex.reps,
      activity,
      inCircuit: Boolean(ex.is_superset || exercises[i + 1]?.is_superset),
      maxWeight: maxOf(homeProfile),
    })
    loads[ex.exercise_name] = { max: maxOf(localProfile), start, caution: progressionCaution(matches[0], profile) }
  })
  return loads
}
