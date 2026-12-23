<template>
  <section class="p-5 rounded-[30px] bg-brand-soft">
    <label class="flex items-center justify-between gap-4" :class="canToggle ? 'cursor-pointer' : ''">
      <span>
        <span class="block text-2xl font-semibold">Rappels de séance</span>
        <span class="block text-ink-soft">{{ statusLabel }}</span>
      </span>
      <input type="checkbox" :checked="isActiveHere" :disabled="!canToggle" @change="toggle" class="sr-only peer" />
      <span class="relative w-14 h-8 shrink-0 rounded-full bg-white peer-checked:bg-brand peer-disabled:opacity-50 peer-focus-visible:ring-4 peer-focus-visible:ring-brand-light/50 transition after:content-[''] after:absolute after:top-1 after:left-1 after:w-6 after:h-6 after:rounded-full after:bg-brand-light peer-checked:after:bg-mint peer-checked:after:translate-x-6 after:transition"></span>
    </label>

    <p v-if="errorMsg" role="alert" class="mt-4 p-4 bg-red-50 text-red-700 rounded-2xl">{{ errorMsg }}</p>

    <div v-if="isActiveHere" class="mt-5 grid grid-cols-1 min-[380px]:grid-cols-2 gap-4 items-end">
      <div>
        <label for="reminder-before" class="label">Me prévenir</label>
        <select id="reminder-before" v-model.number="settings.minutes_before" @change="save" class="field !bg-white">
          <option v-for="delay in DELAYS" :key="delay.value" :value="delay.value">{{ delay.label }}</option>
        </select>
      </div>
      <div>
        <label for="reminder-time" class="label">Heure des séances sans horaire</label>
        <input id="reminder-time" v-model="settings.default_time" @change="save" type="time" required class="field !bg-white" />
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { supabase } from '../lib/supabase'
import { isNativeApp } from '../lib/nativeSession'
import { allowAppReminders, areAppRemindersAllowed, syncAppReminders } from '../lib/appReminders'
import { disableWebPush, enableWebPush, isWebPushActiveHere, isWebPushSupported } from '../lib/webPush'

const DELAYS = [
  { value: 0, label: "À l'heure de la séance" },
  { value: 15, label: '15 min avant' },
  { value: 30, label: '30 min avant' },
  { value: 60, label: '1 h avant' },
  { value: 120, label: '2 h avant' },
  { value: 1440, label: 'La veille' },
]

const THIS_DEVICE = isNativeApp ? 'ANDROID' : 'WEB'
const isSupported = isNativeApp || isWebPushSupported
const isIos = /iphone|ipad/i.test(navigator.userAgent)

const settings = reactive({ device: null, minutes_before: 30, default_time: '18:00' })
const isActiveHere = ref(false)
const isBusy = ref(true)
const isLoaded = ref(false)
const errorMsg = ref('')
let userId = null

const canToggle = computed(() => isSupported && isLoaded.value && !isBusy.value)

const statusLabel = computed(() => {
  if (!isSupported) {
    return isIos
      ? "Sur iPhone, ajoute d'abord EasyFit à l'écran d'accueil, puis ouvre-la depuis son icône."
      : 'Ce navigateur ne sait pas recevoir de rappels.'
  }
  if (isActiveHere.value) return 'Ils arrivent sur cet appareil.'
  if (settings.device === 'ANDROID' && !isNativeApp) return "Ils arrivent dans l'app Android. Pour les recevoir ici à la place, active-les, puis ouvre l'app Android une fois."
  if (settings.device === 'WEB') return 'Ils arrivent sur un autre appareil. Active-les ici pour les recevoir ici à la place.'
  return 'Une notification avant chaque séance planifiée'
})

const saveSettings = async () => {
  const { error } = await supabase.from('reminder_settings').upsert({
    user_id: userId,
    device: settings.device,
    minutes_before: settings.minutes_before,
    default_time: settings.default_time,
    time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  })
  if (error) throw error
  await syncAppReminders()
}

const run = async (action) => {
  isBusy.value = true
  errorMsg.value = ''
  try {
    await action()
  } catch (error) {
    console.error('Rappels de séance :', error)
    errorMsg.value = "Tes rappels n'ont pas pu être enregistrés. Réessaie."
  } finally {
    isBusy.value = false
  }
}

const enable = async () => {
  const isAllowed = isNativeApp ? await allowAppReminders() : await enableWebPush(userId)
  if (!isAllowed) {
    errorMsg.value = isNativeApp
      ? "Les notifications d'EasyFit sont bloquées. Autorise-les dans les réglages Android de l'app, puis réessaie."
      : "Les notifications d'EasyFit sont bloquées. Autorise-les dans les réglages du navigateur, puis réessaie."
    return
  }
  settings.device = THIS_DEVICE
  await saveSettings()
  isActiveHere.value = true
}

const disable = async () => {
  settings.device = null
  await saveSettings()
  isActiveHere.value = false
  if (!isNativeApp) await disableWebPush(userId)
}

const toggle = async (event) => {
  await run(event.target.checked ? enable : disable)
  // La case suit l'état réel, même après un refus ou une erreur
  event.target.checked = isActiveHere.value
}

const save = () => {
  if (settings.default_time) run(saveSettings)
}

onMounted(async () => {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    userId = session.user.id
    const { data, error } = await supabase
      .from('reminder_settings').select('device, minutes_before, default_time').eq('user_id', userId).maybeSingle()
    if (error) throw error
    if (data) Object.assign(settings, data, { default_time: data.default_time.slice(0, 5) })
    isActiveHere.value = settings.device === THIS_DEVICE
      && (isNativeApp ? await areAppRemindersAllowed() : await isWebPushActiveHere(userId))
    isLoaded.value = true
  } catch (error) {
    console.error('Rappels de séance :', error)
    errorMsg.value = "Tes rappels n'ont pas pu être chargés."
  } finally {
    isBusy.value = false
  }
})
</script>
