// Envoie les rappels de séance aux navigateurs (push web).
// Appelée par la tâche planifiée « send-reminders » de la base. À déployer sans
// vérification de JWT : l'appel est authentifié par le secret x-cron-secret.
// Elle crée les clés VAPID à son premier appel et les garde dans Vault.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { generateVAPIDKeys, sendNotification } from 'npm:web-push@4.0.0'

const APP_URL = 'https://easy-fit-rho.vercel.app'
// Passé ce délai, un appareil éteint ne reçoit plus le rappel
const TTL_SECONDS = 60 * 60

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!).default,
)

type VapidKeys = { publicKey: string; privateKey: string }

type Reminder = {
  id: string
  user_id: string
  title: string
  starts_at: string
  is_tomorrow: boolean
  endpoint: string
  p256dh: string
  auth: string
}

async function call(name: string, args: Record<string, unknown>) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) throw error
  return data
}

async function loadVapidKeys(secret: string): Promise<VapidKeys> {
  return await call('reminders_vapid_keys', { p_secret: secret }) ??
    await call('reminders_vapid_keys', { p_secret: secret, p_new: generateVAPIDKeys() })
}

async function send(reminder: Reminder, keys: VapidKeys) {
  const payload = JSON.stringify({
    title: `Séance ${reminder.is_tomorrow ? 'demain ' : ''}à ${reminder.starts_at}`,
    body: reminder.title,
    tag: reminder.id,
  })
  try {
    await sendNotification(
      { endpoint: reminder.endpoint, keys: { p256dh: reminder.p256dh, auth: reminder.auth } },
      payload,
      { vapidDetails: { subject: APP_URL, ...keys }, TTL: TTL_SECONDS, urgency: 'high' },
    )
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode
    console.error(`Rappel ${reminder.id} non envoyé (${status ?? error})`)
    if (status === 404 || status === 410) {
      // Le navigateur a retiré l'autorisation ou n'existe plus
      await supabase.from('push_subscriptions').delete()
        .eq('user_id', reminder.user_id).eq('endpoint', reminder.endpoint)
    } else {
      // Nouvel essai au prochain passage, tant que le rappel est encore utile
      await supabase.from('scheduled_workouts').update({ reminder_sent_at: null }).eq('id', reminder.id)
    }
  }
}

Deno.serve(async (req) => {
  const secret = req.headers.get('x-cron-secret') ?? ''
  try {
    // Les clés d'abord : un rappel réclamé est marqué comme envoyé
    const keys = await loadVapidKeys(secret)
    const reminders: Reminder[] = await call('claim_due_reminders', { p_secret: secret })
    await Promise.all(reminders.map((reminder) => send(reminder, keys)))
    return Response.json({ reminders: reminders.length })
  } catch (error) {
    console.error(error)
    return new Response(null, { status: (error as { code?: string }).code === '42501' ? 401 : 500 })
  }
})
