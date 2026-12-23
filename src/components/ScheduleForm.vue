<template>
  <div class="space-y-6">
    <h3 class="pr-14 text-2xl font-semibold">Planifier une séance</h3>

    <!-- Choix des jours de la semaine (sélection multiple) -->
    <div>
      <p class="label">Jours de la semaine</p>
      <div class="flex flex-wrap gap-2">
        <button 
          v-for="day in WEEK_DAYS" 
          :key="day.id"
          :aria-pressed="selectedDays.includes(day.id)" 
          @click="toggleDay(day.id)"
          type="button"
          :class="selectedDays.includes(day.id) ? 'bg-brand text-white' : 'bg-brand-soft text-brand hover:bg-brand-muted'"
          class="min-h-[48px] px-4 rounded-2xl font-semibold transition text-center"
        >
          {{ day.label }}
        </button>
      </div>
    </div>

    <!-- Choix de la date de départ (calendrier) -->
    <div>
      <label for="start-date" class="label">Date de début</label>
      <input id="start-date" v-model="startDate" type="date" class="field" />
    </div>

    <div>
      <label for="start-time" class="label">Heure (optionnel)</label>
      <input id="start-time" v-model="startTime" type="time" class="field" />
    </div>

    <!-- Choix du nombre de semaines (cycle) -->
    <div>
      <div class="flex justify-between items-center mb-1">
        <label for="weeks-count" class="label !mb-0">Nombre de semaines (cycle)</label>
        <span class="text-lg font-semibold text-brand">{{ weeksCount }} semaines</span>
      </div>
      <input id="weeks-count" v-model.number="weeksCount" type="range" min="1" max="12" class="w-full h-11 accent-brand cursor-pointer" />
      <div class="flex justify-between text-sm text-ink-soft">
        <span>1 sem.</span>
        <span>6 sem.</span>
        <span>12 sem.</span>
      </div>
    </div>

    <button @click="handleSchedule" class="btn-primary w-full min-h-[56px] text-lg">
      Générer le planning
    </button>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import { supabase } from '../lib/supabase'
import { WEEK_DAYS, localToday, recurringDates } from '../lib/schedule'

const props = defineProps({
  workoutId: {
    type: String,
    required: true
  }
})

// Déclaration de l'événement émis vers le parent pour fermer la modale
const emit = defineEmits(['scheduled'])

const selectedDays = ref([1]) // Par défaut Lundi[cite: 1]
const startDate = ref(localToday()) // Date du jour par défaut
const startTime = ref('')
const weeksCount = ref(6)  // Par défaut 6 semaines[cite: 1]

// Gestion de la sélection multiple des jours
const toggleDay = (dayId) => {
  if (selectedDays.value.includes(dayId)) {
    selectedDays.value = selectedDays.value.filter(d => d !== dayId)
  } else {
    selectedDays.value.push(dayId)
  }
}

// Action d'enregistrement dans Supabase et fermeture de la modale
const handleSchedule = async () => {
  if (selectedDays.value.length === 0) {
    alert("Veuillez sélectionner au moins un jour d'entraînement.")
    return
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const dates = recurringDates(selectedDays.value, startDate.value, weeksCount.value)

  const recordsToInsert = dates.map(date => ({
    user_id: user.id,
    workout_id: props.workoutId,
    scheduled_date: date,
    scheduled_time: startTime.value || null,
    status: 'pending'
  }))

  const { error } = await supabase
    .from('scheduled_workouts')
    .insert(recordsToInsert)

  if (error) {
    alert("Erreur : " + error.message)
  } else {
    alert(`✅ Planning généré avec succès (${dates.length} séances planifiées) !`)
    // On prévient le parent de fermer la modale
    emit('scheduled')
  }
}
</script>