<template>
  <div class="min-h-dvh">
    <header class="bg-brand text-white rounded-b-[32px] pt-7 pb-8">
      <div class="max-w-3xl mx-auto px-4 sm:px-8">
        <h1 class="text-[32px] sm:text-4xl font-semibold tracking-tight leading-tight">{{ form.firstName || 'Mon profil' }}</h1>
        <p class="mt-1 text-brand-muted">Ces informations servent à adapter tes programmes.</p>
      </div>
    </header>

    <div v-if="loading" class="text-center py-16 text-ink-soft">Chargement de ton profil...</div>

    <div v-else class="max-w-3xl mx-auto px-4 sm:px-8 pt-8 space-y-10">

      <InstallCard />
      <UpdateCard />

      <section>
        <h2 class="text-2xl font-semibold mb-4">Informations</h2>
        <div class="grid grid-cols-1 min-[380px]:grid-cols-2 gap-4">
            <div>
              <label for="first-name" class="label">Prénom</label>
              <input id="first-name" v-model="form.firstName" type="text" autocomplete="given-name" class="field" />
            </div>
            <div>
              <label for="birth-date" class="label">Date de naissance</label>
              <input id="birth-date" v-model="form.birthDate" type="date" autocomplete="bday" class="field" />
            </div>
            <div>
              <label for="gender" class="label">Genre</label>
              <select id="gender" v-model="form.gender" class="field">
                <option value="">Ne pas préciser</option>
                <option value="MALE">Homme</option>
                <option value="FEMALE">Femme</option>
                <option value="OTHER">Autre</option>
              </select>
            </div>
            <div>
              <label for="height" class="label">Taille (cm)</label>
              <input id="height" v-model.number="form.height" type="number" inputmode="numeric" class="field" />
            </div>
        </div>
      </section>

      <section>
        <h2 class="text-2xl font-semibold mb-4">Objectif et niveau</h2>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div class="sm:col-span-3">
              <label for="goal" class="label">Objectif principal</label>
              <select id="goal" v-model="form.goal" class="field">
                <option value="HYPERTROPHY">Hypertrophie (Muscle)</option>
                <option value="STRENGTH">Force</option>
                <option value="WEIGHT_LOSS">Perte de poids</option>
                <option value="HEALTH">Santé / Bien-être</option>
                <option value="ENDURANCE">Endurance / Cardio</option>
              </select>
            </div>
            <div>
              <label for="level-strength" class="label">Musculation</label>
              <select id="level-strength" v-model="form.levelStrength" class="field">
                <option value="BEGINNER">Débutant</option>
                <option value="INTERMEDIATE">Intermédiaire</option>
                <option value="ADVANCED">Avancé</option>
              </select>
            </div>
            <div>
              <label for="level-cardio" class="label">Cardio et endurance</label>
              <select id="level-cardio" v-model="form.levelCardio" class="field">
                <option value="BEGINNER">Débutant</option>
                <option value="INTERMEDIATE">Intermédiaire</option>
                <option value="ADVANCED">Avancé</option>
              </select>
            </div>
            <div>
              <label for="level-mobility" class="label">Mobilité</label>
              <select id="level-mobility" v-model="form.levelMobility" class="field">
                <option value="BEGINNER">Débutant</option>
                <option value="INTERMEDIATE">Intermédiaire</option>
                <option value="ADVANCED">Avancé</option>
              </select>
            </div>
        </div>
      </section>

      <!-- Suivi du poids -->
      <section class="p-5 rounded-[30px] bg-brand-soft">
        <label class="flex items-center justify-between gap-4 cursor-pointer">
          <span>
            <span class="block text-2xl font-semibold">Suivi du poids</span>
            <span class="block text-ink-soft">Optionnel, une pesée par semaine</span>
          </span>
          <input type="checkbox" v-model="form.trackWeight" class="sr-only peer" />
          <span class="relative w-14 h-8 shrink-0 rounded-full bg-white peer-checked:bg-brand peer-focus-visible:ring-4 peer-focus-visible:ring-brand-light/50 transition after:content-[''] after:absolute after:top-1 after:left-1 after:w-6 after:h-6 after:rounded-full after:bg-brand-light peer-checked:after:bg-mint peer-checked:after:translate-x-6 after:transition"></span>
        </label>

        <div v-if="form.trackWeight" class="mt-5 space-y-5">
          <div>
            <label for="new-weight" class="label">Nouvelle pesée (kg)</label>
            <div class="flex gap-3">
              <input id="new-weight" v-model.number="newWeightValue" type="number" step="0.1" inputmode="decimal" placeholder="Ex : 75,5" class="field !bg-white flex-1 min-w-0" />
              <button @click="recordNewWeight" class="btn-primary">Ajouter</button>
            </div>
          </div>
          <div v-if="chartData.labels.length > 0" class="h-56 p-4 rounded-3xl bg-white">
            <Line :data="chartData" :options="chartOptions" />
          </div>
          <p v-else class="text-ink-soft">Aucune pesée pour le moment.</p>
        </div>
      </section>

      <ReminderSettings />

      <section class="space-y-6">
        <fieldset>
          <legend class="text-2xl font-semibold">Lieux d'entraînement</legend>
          <p class="mb-4 text-ink-soft">Tu peux choisir plusieurs lieux.</p>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <ChoiceCard
              v-for="loc in TRAINING_LOCATIONS"
              :key="loc.value"
              type="checkbox"
              name="training-location"
              :label="loc.label"
              :desc="loc.desc"
              :checked="form.trainingLocations.includes(loc.value)"
              @select="toggleLocation(loc.value)"
            />
          </div>
        </fieldset>
        <p v-if="form.trainingLocations.includes('GYM')" class="text-ink-soft">En salle, tout le matériel est considéré comme disponible.</p>
        <fieldset v-if="visibleEquipment.length > 0">
          <legend class="text-2xl font-semibold mb-4">{{ form.trainingLocations.includes('GYM') ? 'Matériel hors de la salle' : 'Matériel' }}</legend>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <ChoiceCard
              v-for="eq in visibleEquipment"
              :key="eq.value"
              type="checkbox"
              name="equipment"
              :label="eq.label"
              :checked="form.equipment.includes(eq.value)"
              @select="toggleEquipment(eq.value)"
            />
          </div>
        </fieldset>
        <MaxLoadFields v-if="maxLoadFields.length > 0" :fields="maxLoadFields" :loads="form.maxLoads" />
      </section>

      <section>
        <h2 class="text-2xl font-semibold">Santé</h2>
        <p class="mb-4 text-ink-soft">Tes sensibilités actuelles et tes anciens traumatismes</p>
        <InjuryEditor :items="form.injuriesList" />
      </section>

      <div class="flex flex-col sm:flex-row-reverse gap-3">
        <button @click="saveProfile" :disabled="saving" class="btn-primary sm:flex-1 min-h-[56px] text-lg">
          {{ saving ? 'Enregistrement...' : 'Enregistrer' }}
        </button>
        <button @click="restartOnboarding" class="btn-soft min-h-[56px]">Refaire l'onboarding</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { supabase } from '../lib/supabase'
import { useRouter } from 'vue-router'
import ChoiceCard from '../components/ChoiceCard.vue'
import InjuryEditor from '../components/InjuryEditor.vue'
import InstallCard from '../components/InstallCard.vue'
import UpdateCard from '../components/UpdateCard.vue'
import MaxLoadFields from '../components/MaxLoadFields.vue'
import ReminderSettings from '../components/ReminderSettings.vue'
import { TRAINING_LOCATIONS, cleanMaxLoads, equipmentOptionsFor, loadableEquipmentFor } from '../lib/coach/equipment'
import { Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js'

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler)

const router = useRouter()
const loading = ref(true)
const saving = ref(false)
const newWeightValue = ref(null)

const form = reactive({
  firstName: '',
  birthDate: '',
  gender: '',
  height: null,
  goal: 'HEALTH',
  levelStrength: 'INTERMEDIATE',
  levelCardio: 'INTERMEDIATE',
  levelMobility: 'INTERMEDIATE',
  trackWeight: false,
  trainingLocations: [],
  equipment: [],
  maxLoads: {},
  injuriesList: []
})

const chartData = reactive({
  labels: [],
  datasets: [
    {
      label: 'Poids (kg)',
      backgroundColor: 'rgba(67, 56, 202, 0.12)',
      borderColor: '#4338ca',
      borderWidth: 3,
      pointBackgroundColor: '#4338ca',
      fill: true,
      data: []
    }
  ]
})

const chartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false }
  },
  scales: {
    y: { grid: { color: '#dcd9ff' } },
    x: { grid: { display: false } }
  }
}

const granularEquipmentOptions = [
  { value: 'DUMBBELLS', label: 'Haltères ajustables' },
  { value: 'BARBELL', label: 'Barre olympique & disques' },
  { value: 'RESISTANCE_BANDS', label: 'Bandes de résistance' },
  { value: 'PULLUP_BAR', label: 'Barre de traction' },
  { value: 'DIP_BARS', label: 'Barres de dips' },
  { value: 'WEIGHTED_VEST', label: 'Gilet lesté' },
  { value: 'KETTLEBELL', label: 'Kettlebell' },
  { value: 'BENCH', label: 'Banc de musculation' },
  { value: 'MAT', label: 'Tapis de sol & Corde' }
]

const visibleEquipment = computed(() => equipmentOptionsFor(form.trainingLocations, granularEquipmentOptions))

const maxLoadFields = computed(() => loadableEquipmentFor(form.trainingLocations, form.equipment))

const toggleLocation = (val) => {
  const index = form.trainingLocations.indexOf(val)
  if (index > -1) form.trainingLocations.splice(index, 1)
  else form.trainingLocations.push(val)
}

const toggleEquipment = (val) => {
  const index = form.equipment.indexOf(val)
  if (index > -1) {
    form.equipment.splice(index, 1)
  } else {
    form.equipment.push(val)
  }
}

const fetchWeightHistory = async (userId) => {
  const { data } = await supabase
    .from('body_measurements')
    .select('weight, recorded_at')
    .eq('user_id', userId)
    .order('recorded_at', { ascending: true })

  if (data && data.length > 0) {
    chartData.labels = data.map(d => new Date(d.recorded_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' }))
    chartData.datasets[0].data = data.map(d => d.weight)
  }
}

const recordNewWeight = async () => {
  if (!newWeightValue.value) return
  try {
    const user = (await supabase.auth.getUser()).data.user
    if (user) {
      const { data: lastMeasurements, error: fetchError } = await supabase
        .from('body_measurements')
        .select('recorded_at')
        .eq('user_id', user.id)
        .order('recorded_at', { ascending: false })
        .limit(1)

      if (fetchError) throw fetchError

      if (lastMeasurements && lastMeasurements.length > 0) {
        const lastDate = new Date(lastMeasurements[0].recorded_at)
        const now = new Date()
        const diffTime = now - lastDate
        const diffDays = diffTime / (1000 * 60 * 60 * 24)

        if (diffDays < 7) {
          const daysLeft = Math.ceil(7 - diffDays)
          alert(`Ralentis un peu ! Tu ne peux enregistrer qu'une pesée par semaine. Réessaie dans ${daysLeft} jour(s).`)
          return
        }
      }

      const { error: insertError } = await supabase.from('body_measurements').insert([{
        user_id: user.id,
        weight: newWeightValue.value,
        recorded_at: new Date()
      }])

      if (insertError) throw insertError

      newWeightValue.value = null
      await fetchWeightHistory(user.id)
      alert('Pesée enregistrée avec succès !')
    }
  } catch (err) {
    console.error(err)
    alert("Erreur lors de l'enregistrement du poids.")
  }
}

onMounted(async () => {
  try {
    const user = (await supabase.auth.getUser()).data.user
    if (user) {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()

      if (data) {
        form.firstName = data.first_name || ''
        form.birthDate = data.birth_date || ''
        form.gender = data.gender || ''
        form.height = data.height || null
        form.goal = data.goal || 'HEALTH'
        form.levelStrength = data.level_strength || 'INTERMEDIATE'
        form.levelCardio = data.level_cardio || 'INTERMEDIATE'
        form.levelMobility = data.level_mobility || 'INTERMEDIATE'
        form.trackWeight = data.track_weight || false
        form.trainingLocations = data.training_locations || []
        form.equipment = data.equipment_access || []
        form.maxLoads = data.equipment_max_load || {}
        form.injuriesList = data.injuries_list || []
      }

      await fetchWeightHistory(user.id)
    }
  } catch (err) {
    console.error(err)
  } finally {
    loading.value = false
  }
})

const saveProfile = async () => {
  saving.value = true
  try {
    const user = (await supabase.auth.getUser()).data.user
    if (user) {
      const { error } = await supabase.from('profiles').upsert({
        id: user.id,
        first_name: form.firstName,
        birth_date: form.birthDate || null,
        gender: form.gender || null,
        height: form.height || null,
        goal: form.goal,
        level_strength: form.levelStrength,
        level_cardio: form.levelCardio,
        level_mobility: form.levelMobility,
        track_weight: form.trackWeight,
        training_locations: form.trainingLocations,
        equipment_access: form.equipment,
        equipment_max_load: cleanMaxLoads(form.equipment, form.maxLoads),
        injuries_list: form.injuriesList,
        updated_at: new Date()
      })
      
      if (error) throw error

      router.push('/dashboard')
    }
  } catch (err) {
    console.error(err)
    alert("Erreur lors de l'enregistrement.")
  } finally {
    saving.value = false
  }
}

const restartOnboarding = () => {
  router.push('/onboarding')
}
</script>