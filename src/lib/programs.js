// Programmes : un programme regroupe les séances créées par une même génération.
import { supabase } from './supabase'
import { shouldTrackGps } from './gps'

const TYPE_LABELS = {
  HYPERTROPHY: 'Hypertrophie',
  PURE_STRENGTH: 'Force pure',
  RUNNING_CARDIO: 'Course & cardio',
  MOBILITY: 'Mobilité',
  HIIT: 'HIIT',
}

const GOAL_LABELS = {
  HYPERTROPHY: 'Prise de muscle',
  STRENGTH: 'Force',
  WEIGHT_LOSS: 'Perte de poids',
  ENDURANCE: 'Endurance',
  HEALTH: 'Forme générale',
}

export function programTitle(sessionType, goal, date = new Date()) {
  const label = TYPE_LABELS[sessionType] || GOAL_LABELS[goal] || GOAL_LABELS.HEALTH
  return `Programme ${label} du ${date.toLocaleDateString('fr-FR')}`
}

/**
 * Répartit les séances par programme, dans l'ordre des programmes reçus.
 * Les séances sans programme connu sont renvoyées dans `standalone`.
 */
export function groupByProgram(programs, workouts) {
  const groups = programs.map((program) => ({ ...program, workouts: [] }))
  const byId = new Map(groups.map((group) => [group.id, group]))
  const standalone = []
  for (const workout of workouts) {
    const group = byId.get(workout.program_id)
    ;(group ? group.workouts : standalone).push(workout)
  }
  for (const group of groups) {
    group.workouts.sort((a, b) => (a.program_position ?? 0) - (b.program_position ?? 0))
  }
  return { groups, standalone }
}

// Enregistre un programme complet. En cas d'échec, rien n'est laissé à moitié créé.
export async function saveProgram({ userId, title, sessions }) {
  const { data: program, error: programError } = await supabase
    .from('programs')
    .insert({ user_id: userId, title })
    .select()
    .single()
  if (programError) throw programError

  try {
    const { data: workouts, error: workoutsError } = await supabase
      .from('workouts')
      .insert(
        sessions.map((session, index) => ({
          user_id: userId,
          title: session.title,
          program_id: program.id,
          program_position: index,
          training_location: session.location ?? null,
        })),
      )
      .select('id, program_position')
    if (workoutsError) throw workoutsError

    const idByPosition = new Map(workouts.map((w) => [w.program_position, w.id]))
    const exercises = sessions.flatMap((session, index) =>
      session.exercises.map((ex) => ({
        workout_id: idByPosition.get(index),
        exercise_name: ex.exercise_name,
        sets: ex.sets || 1,
        reps: ex.reps || 1,
        duration_minutes: ex.duration_minutes ?? null,
        distance_km: ex.distance_km ?? null,
        rest_seconds: ex.rest_seconds || 0,
        is_cardio: ex.is_cardio || false,
        enable_gps: shouldTrackGps(ex),
        is_superset: ex.is_superset || false,
      })),
    )
    const { error: exercisesError } = await supabase.from('workout_exercises').insert(exercises)
    if (exercisesError) throw exercisesError
  } catch (err) {
    await deleteProgram(program.id, { withWorkouts: true })
    throw err
  }
  return program
}

// Sans `withWorkouts`, les séances sont conservées hors programme.
export async function deleteProgram(programId, { withWorkouts = false } = {}) {
  if (withWorkouts) {
    const { error } = await supabase.from('workouts').delete().eq('program_id', programId)
    if (error) return { error }
  }
  return supabase.from('programs').delete().eq('id', programId)
}
