<template>
  <div class="overlay">
    <div role="dialog" aria-modal="true" aria-labelledby="planner-title" class="sheet space-y-6">
      <button @click="$emit('close')" aria-label="Fermer" class="btn-icon absolute top-4 right-4 bg-brand-soft text-brand">
        <AppIcon name="close" />
      </button>

      <div class="!mt-0">
        <h3 id="planner-title" class="pr-14 text-2xl font-semibold leading-tight">Planifier le programme</h3>
        <p class="mt-2 text-ink-soft">{{ program.title }}</p>
      </div>

      <p v-if="loading" class="py-8 text-center text-ink-soft">Lecture de ton planning...</p>

      <template v-else>
        <fieldset v-if="upcoming.length > 0" class="space-y-2">
          <legend class="label">{{ plural(upcoming.length, 'séance') }} à venir, jusqu'au {{ formatDay(upcoming.at(-1).scheduled_date) }}</legend>
          <ChoiceCard name="plan-mode" label="Prolonger à la suite" :checked="append" @select="setAppend(true)" />
          <ChoiceCard name="plan-mode" label="Refaire le planning" :checked="!append" @select="setAppend(false)" />
        </fieldset>

        <fieldset>
          <legend class="label">Rythme</legend>
          <div class="grid grid-cols-2 gap-1.5">
            <button type="button" :aria-pressed="rhythm === 'DAYS'" :class="chipClass(rhythm === 'DAYS')" @click="rhythm = 'DAYS'">Jours fixes</button>
            <button type="button" :aria-pressed="rhythm === 'INTERVAL'" :class="chipClass(rhythm === 'INTERVAL')" @click="rhythm = 'INTERVAL'">Tous les x jours</button>
          </div>
          <div v-if="rhythm === 'DAYS'" class="grid grid-cols-7 gap-1 mt-3">
            <button
              v-for="day in WEEK_DAYS"
              :key="day.id"
              type="button"
              :aria-label="day.label"
              :aria-pressed="days.includes(day.id)"
              :class="chipClass(days.includes(day.id))"
              class="!px-0"
              @click="toggleDay(day.id)"
            >
              {{ day.label.slice(0, 3) }}
            </button>
          </div>
          <select v-else v-model.number="interval" aria-label="Écart entre deux séances" class="field mt-3">
            <option :value="2">Un jour sur deux</option>
            <option :value="3">Tous les 3 jours</option>
            <option :value="4">Tous les 4 jours</option>
          </select>
        </fieldset>

        <div class="grid grid-cols-2 gap-3">
          <div>
            <label for="plan-start" class="label">À partir du</label>
            <input id="plan-start" v-model="startDate" type="date" class="field" />
          </div>
          <div>
            <label for="plan-time" class="label">Heure (optionnel)</label>
            <input id="plan-time" v-model="time" type="time" class="field" />
          </div>
        </div>
        <div>
          <label for="plan-weeks" class="label">Pendant</label>
          <select id="plan-weeks" v-model.number="weeks" class="field">
            <option v-for="count in WEEKS_OPTIONS" :key="count" :value="count">{{ plural(count, 'semaine') }}</option>
          </select>
        </div>

        <section v-if="plan.length > 0" aria-label="Aperçu" class="p-4 rounded-3xl bg-brand-soft">
          <h4 class="font-semibold">{{ plural(plan.length, 'séance') }}, jusqu'au {{ formatDay(plan.at(-1).date) }}</h4>
          <ol class="mt-2 space-y-1.5">
            <li v-for="(item, i) in plan.slice(0, PREVIEW_COUNT)" :key="i" class="flex gap-3">
              <span class="w-28 shrink-0 text-ink-soft">{{ formatDay(item.date) }}</span>
              <span class="min-w-0 truncate font-medium">{{ item.workout.title }}</span>
            </li>
          </ol>
          <p v-if="plan.length > PREVIEW_COUNT" class="mt-1.5 text-ink-soft">puis {{ plan.length - PREVIEW_COUNT }} de plus, au même rythme</p>
        </section>

        <p v-if="!append && replaced > 0" class="text-ink-soft">
          Remplace {{ replaced > 1 ? `les ${replaced} séances non faites` : 'la séance non faite' }} de ce programme. Tes séances réalisées ne changent pas.
        </p>
      </template>

      <p v-if="errorMsg" role="alert" class="p-4 bg-red-50 text-red-700 rounded-2xl">{{ errorMsg }}</p>

      <button v-if="!loading" @click="save" :disabled="saving || plan.length === 0" class="btn-primary w-full min-h-[56px] text-lg">
        {{ saving ? 'Enregistrement...' : plan.length > 0 ? `Planifier ${plural(plan.length, 'séance')}` : 'Choisis au moins un jour' }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { supabase } from '../lib/supabase'
import AppIcon from './AppIcon.vue'
import ChoiceCard from './ChoiceCard.vue'
import { assignWorkouts, fetchProgramSchedule, planProgram, removable } from '../lib/planning'
import { WEEK_DAYS, addDays, formatDay, gapPattern, intervalDates, localToday, recurringDates, weekDayOf } from '../lib/schedule'

const props = defineProps({
  // Programme avec ses séances triées (voir groupByProgram)
  program: { type: Object, required: true }
})
const emit = defineEmits(['close', 'saved'])

const WEEKS_OPTIONS = [1, 2, 4, 6, 8, 12]
const PREVIEW_COUNT = 4
// Jours proposés selon le nombre de séances du programme
const DEFAULT_DAYS = [[1], [1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6, 7]]

const loading = ref(true)
const saving = ref(false)
const errorMsg = ref('')
const schedule = ref([])

const append = ref(false)
const rhythm = ref('DAYS')
const days = ref([])
const interval = ref(2)
const startDate = ref(localToday())
const time = ref('')
const weeks = ref(4)

const upcoming = computed(() => schedule.value.filter((s) => s.status !== 'completed' && s.scheduled_date >= localToday()))
const replaced = computed(() => removable(schedule.value).length)

const plan = computed(() => {
  if (!startDate.value) return []
  const dates = rhythm.value === 'DAYS'
    ? recurringDates(days.value, startDate.value, weeks.value)
    : intervalDates(interval.value, startDate.value, weeks.value)
  return assignWorkouts(dates, props.program.workouts, schedule.value, { append: append.value })
})

const plural = (count, word) => `${count} ${word}${count > 1 ? 's' : ''}`

const chipClass = (active) => [
  'min-h-[48px] px-3 font-semibold rounded-2xl transition',
  active ? 'bg-brand text-white' : 'bg-brand-soft text-brand hover:bg-brand-muted'
]

const toggleDay = (id) => {
  days.value = days.value.includes(id) ? days.value.filter((d) => d !== id) : [...days.value, id]
}

const setAppend = (value) => {
  append.value = value
  startDate.value = value ? addDays(upcoming.value.at(-1).scheduled_date, 1) : localToday()
}

// Reprend le rythme actuel, sinon les réponses données à la création du programme
const prefill = () => {
  const answers = props.program.questionnaire || {}
  const dates = [...new Set(upcoming.value.map((s) => s.scheduled_date))]
  const pattern = gapPattern(dates)
  if (dates.length > 2 && pattern.length === 1 && pattern[0] >= 2 && pattern[0] <= 4) {
    rhythm.value = 'INTERVAL'
    interval.value = pattern[0]
  }
  const planned = rhythm.value === 'DAYS' ? [...new Set(dates.map(weekDayOf))] : []
  days.value = planned.length > 0
    ? planned
    : answers.days?.length > 0
      ? [...answers.days]
      : [...DEFAULT_DAYS[Math.min(props.program.workouts.length, 7) - 1]]
  time.value = (upcoming.value[0]?.scheduled_time || answers.time || '').slice(0, 5)
  if (WEEKS_OPTIONS.includes(answers.weeks)) weeks.value = answers.weeks
  if (upcoming.value.length > 0) setAppend(true)
}

onMounted(async () => {
  try {
    schedule.value = await fetchProgramSchedule(props.program.workouts)
    prefill()
    loading.value = false
  } catch (err) {
    errorMsg.value = `Impossible de lire ton planning : ${err.message}`
  }
})

const save = async () => {
  errorMsg.value = ''
  saving.value = true
  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('reconnecte-toi puis réessaie.')
    await planProgram({ userId: user.id, plan: plan.value, time: time.value, schedule: schedule.value, append: append.value })
    emit('saved')
  } catch (err) {
    errorMsg.value = `Le planning n'a pas été enregistré : ${err.message}`
  } finally {
    saving.value = false
  }
}
</script>
