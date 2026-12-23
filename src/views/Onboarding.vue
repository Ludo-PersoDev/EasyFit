<template>
  <div class="min-h-dvh bg-brand flex flex-col sm:items-center sm:justify-center sm:p-6">
    <div class="w-full max-w-xl flex-1 sm:flex-none flex flex-col">

      <!-- En-tête : un segment par étape -->
      <header class="px-6 pt-6 pb-6 text-white">
        <div class="grid grid-cols-4 gap-2" role="progressbar" aria-label="Avancement" :aria-valuenow="step" aria-valuemin="1" aria-valuemax="4">
          <span v-for="n in 4" :key="n" class="h-2 rounded-full transition-colors" :class="n <= step ? 'bg-mint' : 'bg-brand-light'"></span>
        </div>
        <p class="mt-5 text-brand-muted">Étape {{ step }} sur 4</p>
        <h1 class="mt-1 text-[32px] font-semibold tracking-tight leading-tight">{{ stepTitles[step - 1].title }}</h1>
        <p class="mt-1 text-brand-muted">{{ stepTitles[step - 1].subtitle }}</p>
      </header>

      <div class="flex-1 flex flex-col bg-white rounded-t-[32px] sm:rounded-[32px] px-6 pt-7 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div class="flex-1">

          <!-- Étape 1 : infos de base -->
          <div v-if="step === 1" class="space-y-5">
            <div>
              <label for="first-name" class="label">Prénom</label>
              <input id="first-name" v-model="form.firstName" type="text" autocomplete="given-name" class="field" />
            </div>
            <div class="grid grid-cols-1 min-[380px]:grid-cols-2 gap-4">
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
              <input id="height" v-model.number="form.height" type="number" inputmode="numeric" placeholder="Ex : 175" class="field" />
            </div>
            <div>
              <label for="weight" class="label">Poids actuel (kg)</label>
              <input
                id="weight"
                v-model.number="form.weight"
                type="number"
                step="0.1"
                inputmode="decimal"
                :disabled="!form.enableWeight"
                :placeholder="weightPlaceholder"
                :class="weightInputClass"
              />
            </div>
            </div>

            <label class="flex items-center gap-3 min-h-[44px] cursor-pointer">
              <input type="checkbox" v-model="form.enableWeight" class="w-6 h-6 accent-brand" @change="handleWeightToggle" />
              <span>Renseigner mon poids actuel</span>
            </label>
            <p class="text-ink-soft">Tout est optionnel ici, et modifiable à tout moment depuis ton profil.</p>
          </div>

          <!-- Étape 2 : objectif et niveaux -->
          <div v-if="step === 2" class="space-y-7">
            <fieldset class="space-y-2">
              <legend class="text-xl font-semibold mb-3">Objectif principal</legend>
              <ChoiceCard
                v-for="goalOption in goalOptions"
                :key="goalOption.value"
                name="goal"
                :label="goalOption.label"
                :desc="goalOption.desc"
                :checked="form.goal === goalOption.value"
                @select="form.goal = goalOption.value"
              />
            </fieldset>
            <div>
              <h2 class="text-xl font-semibold mb-3">Ton niveau</h2>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            </div>
          </div>

          <!-- Étape 3 : lieu et matériel -->
          <div v-if="step === 3" class="space-y-7">
            <fieldset class="space-y-2">
              <legend class="text-xl font-semibold">Où t'entraînes-tu ?</legend>
              <p class="!mb-3 text-ink-soft">Tu peux choisir plusieurs lieux.</p>
            <ChoiceCard
              v-for="loc in TRAINING_LOCATIONS"
              :key="loc.value"
              type="checkbox"
              name="training-location"
              :label="loc.label"
              :desc="loc.desc"
              :checked="form.trainingLocations.includes(loc.value)"
              @select="toggleLocation(loc.value); errorMsg = ''"
            />
            </fieldset>

            <p v-if="form.trainingLocations.includes('GYM')" class="p-4 rounded-2xl bg-brand-soft">
              En salle, tout le matériel est considéré comme disponible.
            </p>
            <fieldset v-if="visibleEquipment.length > 0" class="space-y-2">
              <legend class="text-xl font-semibold">{{ form.trainingLocations.includes('GYM') ? 'Ton matériel hors de la salle' : 'Ton matériel' }}</legend>
              <p class="!mb-3 text-ink-soft">Seuls les exercices réalisables avec ce matériel te seront proposés.</p>
            <ChoiceCard
              v-for="eq in visibleEquipment"
              :key="eq.value"
              type="checkbox"
              name="equipment"
              :label="eq.label"
              :checked="form.equipment.includes(eq.value)"
              @select="toggleEquipment(eq.value)"
            />
            </fieldset>
            <MaxLoadFields v-if="maxLoadFields.length > 0" :fields="maxLoadFields" :loads="form.maxLoads" />
          </div>

          <!-- Étape 4 : santé -->
          <InjuryEditor v-if="step === 4" :items="form.injuriesList" />
        </div>

        <p v-if="errorMsg" role="alert" class="mt-5 p-4 bg-red-50 text-red-700 rounded-2xl">{{ errorMsg }}</p>

        <div class="flex items-center gap-3 pt-7">
          <button v-if="step > 1" @click="step--" class="btn-soft min-h-[56px]">Retour</button>
          <button @click="nextStep" class="btn-primary flex-1 min-h-[56px] text-lg">
            {{ step === 4 ? 'Terminer' : 'Suivant' }}
          </button>
        </div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { supabase } from '../lib/supabase'
import { useRouter } from 'vue-router'
import ChoiceCard from '../components/ChoiceCard.vue'
import InjuryEditor from '../components/InjuryEditor.vue'
import MaxLoadFields from '../components/MaxLoadFields.vue'
import { TRAINING_LOCATIONS, cleanMaxLoads, equipmentOptionsFor, loadableEquipmentFor } from '../lib/coach/equipment'

const router = useRouter()
const step = ref(1)
const errorMsg = ref('')

const form = reactive({
  firstName: '', 
  birthDate: '', 
  gender: '',
  height: null, 
  weight: null,
  enableWeight: false,
  goal: 'HEALTH', 
  levelStrength: 'INTERMEDIATE',
  levelCardio: 'INTERMEDIATE',
  levelMobility: 'INTERMEDIATE',
  trainingLocations: [],
  equipment: [], 
  maxLoads: {},
  injuriesList: []
})

const weightPlaceholder = computed(() => form.enableWeight ? 'Ex: 70' : 'Non renseigné')

const weightInputClass = computed(() => [
  'field',
  !form.enableWeight && 'opacity-60 cursor-not-allowed'
])

const handleWeightToggle = () => {
  if (!form.enableWeight) {
    form.weight = null
  }
}

const stepTitles = [
  { title: "Faisons connaissance !", subtitle: "Renseigne tes informations de base." },
  { title: "Objectif et niveau", subtitle: "Définis tes buts et ton niveau actuel par discipline." },
  { title: "Lieu et matériel", subtitle: "Dis-nous où tu t'entraînes et avec quoi." },
  { title: "Santé", subtitle: "Personnalise tes zones de vigilance et antécédents." }
]

const goalOptions = [
  { value: 'HYPERTROPHY', label: 'Hypertrophie', desc: 'Prendre du muscle et sculpter sa silhouette' },
  { value: 'STRENGTH', label: 'Force', desc: 'Maximiser les charges et la puissance pure' },
  { value: 'WEIGHT_LOSS', label: 'Perte de poids', desc: 'Sèche, cardio et diminution de la masse grasse' },
  { value: 'HEALTH', label: 'Santé / Bien-être', desc: 'Forme générale, posture et vitalité au quotidien' },
  { value: 'ENDURANCE', label: 'Endurance / Cardio', desc: 'Développer le souffle et l’endurance globale' }
]

const granularEquipmentOptions = [
  { value: 'DUMBBELLS', label: 'Haltères ajustables' },
  { value: 'BARBELL', label: 'Barre olympique & disques' },
  { value: 'RESISTANCE_BANDS', label: 'Bandes de résistance / Élastiques' },
  { value: 'PULLUP_BAR', label: 'Barre de traction' },
  { value: 'DIP_BARS', label: 'Barres de dips / Station' },
  { value: 'WEIGHTED_VEST', label: 'Gilet lesté' },
  { value: 'KETTLEBELL', label: 'Kettlebell' },
  { value: 'BENCH', label: 'Banc de musculation inclinable' },
  { value: 'MAT', label: 'Tapis de sol & Corde à sauter' }
]

const visibleEquipment = computed(() =>
  form.trainingLocations.length > 0 ? equipmentOptionsFor(form.trainingLocations, granularEquipmentOptions) : []
)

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

const nextStep = async () => {
  errorMsg.value = ''
  if (step.value === 3 && form.trainingLocations.length === 0) {
    errorMsg.value = "Choisis d'abord où tu t'entraînes."
    return
  }
  if (step.value < 4) {
    step.value++
  } else {
    const authData = await supabase.auth.getUser()
    const user = authData?.data?.user
    
    if (!user) {
      console.error("Utilisateur non authentifié")
      return
    }

    const { error: profileError } = await supabase.from('profiles').upsert({
      id: user.id,
      first_name: form.firstName || 'Sportif',
      birth_date: form.birthDate || null,
      gender: form.gender || null,
      height: form.height || null,
      goal: form.goal,
      level_strength: form.levelStrength,
      level_cardio: form.levelCardio,
      level_mobility: form.levelMobility,
      training_locations: form.trainingLocations,
      equipment_access: form.equipment,
      equipment_max_load: cleanMaxLoads(form.equipment, form.maxLoads),
      injuries_list: form.injuriesList,
      updated_at: new Date()
    }, { onConflict: 'id' })

    if (profileError) {
      console.error("Erreur lors de la mise à jour du profil :", profileError.message)
      errorMsg.value = "Ton profil n'a pas pu être enregistré. Réessaie dans un instant."
      return
    }

    if (form.enableWeight && form.weight) {
      const { error: weightError } = await supabase.from('body_measurements').insert({
        user_id: user.id,
        weight: form.weight,
        recorded_at: new Date()
      })

      if (weightError) {
        console.error("Erreur lors de l'enregistrement du poids :", weightError.message)
      }
    }

    router.push('/dashboard')
  }
}
</script>