// Rappels de séance dans un navigateur (PWA sur ordinateur ou iPhone) : push web.
// L'envoi se fait côté Supabase : supabase/functions/send-reminders/index.ts
import { supabase } from './supabase'

// Clé publique VAPID ; la clé privée reste dans Vault, côté Supabase
const VAPID_PUBLIC_KEY = 'BEf4MXYUj79amEtyFmEus--I5yi_uz9iI9nrpNob8Ypwll4t8dlXFoD5gZfW-emNd1F8Zk2iMrSjeWDfxIHeiCA'

// Adresse de l'abonnement activé dans ce navigateur, pour reconnaître son remplacement
const ENDPOINT_KEY = 'easyfit-push-endpoint'

export const isWebPushSupported =
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const currentSubscription = async () => {
  const registration = await navigator.serviceWorker.getRegistration()
  return registration?.pushManager.getSubscription() ?? null
}

const saveSubscription = async (userId, subscription) => {
  const { endpoint, keys } = subscription.toJSON()
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert({ user_id: userId, endpoint, p256dh: keys.p256dh, auth: keys.auth })
  if (error) throw error
  localStorage.setItem(ENDPOINT_KEY, endpoint)
}

/** À appeler au démarrage : garde l'abonnement à jour si le navigateur l'a remplacé. */
export async function refreshWebPush() {
  if (!localStorage.getItem(ENDPOINT_KEY)) return
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session) await isWebPushActiveHere(session.user.id)
  } catch (error) {
    console.error('Rappels de séance :', error)
  }
}

const subscribe = async () => {
  const registration = await navigator.serviceWorker.ready
  return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: VAPID_PUBLIC_KEY })
}

/** @returns {Promise<boolean>} false si les notifications sont refusées */
export async function enableWebPush(userId) {
  if (await Notification.requestPermission() !== 'granted') return false
  await saveSubscription(userId, await subscribe())
  return true
}

export async function disableWebPush(userId) {
  const { error } = await supabase.from('push_subscriptions').delete().eq('user_id', userId)
  if (error) throw error
  localStorage.removeItem(ENDPOINT_KEY)
  await (await currentSubscription())?.unsubscribe()
}

/**
 * Indique si ce navigateur est celui qui reçoit les rappels. Un navigateur peut
 * changer d'abonnement de lui-même : le nouveau remplace alors l'ancien en base.
 */
export async function isWebPushActiveHere(userId) {
  if (!isWebPushSupported || Notification.permission !== 'granted') return false
  const { data, error } = await supabase
    .from('push_subscriptions').select('endpoint').eq('user_id', userId).maybeSingle()
  if (error) throw error
  if (!data || data.endpoint !== localStorage.getItem(ENDPOINT_KEY)) return false

  const subscription = await currentSubscription()
  if (subscription?.endpoint !== data.endpoint) {
    await saveSubscription(userId, subscription ?? await subscribe())
  }
  return true
}
