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
// `questionnaire` garde les réponses ; `schedule` ({ dates, time }) remplit le planning :
// les séances se suivent dans l'ordre du programme, une par date.
export async function saveProgram({ userId, title, sessions, questionnaire = {}, schedule = null }) {
  const { data: program, error: programError } = await supabase
    .from('programs')
    .insert({ user_id: userId, title, questionnaire })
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

    if (schedule?.dates.length > 0) {
      const { error: scheduleError } = await supabase.from('scheduled_workouts').insert(
        schedule.dates.map((date, i) => ({
          user_id: userId,
          workout_id: idByPosition.get(i % sessions.length),
          scheduled_date: date,
          scheduled_time: schedule.time || null,
          status: 'pending',
        })),
      )
      if (scheduleError) throw scheduleError
    }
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

/**
 * Programme d'une séance planifiée (ligne scheduled_workouts, avec workouts.program_id),
 * ou null. `program_id` n'est rempli sur la ligne que si la séance ou le programme
 * a été supprimé depuis.
 */
export function programIdOf(scheduled) {
  return scheduled.program_id ?? scheduled.workouts?.program_id ?? null
}

/**
 * Programmes qui ont au moins une séance réalisée, le plus récent d'abord.
 * Les programmes supprimés gardent leur titre, suivi de « (supprimé) ».
 */
export function programsWithHistory(programs, scheduled) {
  const live = new Map(programs.map((program) => [program.id, program.title]))
  const found = new Map()
  const byDateDesc = [...scheduled].sort((a, b) => b.scheduled_date.localeCompare(a.scheduled_date))
  for (const item of byDateDesc) {
    const id = programIdOf(item)
    if (!id || found.has(id)) continue
    const name = live.get(id) ?? (item.program_title && `${item.program_title} (supprimé)`)
    if (name) found.set(id, name)
  }
  return Array.from(found, ([id, name]) => ({ id, name }))
}

// Lundi de la semaine d'une date AAAA-MM-JJ, au même format.
function mondayOf(dateStr) {
  const date = new Date(`${dateStr}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7))
  return date.toISOString().slice(0, 10)
}

// Additionne valueOf(session) par semaine, de la plus ancienne à la plus récente.
export function weeklyTotals(sessions, valueOf) {
  const weeks = new Map()
  for (const session of sessions) {
    const date = mondayOf(session.date)
    weeks.set(date, (weeks.get(date) || 0) + valueOf(session))
  }
  return Array.from(weeks, ([date, total]) => ({ date, val: Number(total.toFixed(3)) })).sort((a, b) =>
    a.date.localeCompare(b.date),
  )
}
