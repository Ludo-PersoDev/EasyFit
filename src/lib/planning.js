// Changements du planning après coup. Toutes les écritures de ces écrans passent par ici.
import { supabase } from './supabase'
import { byDate } from './schedule'
import { syncAppReminders } from './appReminders'

const isPending = (item) => item.status !== 'completed'

/** Séances planifiées d'un programme, dans l'ordre des dates. */
export async function fetchProgramSchedule(workouts) {
  const { data, error } = await supabase
    .from('scheduled_workouts')
    .select('id, workout_id, scheduled_date, scheduled_time, status, workout_set_logs ( id )')
    .in('workout_id', workouts.map((workout) => workout.id))
    .limit(1, { referencedTable: 'workout_set_logs' }) // sert seulement à savoir s'il y en a
  if (error) throw error
  return data.sort(byDate)
}

/**
 * Associe une séance à chaque date. On continue après la dernière séance réalisée
 * (ou la dernière planifiée, quand on ajoute à la suite), puis on boucle.
 */
export function assignWorkouts(dates, workouts, schedule, { append }) {
  const reference = append ? schedule : schedule.filter((item) => !isPending(item))
  const last = workouts.findIndex((workout) => workout.id === reference.at(-1)?.workout_id)
  return dates.map((date, i) => ({ date, workout: workouts[(last + 1 + i) % workouts.length] }))
}

/**
 * Planifie tout un programme. Sauf si `append`, remplace ses séances non faites.
 * Les anciennes ne sont retirées qu'une fois les nouvelles enregistrées.
 */
export async function planProgram({ userId, plan, time, schedule, append }) {
  const { data: created, error } = await supabase
    .from('scheduled_workouts')
    .insert(plan.map(({ date, workout }) => ({
      user_id: userId,
      workout_id: workout.id,
      scheduled_date: date,
      scheduled_time: time || null,
      status: 'pending',
    })))
    .select('id')
  if (error) throw error
  if (append) {
    syncAppReminders()
    return
  }

  try {
    await removePending(schedule)
  } catch (err) {
    await deleteByIds(created.map((item) => item.id))
    throw err
  }
}

/** Enregistre en une seule requête les nouvelles dates et heures de séances existantes. */
export async function moveSessions(userId, items) {
  if (items.length === 0) return
  const { error } = await supabase.from('scheduled_workouts').upsert(
    items.map(({ id, workout_id, scheduled_date, scheduled_time }) => ({
      id, user_id: userId, workout_id, scheduled_date, scheduled_time: scheduled_time || null,
    })),
  )
  if (error) throw error
  syncAppReminders()
}

/** Séances que l'on peut retirer : non faites et sans performance enregistrée. */
export function removable(items) {
  return items.filter((item) => isPending(item) && !item.workout_set_logs?.length)
}

export async function removePending(items) {
  await deleteByIds(removable(items).map((item) => item.id))
  syncAppReminders()
}

async function deleteByIds(ids) {
  // Par lots, pour que l'adresse de la requête reste courte
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await supabase
      .from('scheduled_workouts')
      .delete()
      .in('id', ids.slice(i, i + 100))
      .or('status.is.null,status.neq.completed')
    if (error) throw error
  }
}
