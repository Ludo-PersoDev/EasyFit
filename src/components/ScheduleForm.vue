<template>
  <div class="space-y-6">
    <h3 class="pr-14 text-2xl font-semibold">Planifier une séance</h3>

    <!-- Choix des jours de la semaine (sélection multiple) -->
    <div>
      <p class="label">Jours de la semaine</p>
      <div class="flex flex-wrap gap-2">
        <button 
          v-for="day in weekDays" 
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

const props = defineProps({
  workoutId: {
    type: String,
    required: true
  }
})

// Déclaration de l'événement émis vers le parent pour fermer la modale
const emit = defineEmits(['scheduled'])

const weekDays = [
  { id: 1, label: 'Lundi' },
  { id: 2, label: 'Mardi' },
  { id: 3, label: 'Mercredi' },
  { id: 4, label: 'Jeudi' },
  { id: 5, label: 'Vendredi' },
  { id: 6, label: 'Samedi' },
  { id: 7, label: 'Dimanche' }
]

const selectedDays = ref([1]) // Par défaut Lundi[cite: 1]
const startDate = ref(new Date().toISOString().split('T')[0]) // Date du jour par défaut
const weeksCount = ref(6)  // Par défaut 6 semaines[cite: 1]

// Gestion de la sélection multiple des jours
const toggleDay = (dayId) => {
  if (selectedDays.value.includes(dayId)) {
    selectedDays.value = selectedDays.value.filter(d => d !== dayId)
  } else {
    selectedDays.value.push(dayId)
  }
}

// Fonction de génération des dates récurrente pour chaque jour sélectionné
const generateRecurringDates = (daysList, startInputDate, count) => {
  let allDates = []
  const start = new Date(startInputDate)

  for (let w = 0; w < count; w++) {
    daysList.forEach(targetDay => {
      let current = new Date(start)
      current.setDate(current.getDate() + (w * 7))

      let currentDay = current.getDay()
      currentDay = currentDay === 0 ? 7 : currentDay

      let distance = targetDay - currentDay
      if (distance < 0) {
        distance += 7
      }
      current.setDate(current.getDate() + distance)

      allDates.push(current.toISOString().split('T')[0])
    })
  }

  return allDates
}

// Action d'enregistrement dans Supabase et fermeture de la modale
const handleSchedule = async () => {
  if (selectedDays.value.length === 0) {
    alert("Veuillez sélectionner au moins un jour d'entraînement.")
    return
  }

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const dates = generateRecurringDates(selectedDays.value, startDate.value, weeksCount.value)

  const recordsToInsert = dates.map(date => ({
    user_id: user.id,
    workout_id: props.workoutId,
    scheduled_date: date,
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