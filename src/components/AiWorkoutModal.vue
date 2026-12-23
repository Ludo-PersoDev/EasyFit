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

      <!-- Formulaire de configuration de la génération -->
      <div class="space-y-4">
        <!-- Type de séance -->
        <div>
          <label for="session-type" class="label">Orientation / Type de séance</label>
          <select
            id="session-type"
            v-model="sessionType" 
            class="field"
          >
            <option value="MIXED">Mixte / Selon l'objectif du profil</option>
            <option value="HYPERTROPHY">Hypertrophie (Volume & Prise de muscle)</option>
            <option value="PURE_STRENGTH">Force pure (Charges lourdes & Neuro)</option>
            <option value="RUNNING_CARDIO">Course à pied & Cardio / Endurance</option>
            <option value="MOBILITY">Mobilité, Étirements & Récupération</option>
            <option value="HIIT">HIIT / Circuit training dynamique</option>
          </select>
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

        <!-- Nombre de séances (Curseur de 1 à 7) -->
        <div>
          <div class="flex justify-between items-center mb-1">
            <label for="sessions-count" class="label !mb-0">Nombre de séances à générer</label>
            <span class="text-lg font-semibold text-brand">{{ sessionsCount }} {{ sessionsCount > 1 ? 'séances' : 'séance' }}</span>
          </div>
          <input 
            id="sessions-count"
            type="range" 
            v-model.number="sessionsCount" 
            min="1" 
            max="7" 
            step="1"
            class="w-full h-11 accent-brand cursor-pointer"
          />
          <div class="flex justify-between text-sm text-ink-soft px-1">
            <span>1</span>
            <span>3</span>
            <span>5</span>
            <span>7</span>
          </div>
        </div>

        <!-- Durée estimée par séance (Intervalles sélectionnables) -->
        <div>
          <p class="label">Durée estimée par séance (minutes)</p>
          <div class="grid grid-cols-5 gap-1.5">
            <button 
              v-for="duration in durationOptions" 
              :key="duration"
              :aria-pressed="sessionDuration === duration"
              type="button"
              @click="sessionDuration = duration"
              :class="[
                'min-h-[48px] font-semibold rounded-2xl transition',
                sessionDuration === duration 
                  ? 'bg-brand text-white' 
                  : 'bg-brand-soft text-brand hover:bg-brand-muted'
              ]"
            >
              {{ duration }}
            </button>
          </div>
        </div>

        <div v-if="errorMsg" class="p-4 bg-red-50 text-red-700 rounded-2xl">
          {{ errorMsg }}
        </div>
      </div>

      <!-- Actions -->
      <div class="flex gap-2 pt-2">
        <button 
          @click="$emit('close')" 
          class="btn-soft flex-1"
          :disabled="loading"
        >
          Annuler
        </button>
        <button 
          @click="generateAndSaveWorkouts" 
          class="btn-primary flex-1"
          :disabled="loading"
        >
          <span v-if="loading" class="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></span>
          {{ loading ? 'Génération...' : 'Générer' }}
        </button>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { supabase } from '../lib/supabase'
import AppIcon from './AppIcon.vue'
import { generatePrograms } from '../lib/coach/programGenerator'
import { TRAINING_LOCATIONS, trainingLocations } from '../lib/coach/equipment'
import { programTitle, saveProgram } from '../lib/programs'

const props = defineProps({
  isOpen: Boolean
})

const emit = defineEmits(['close', 'saved'])

const sessionType = ref('MIXED')
const sessionsCount = ref(3)
const sessionDuration = ref(45)
const durationOptions = [30, 45, 60, 75, 90]

// Lieux du profil, relus à chaque ouverture
const places = ref([])
const sessionLocation = ref('')

watch(() => props.isOpen, async (isOpen) => {
  if (!isOpen) return
  sessionLocation.value = ''
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const { data } = await supabase.from('profiles').select('training_locations').eq('id', user.id).single()
  places.value = TRAINING_LOCATIONS.filter((l) => trainingLocations(data).includes(l.value))
}, { immediate: true })

const loading = ref(false)
const errorMsg = ref('')

const generateAndSaveWorkouts = async () => {
  loading.value = true
  errorMsg.value = ''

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
      sessionsCount: sessionsCount.value,
      duration: sessionDuration.value
    })

    if (generatedWorkouts.length === 0) {
      throw new Error("Aucune séance n'a pu être générée avec ton matériel et tes contraintes.")
    }

    // 5. Enregistrer le programme et ses séances
    await saveProgram({
      userId: user.id,
      title: programTitle(sessionType.value, profile?.goal),
      sessions: generatedWorkouts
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