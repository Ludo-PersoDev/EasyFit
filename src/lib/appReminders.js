// Rappels de séance dans l'app Android : notifications programmées sur le téléphone,
// à partir du planning. Elles arrivent sans connexion et app fermée.
import { LocalNotifications } from '@capacitor/local-notifications'
import { supabase } from './supabase'
import { isNativeApp } from './nativeSession'

const CHANNEL_ID = 'rappels'
// Les numéros 1 et 2 sont ceux de la séance en cours (TrainingService.java)
const FIRST_ID = 1000
// Android limite le nombre d'alarmes d'une app ; la suite est programmée aux ouvertures suivantes
const MAX_REMINDERS = 60

const pad = (n) => String(n).padStart(2, '0')
const dayOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/**
 * Notifications à programmer, de la plus proche à la plus lointaine.
 * @param sessions lignes scheduled_workouts à faire, avec workouts.title
 * @param settings ligne reminder_settings
 */
export function plannedReminders(sessions, settings, now = new Date()) {
  return sessions
    .map((session) => {
      const time = (session.scheduled_time ?? settings.default_time).slice(0, 5)
      const at = new Date(`${session.scheduled_date}T${time}`)
      at.setMinutes(at.getMinutes() - settings.minutes_before)
      const isTomorrow = dayOf(at) < session.scheduled_date
      return {
        at,
        title: `Séance ${isTomorrow ? 'demain ' : ''}à ${time}`,
        body: session.workouts?.title || session.workout_title || "Séance d'entraînement",
      }
    })
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_REMINDERS)
}

const cancelAll = async () => {
  const { notifications } = await LocalNotifications.getPending()
  if (notifications.length > 0) {
    await LocalNotifications.cancel({ notifications: notifications.map(({ id }) => ({ id })) })
  }
}

const reschedule = async () => {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) return cancelAll()

  const { data: settings, error } = await supabase
    .from('reminder_settings').select('*').eq('user_id', session.user.id).maybeSingle()
  // Sans réseau, les rappels déjà programmés restent en place
  if (error) throw error
  if (settings?.device !== 'ANDROID') return cancelAll()

  const { data: sessions, error: sessionsError } = await supabase
    .from('scheduled_workouts')
    .select('scheduled_date, scheduled_time, workout_title, workouts ( title )')
    .eq('user_id', session.user.id)
    .eq('status', 'pending')
    .gte('scheduled_date', dayOf(new Date()))
    .order('scheduled_date')
    .limit(200)
  if (sessionsError) throw sessionsError

  await cancelAll()
  const reminders = plannedReminders(sessions, settings)
  if (reminders.length === 0) return
  await LocalNotifications.createChannel({ id: CHANNEL_ID, name: 'Rappels de séance', importance: 4 })
  await LocalNotifications.schedule({
    notifications: reminders.map(({ at, title, body }, index) => ({
      id: FIRST_ID + index,
      channelId: CHANNEL_ID,
      title,
      body,
      schedule: { at, allowWhileIdle: true },
    })),
  })
}

// Une seule reprogrammation à la fois : deux à la suite se mélangeraient
let queue = Promise.resolve()

/** Reprogramme les rappels d'après le planning. Sans effet hors de l'app Android. */
export function syncAppReminders() {
  if (!isNativeApp) return Promise.resolve()
  queue = queue.then(reschedule).catch((error) => console.error('Rappels de séance :', error))
  return queue
}

/** À appeler au démarrage : le planning a pu changer depuis un autre appareil. */
export function watchAppReminders() {
  if (!isNativeApp) return
  syncAppReminders()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncAppReminders()
  })
}

/** @returns {Promise<boolean>} false si les notifications sont refusées */
export async function allowAppReminders() {
  const { display } = await LocalNotifications.requestPermissions()
  return display === 'granted'
}

export async function areAppRemindersAllowed() {
  const { display } = await LocalNotifications.checkPermissions()
  return display === 'granted'
}
