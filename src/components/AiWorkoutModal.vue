<template>
  <div v-if="isOpen" class="overlay">
    <div class="sheet space-y-6">
      
      <!-- Bouton fermer -->
      <button 
        @click="$emit('close')" 
        aria-label="Fermer"
        class="btn-icon absolute top-4 right-4 bg-brand-soft text-brand"
      >
        <AppIcon name="close" />
      </button>

      <div class="!mt-0">
        <h3 class="pr-14 text-2xl font-semibold leading-tight">Générer un programme</h3>
        <p class="mt-2 text-ink-soft">Le coach conçoit tes séances à partir de ton profil, de ton matériel et de ta base d'exercices.</p>
      </div>

      <p class="text-sm font-medium text-brand">Étape {{ step }} sur 3 : {{ STEP_TITLES[step - 1] }}</p>

      <!-- Étape 1 : où en est l'utilisateur -->
      <div v-if="step === 1" class="space-y-6">
        <fieldset class="space-y-2">
          <legend class="label">Ces derniers temps, tu t'entraînes...</legend>
          <ChoiceCard
            v-for="option in ACTIVITY_OPTIONS"
            :key="option.value"
            name="activity"
            :label="option.label"
            :checked="answers.activity === option.value"
            @select="selectActivity(option.value)"
          />
        </fieldset>
        <fieldset>
          <legend class="label">Ta forme en ce moment</legend>
          <div class="grid grid-cols-3 gap-1.5">
            <button
              v-for="option in ENERGY_OPTIONS"
              :key="option.value"
              type="button"
              :aria-pressed="answers.energy === option.value"
              :class="chipClass(answers.energy === option.value)"
              @click="answers.energy = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </fieldset>
        <fieldset>
          <legend class="label">Une douleur à ménager pour ce programme ? (optionnel)</legend>
          <div class="flex flex-wrap gap-1.5">
            <button
              v-for="zone in PAIN_ZONES"
              :key="zone.value"
              type="button"
              :aria-pressed="answers.pain_zones.includes(zone.value)"
              :class="chipClass(answers.pain_zones.includes(zone.value))"
              @click="toggle(answers.pain_zones, zone.value)"
            >
              {{ zone.label }}
            </button>
          </div>
          <p class="mt-2 text-sm text-ink-soft">Les contraintes de ton profil sont déjà prises en compte.</p>
        </fieldset>
      </div>

      <!-- Étape 2 : contenu des séances -->
      <div v-if="step === 2" class="space-y-6">
        <div>
          <label for="session-type" class="label">Orientation / Type de séance</label>
          <select id="session-type" v-model="sessionType" class="field">
            <option value="MIXED">Mixte / Selon l'objectif du profil</option>
            <option value="HYPERTROPHY">Hypertrophie (Volume & Prise de muscle)</option>
            <option value="PURE_STRENGTH">Force pure (Charges lourdes & Neuro)</option>
            <option value="RUNNING_CARDIO">Course à pied & Cardio / Endurance</option>
            <option value="MOBILITY">Mobilité, Étirements & Récupération</option>
            <option value="HIIT">HIIT / Circuit training dynamique</option>
          </select>
          <p v-if="sessionType === 'PURE_STRENGTH' && isComeback" class="mt-2 text-sm text-ink-soft">
            Pour ta reprise, le coach remplace la force pure par du renforcement.
          </p>
        </div>

        <!-- Lieu : seulement si le profil en compte plusieurs -->
        <div v-if="places.length > 1">
          <label for="session-location" class="label">Lieu des séances</label>
          <select id="session-location" v-model="sessionLocation" class="field">
            <option value="">Répartir entre mes lieux</option>
            <option v-for="place in places" :key="place.value" :value="place.value">{{ place.label }}</option>
          </select>
          <p v-if="!sessionLocation" class="mt-2 text-sm text-ink-soft">Chaque séance est prévue pour un seul lieu, indiqué dans son titre.</p>
        </div>

        <fieldset>
          <legend class="label">Durée d'une séance (minutes)</legend>
          <div class="grid grid-cols-5 gap-1.5">
            <button
              v-for="duration in DURATION_OPTIONS"
              :key="duration"
              type="button"
              :aria-pressed="sessionDuration === duration"
              :class="chipClass(sessionDuration === duration)"
              @click="selectDuration(duration)"
            >
              {{ duration }}
            </button>
          </div>
          <p class="mt-2 text-sm text-ink-soft">Échauffement et repos compris.</p>
        </fieldset>
      </div>

      <!-- Étape 3 : planning -->
      <div v-if="step === 3" class="space-y-6">
        <fieldset>
          <legend class="label">Tes jours d'entraînement (une séance par jour choisi)</legend>
          <div class="grid grid-cols-7 gap-1">
            <button
              v-for="day in WEEK_DAYS"
              :key="day.id"
              type="button"
              :aria-label="day.label"
              :aria-pressed="answers.days.includes(day.id)"
              :class="chipClass(answers.days.includes(day.id))"
              class="!px-0"
              @click="toggle(answers.days, day.id)"
            >
              {{ day.label.slice(0, 3) }}
            </button>
          </div>
        </fieldset>
        <label class="flex items-center gap-3 min-h-[48px] cursor-pointer">
          <input v-model="addToPlanning" type="checkbox" class="w-6 h-6 accent-brand" />
          <span class="font-medium">Ajouter les séances au planning</span>
        </label>
        <template v-if="addToPlanning">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label for="program-time" class="label">Heure (optionnel)</label>
              <input id="program-time" v-model="answers.time" type="time" class="field" />
            </div>
            <div>
              <label for="program-start" class="label">À partir du</label>
              <input id="program-start" v-model="startDate" type="date" class="field" />
            </div>
          </div>
          <div>
            <label for="program-weeks" class="label">Pendant</label>
            <select id="program-weeks" v-model.number="answers.weeks" class="field">
              <option v-for="weeks in WEEKS_OPTIONS" :key="weeks" :value="weeks">{{ weeks }} semaines</option>
            </select>
          </div>
          <ReminderSettings />
        </template>
      </div>

      <div v-if="errorMsg" role="alert" class="p-4 bg-red-50 text-red-700 rounded-2xl">{{ errorMsg }}</div>

      <!-- Actions -->
      <div class="flex gap-2 pt-2">
        <button @click="step > 1 ? goTo(step - 1) : $emit('close')" class="btn-soft flex-1" :disabled="loading">
          {{ step > 1 ? 'Retour' : 'Annuler' }}
        </button>
        <button v-if="step < 3" @click="goTo(step + 1)" class="btn-primary flex-1">Continuer</button>
        <button v-else @click="generateAndSaveWorkouts" class="btn-primary flex-1" :disabled="loading">
          <span v-if="loading" class="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></span>
          {{ loading ? 'Génération...' : 'Générer' }}
        </button>
      </div>

    </div>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { supabase } from '../lib/supabase'
import AppIcon from './AppIcon.vue'
import ChoiceCard from './ChoiceCard.vue'
import ReminderSettings from './ReminderSettings.vue'
import { generatePrograms } from '../lib/coach/programGenerator'
import { TRAINING_LOCATIONS, trainingLocations } from '../lib/coach/equipment'
import { programTitle, saveProgram } from '../lib/programs'
import { WEEK_DAYS, localToday, recurringDates } from '../lib/schedule'

const props = defineProps({
  isOpen: Boolean
})

const emit = defineEmits(['close', 'saved'])

const sessionType = ref('MIXED')
const sessionDuration = ref(30)
const addToPlanning = ref(true)
const startDate = ref(localToday())
const step = ref(1)
const errorMsg = ref('')

const STEP_TITLES = ['où tu en es', 'tes séances', 'ton planning']
const DURATION_OPTIONS = [10, 15, 20, 25, 30, 40, 45, 60, 75, 90]
const WEEKS_OPTIONS = [2, 4, 6, 8, 12]
const ACTIVITY_OPTIONS = [
  { value: 'REGULAR', label: 'Régulièrement' },
  { value: 'WEEKS', label: 'Je reprends après quelques semaines' },
  { value: 'MONTHS', label: 'Je reprends après plusieurs mois' },
  { value: 'NEW', label: 'Je débute' }
]
const ENERGY_OPTIONS = [
  { value: 'LOW', label: 'Fatigué' },
  { value: 'NORMAL', label: 'Normale' },
  { value: 'HIGH', label: 'Au top' }
]
const PAIN_ZONES = [
  { value: 'NECK', label: 'Cou' },
  { value: 'SHOULDER', label: 'Épaule' },
  { value: 'ELBOW_WRIST', label: 'Coude / Poignet' },
  { value: 'LUMBAR', label: 'Bas du dos' },
  { value: 'HIP', label: 'Hanche' },
  { value: 'KNEE', label: 'Genou' },
  { value: 'ANKLE_FOOT', label: 'Cheville / Pied' }
]

// Réponses gardées avec le programme (programs.questionnaire)
const answers = reactive({ activity: '', energy: 'NORMAL', pain_zones: [], days: [1, 3, 5], time: '', weeks: 4 })
const isComeback = computed(() => ['MONTHS', 'NEW'].includes(answers.activity))

const chipClass = (active) => [
  'min-h-[48px] px-3 font-semibold rounded-2xl transition',
  active ? 'bg-brand text-white' : 'bg-brand-soft text-brand hover:bg-brand-muted'
]

const toggle = (list, value) => {
  const index = list.indexOf(value)
  if (index > -1) list.splice(index, 1)
  else list.push(value)
}

// Durée conseillée selon la situation, tant que l'utilisateur n'en a pas choisi une
let durationChosen = false
const selectDuration = (duration) => {
  sessionDuration.value = duration
  durationChosen = true
}
const selectActivity = (value) => {
  answers.activity = value
  errorMsg.value = ''
  if (!durationChosen) sessionDuration.value = isComeback.value ? 20 : value === 'WEEKS' ? 30 : 45
}

const goTo = (target) => {
  errorMsg.value = ''
  if (target > 1 && !answers.activity) {
    errorMsg.value = "Dis d'abord au coach où tu en es."
    return
  }
  step.value = target
}

// Lieux du profil, relus à chaque ouverture
const places = ref([])
const sessionLocation = ref('')

watch(() => props.isOpen, async (isOpen) => {
  if (!isOpen) return
  sessionLocation.value = ''
  errorMsg.value = ''
  step.value = 1
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const { data } = await supabase.from('profiles').select('training_locations').eq('id', user.id).single()
  places.value = TRAINING_LOCATIONS.filter((l) => trainingLocations(data).includes(l.value))
}, { immediate: true })

const loading = ref(false)

const generateAndSaveWorkouts = async () => {
  errorMsg.value = ''
  if (answers.days.length === 0) {
    errorMsg.value = "Choisis au moins un jour d'entraînement."
    return
  }
  if (addToPlanning.value && !startDate.value) {
    errorMsg.value = 'Choisis une date de début.'
    return
  }
  loading.value = true

  try {
    // 1. Récupérer l'utilisateur connecté
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error("Utilisateur non authentifié.")

    // 2. Récupérer le profil utilisateur
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    // 3. Récupérer le catalogue des exercices
    const { data: exercisesCatalog } = await supabase
      .from('exercises')
      .select('id, name, category, muscle_group, equipment')

    // 4. Génération par le moteur de règles (aucun appel externe)
    const generatedWorkouts = generatePrograms({
      profile,
      exercises: exercisesCatalog || [],
      locations: sessionLocation.value ? [sessionLocation.value] : undefined,
      sessionType: sessionType.value,
      sessionsCount: answers.days.length,
      duration: sessionDuration.value,
      answers
    })

    if (generatedWorkouts.length === 0) {
      throw new Error("Aucune séance n'a pu être générée avec ton matériel et tes contraintes.")
    }

    // 5. Enregistrer le programme et ses séances
    await saveProgram({
      userId: user.id,
      title: programTitle(sessionType.value, profile?.goal),
      sessions: generatedWorkouts,
      questionnaire: { ...answers, days: [...answers.days].sort(), duration: sessionDuration.value },
      schedule: addToPlanning.value
        ? { dates: recurringDates(answers.days, startDate.value, answers.weeks), time: answers.time }
        : null
    })

    emit('saved')
    emit('close')

  } catch (err) {
    console.error(err)
    errorMsg.value = "Erreur : " + err.message
  } finally {
    loading.value = false
  }
}
</script>