// Données dont le coach a besoin pour répondre.
//
// La dernière version chargée est gardée sur l'appareil, pour que le coach réponde
// aussi sans réseau.
import { addDays, localToday } from '../schedule'
import { supabase } from '../supabase'

const CACHE_KEY = 'easyfit-coach'
export const HISTORY_DAYS = 28 // même fenêtre que les suggestions pendant la séance

const daysAgo = (days) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return date
}

const unwrap = ({ data, error }) => {
  if (error) throw error
  return data
}

async function fetchContext(userId) {
  const [profile, measures, workouts, sessions, planned, logs, catalog] = await Promise.all([
    supabase
      .from('profiles')
      .select('first_name, goal, gender, level_strength, training_locations, equipment_access, equipment_max_load, injuries_list')
      .eq('id', userId)
      .maybeSingle(),
    supabase
      .from('body_measurements')
      .select('weight')
      .eq('user_id', userId)
      .gt('weight', 0)
      .order('recorded_at', { ascending: false })
      .limit(1),
    supabase
      .from('workouts')
      .select('id, title, training_location, programs ( questionnaire ), workout_exercises ( exercise_name, reps, weight, is_cardio, is_superset, duration_minutes )')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('scheduled_workouts')
      .select('scheduled_date')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('scheduled_date', { ascending: false })
      .limit(100),
    // Quelques jours d'avance, pour rester utile sans réseau.
    supabase
      .from('scheduled_workouts')
      .select('scheduled_date, workout_id')
      .eq('user_id', userId)
      .or('status.is.null,status.neq.completed')
      .gte('scheduled_date', localToday())
      .lte('scheduled_date', addDays(localToday(), 7)),
    // Les plus récentes d'abord : si la limite de lignes est atteinte, on perd les plus anciennes.
    supabase
      .from('workout_set_logs')
      .select('exercise_name, weight, reps, set_number, created_at, scheduled_workout_id, is_cardio, duration_minutes, distance_km')
      .eq('user_id', userId)
      .gte('created_at', daysAgo(HISTORY_DAYS).toISOString())
      .order('created_at', { ascending: false }),
    supabase.from('exercises').select('name, category, equipment').order('name'),
  ])
  const allLogs = unwrap(logs)
  return {
    profile: unwrap(profile) || {},
    bodyWeight: unwrap(measures)[0]?.weight ?? null,
    workouts: unwrap(workouts),
    completedDates: unwrap(sessions).map((s) => s.scheduled_date),
    planned: unwrap(planned),
    logs: allLogs.filter((log) => !log.is_cardio),
    cardioLogs: allLogs.filter((log) => log.is_cardio),
    catalog: unwrap(catalog),
  }
}

function readCache(userId) {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE_KEY))
    // Sans réseau, la session peut être illisible : l'appareil garde alors le dernier compte.
    if (!cached || (userId && cached.userId !== userId)) return null
    // L'historique a pu vieillir depuis l'enregistrement.
    const since = daysAgo(HISTORY_DAYS).toISOString()
    const recent = (logs) => logs.filter((log) => log.created_at >= since)
    const { context } = cached
    return { ...context, logs: recent(context.logs), cardioLogs: recent(context.cardioLogs) }
  } catch {
    return null
  }
}

function writeCache(userId, context) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ userId, context }))
  } catch {
    // Stockage plein ou bloqué : le coach marche quand même en ligne.
  }
}

/** @returns {Promise<{context: object, offline: boolean}>} */
export async function loadCoachContext() {
  let userId = null
  try {
    // getSession lit la session sur l'appareil : pas besoin de réseau.
    const { data, error } = await supabase.auth.getSession()
    if (error) throw error
    if (!data.session) {
      if (navigator.onLine) localStorage.removeItem(CACHE_KEY)
      throw new Error('Aucune session')
    }
    userId = data.session.user.id
    // Inutile d'attendre les nouvelles tentatives quand l'appareil se sait hors ligne.
    if (!navigator.onLine) throw new Error('Hors ligne')
    const context = await fetchContext(userId)
    writeCache(userId, context)
    return { context, offline: false }
  } catch (err) {
    const context = readCache(userId)
    if (!context) throw err
    return { context, offline: true }
  }
}
