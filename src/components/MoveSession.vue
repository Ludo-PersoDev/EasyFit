<template>
  <div class="overlay">
    <div role="dialog" aria-modal="true" aria-labelledby="move-title" class="sheet sm:max-w-md space-y-5">
      <button @click="$emit('close')" aria-label="Fermer" class="btn-icon absolute top-4 right-4 bg-brand-soft text-brand">
        <AppIcon name="close" />
      </button>
      <div class="!mt-0">
        <h3 id="move-title" class="pr-14 text-2xl font-semibold">Déplacer la séance</h3>
        <p class="mt-2 text-ink-soft">{{ title }}, prévue {{ formatDay(session.scheduled_date) }}</p>
      </div>

      <div class="grid grid-cols-3 gap-1.5">
        <button
          v-for="option in shortcuts"
          :key="option.label"
          type="button"
          :aria-pressed="date === option.date"
          class="min-h-[48px] px-2 font-semibold rounded-2xl transition"
          :class="date === option.date ? 'bg-brand text-white' : 'bg-brand-soft text-brand hover:bg-brand-muted'"
          @click="date = option.date"
        >
          {{ option.label }}
        </button>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div>
          <label for="move-date" class="label">Date</label>
          <input id="move-date" v-model="date" type="date" class="field" />
        </div>
        <div>
          <label for="move-time" class="label">Heure (optionnel)</label>
          <input id="move-time" v-model="time" type="time" class="field" />
        </div>
      </div>

      <label v-if="following.length > 0" class="flex items-center gap-3 min-h-[48px] cursor-pointer">
        <input v-model="withFollowing" type="checkbox" class="w-6 h-6 shrink-0 accent-brand" />
        <span class="font-medium">Décaler aussi {{ following.length > 1 ? `les ${following.length} séances suivantes` : 'la séance suivante' }}{{ session.workouts?.program_id ? ' du programme' : '' }}</span>
      </label>

      <p v-if="message" class="text-ink-soft">{{ message }}</p>
      <p v-if="errorMsg" role="alert" class="p-4 bg-red-50 text-red-700 rounded-2xl">{{ errorMsg }}</p>

      <button @click="save" :disabled="saving || !changed" class="btn-primary w-full min-h-[56px] text-lg">
        {{ saving ? 'Enregistrement...' : 'Déplacer' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { supabase } from '../lib/supabase'
import AppIcon from './AppIcon.vue'
import { moveSessions } from '../lib/planning'
import { addDays, byDate, daysBetween, formatDay, localToday } from '../lib/schedule'

const props = defineProps({
  session: { type: Object, required: true },
  title: { type: String, required: true },
  // Autres séances non faites du même programme
  siblings: { type: Array, required: true },
  // Tout le planning, pour signaler un jour déjà pris
  planning: { type: Array, required: true }
})
const emit = defineEmits(['close', 'saved'])

const initialTime = (props.session.scheduled_time || '').slice(0, 5)
const date = ref(props.session.scheduled_date)
const time = ref(initialTime)
const withFollowing = ref(false)
const saving = ref(false)
const errorMsg = ref('')

const today = localToday()
const shortcuts = [
  { label: "Aujourd'hui", date: today },
  { label: 'Demain', date: addDays(today, 1) },
  { label: '+ 1 semaine', date: addDays(props.session.scheduled_date, 7) }
]

const following = computed(() => props.siblings.filter((s) => byDate(s, props.session) > 0))
const shift = computed(() => (date.value ? daysBetween(props.session.scheduled_date, date.value) : 0))
const timeChanged = computed(() => time.value !== initialTime)
const changed = computed(() => date.value && (shift.value !== 0 || timeChanged.value))

const message = computed(() => {
  if (!date.value) return ''
  if (withFollowing.value) {
    if (shift.value === 0) return timeChanged.value ? "La nouvelle heure s'applique à toutes ces séances." : ''
    const count = Math.abs(shift.value)
    return `Chaque séance est ${shift.value > 0 ? 'repoussée' : 'avancée'} de ${count} jour${count > 1 ? 's' : ''}.`
  }
  const sameDay = props.planning.some((s) => s.id !== props.session.id && s.scheduled_date === date.value && s.status !== 'completed')
  return shift.value !== 0 && sameDay ? 'Une autre séance est déjà prévue ce jour-là.' : ''
})

const save = async () => {
  errorMsg.value = ''
  saving.value = true
  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('reconnecte-toi puis réessaie.')
    const items = withFollowing.value ? [props.session, ...following.value] : [props.session]
    await moveSessions(user.id, items.map((item) => ({
      ...item,
      scheduled_date: addDays(item.scheduled_date, shift.value),
      scheduled_time: timeChanged.value ? time.value : item.scheduled_time
    })))
    emit('saved')
  } catch (err) {
    errorMsg.value = `La séance n'a pas été déplacée : ${err.message}`
  } finally {
    saving.value = false
  }
}
</script>
