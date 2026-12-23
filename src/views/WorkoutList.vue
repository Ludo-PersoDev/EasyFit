<template>
  <div class="min-h-dvh px-4 pt-6 sm:px-8 sm:pt-10">
    <div class="w-full max-w-5xl mx-auto space-y-5">

      <header class="flex flex-wrap items-center gap-3">
        <h1 class="flex-1 text-[28px] min-[380px]:text-[32px] sm:text-4xl whitespace-nowrap font-semibold tracking-tight leading-tight">Mes séances</h1>
        <router-link to="/workout" class="btn-soft !px-5">
          <AppIcon name="plus" />
          Créer
        </router-link>
        <button @click="isAiModalOpen = true" class="btn-mint w-full sm:w-auto min-h-[54px] text-lg">
          Générer un programme
        </button>
      </header>

      <div v-if="loading" class="text-center py-16 text-ink-soft">
        Chargement de tes séances...
      </div>

      <div v-else-if="errorMsg" class="p-6 rounded-3xl bg-red-50 text-red-700">
        {{ errorMsg }}
      </div>

      <div v-else-if="groups.length === 0 && standalone.length === 0" class="py-14 px-6 rounded-[30px] bg-brand-soft text-center">
        <AppIcon name="lift" class="!w-16 !h-16 mx-auto text-brand" />
        <p class="mt-3 text-xl font-semibold">Aucune séance pour le moment</p>
        <p class="mt-1 text-ink-soft">Génère un programme adapté à ton profil, ou crée ta première séance.</p>
      </div>

      <div v-else class="space-y-5">
        <!-- Un bloc repliable par programme -->
        <details v-for="program in groups" :key="program.id" open class="program rounded-[30px] bg-brand text-white">
          <summary class="flex items-center gap-2 p-5 pr-3 cursor-pointer list-none rounded-[30px]">
            <div class="flex-1 min-w-0">
              <h2 class="text-2xl font-semibold leading-tight">{{ program.title }}</h2>
              <p class="mt-1 text-brand-muted">{{ sessionsLabel(program.workouts.length) }}<template v-if="upcomingOf(program).length > 0">, {{ upcomingOf(program).length }} à venir</template></p>
              <p v-if="upcomingOf(program).length > 0" class="text-brand-muted">Prochaine : {{ formatDay(upcomingOf(program)[0].scheduled_date) }}</p>
            </div>
            <button
              type="button"
              :aria-label="`Supprimer ${program.title}`"
              title="Supprimer le programme"
              @click.prevent="programToDelete = program"
              class="btn-icon hover:bg-white/15"
            >
              <AppIcon name="trash" />
            </button>
            <AppIcon name="chevron" class="chevron transition-transform" />
          </summary>
          <div v-if="program.workouts.length > 0" class="px-3 pb-3">
            <button @click="programToPlan = program" class="btn-mint w-full sm:w-auto">
              <AppIcon name="calendar" class="!w-5 !h-5" />
              {{ upcomingOf(program).length > 0 ? 'Modifier le planning' : 'Planifier tout le programme' }}
            </button>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 px-3 pb-3">
            <WorkoutCard
              v-for="(workout, index) in program.workouts"
              :key="workout.id"
              :workout="workout"
              :position="index + 1"
              @delete="confirmDeleteWorkout"
              @schedule="openModal"
            />
          </div>
        </details>

        <!-- Séances créées à la main ou détachées de leur programme -->
        <section v-if="standalone.length > 0" class="space-y-3">
          <h2 v-if="groups.length > 0" class="pt-2 text-xl font-semibold">Séances hors programme</h2>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            <WorkoutCard
              v-for="workout in standalone"
              :key="workout.id"
              :workout="workout"
              @delete="confirmDeleteWorkout"
              @schedule="openModal"
            />
          </div>
        </section>
      </div>

    </div>

    <!-- Modale de suppression d'un programme -->
    <div v-if="programToDelete" class="overlay">
      <div class="sheet sm:max-w-md space-y-4">
        <h3 class="text-2xl font-semibold">Supprimer le programme</h3>
        <p class="text-ink-soft">
          Que faire des séances de <span class="font-semibold text-ink">"{{ programToDelete.title }}"</span> ?
          Les supprimer retire aussi leurs dates à venir du planning. Tes progrès déjà enregistrés sont conservés.
        </p>

        <div class="space-y-2 pt-2">
          <button 
            @click="removeProgram(false)" 
            :disabled="deletingProgram"
            class="btn-primary w-full"
          >
            Garder les séances
          </button>
          <button 
            @click="removeProgram(true)" 
            :disabled="deletingProgram"
            class="btn-danger w-full"
          >
            Supprimer aussi les séances
          </button>
          <button 
            @click="programToDelete = null" 
            :disabled="deletingProgram"
            class="btn-soft w-full"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>

    <!-- Modale de confirmation de suppression -->
    <div v-if="isDeleteModalOpen" class="overlay">
      <div class="sheet sm:max-w-md space-y-4">
        <h3 class="text-2xl font-semibold">Supprimer le modèle</h3>
        <p class="text-ink-soft">
          Voulez-vous vraiment supprimer le modèle de séance <span class="font-semibold text-ink">"{{ workoutToDelete?.title }}"</span> ? Ses dates à venir seront retirées du planning. Tes progrès déjà enregistrés sont conservés.
        </p>

        <div class="space-y-2 pt-2">
          <button 
            @click="deleteWorkout" 
            class="btn-danger w-full"
          >
            Oui, supprimer définitivement
          </button>
          <button 
            @click="isDeleteModalOpen = false" 
            class="btn-soft w-full"
          >
            Annuler
          </button>
        </div>
      </div>
    </div>

    <ProgramPlanner v-if="programToPlan" :program="programToPlan" @close="programToPlan = null" @saved="onScheduled" />

    <!-- Modale de planification classique -->
    <div v-if="isModalOpen" class="overlay">
      <div class="sheet">
        <button 
          @click="isModalOpen = false" 
          aria-label="Fermer"
          class="btn-icon absolute top-4 right-4 bg-brand-soft text-brand"
        >
          <AppIcon name="close" />
        </button>
        <ScheduleForm :workoutId="selectedWorkoutId" @scheduled="onScheduled" />
      </div>
    </div>

    <!-- Modale de génération de programme IA -->
    <AiWorkoutModal 
      :isOpen="isAiModalOpen" 
      @close="isAiModalOpen = false" 
      @saved="fetchWorkouts" 
    />

  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { supabase } from '../lib/supabase'
import ScheduleForm from '../components/ScheduleForm.vue'
import AiWorkoutModal from '../components/AiWorkoutModal.vue'
import AppIcon from '../components/AppIcon.vue'
import ProgramPlanner from '../components/ProgramPlanner.vue'
import WorkoutCard from '../components/WorkoutCard.vue'
import { deleteProgram, groupByProgram } from '../lib/programs'
import { byDate, formatDay, localToday } from '../lib/schedule'
import { syncAppReminders } from '../lib/appReminders'

const groups = ref([])
const standalone = ref([])
const loading = ref(true)
const errorMsg = ref('')

const isModalOpen = ref(false)
const selectedWorkoutId = ref(null)

const isDeleteModalOpen = ref(false)
const workoutToDelete = ref(null)

const programToDelete = ref(null)
const deletingProgram = ref(false)

const programToPlan = ref(null)
const upcoming = ref([]) // séances planifiées non faites, à partir d'aujourd'hui

const upcomingOf = (program) => upcoming.value.filter(s => s.workouts?.program_id === program.id)

const onScheduled = () => {
  isModalOpen.value = false
  programToPlan.value = null
  fetchWorkouts()
}

const sessionsLabel = (count) => `${count} séance${count > 1 ? 's' : ''}`

// État pour la modale IA
const isAiModalOpen = ref(false)

const fetchWorkouts = async () => {
  loading.value = true
  // Appelé aussi après une suppression, qui retire des séances du planning
  syncAppReminders()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const [programsResult, workoutsResult, upcomingResult] = await Promise.all([
    supabase.from('programs').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    supabase.from('workouts')
      .select('*, workout_exercises ( exercise_name, sets, reps, is_cardio, duration_minutes, distance_km )')
      .eq('user_id', user.id).order('created_at', { ascending: false }),
    supabase.from('scheduled_workouts')
      .select('id, scheduled_date, scheduled_time, workouts ( program_id )')
      .eq('user_id', user.id).gte('scheduled_date', localToday()).or('status.is.null,status.neq.completed')
  ])

  const error = programsResult.error || workoutsResult.error || upcomingResult.error
  errorMsg.value = error ? "Impossible de charger tes séances : " + error.message : ''
  if (!error) {
    const grouped = groupByProgram(programsResult.data, workoutsResult.data)
    groups.value = grouped.groups
    standalone.value = grouped.standalone
    upcoming.value = upcomingResult.data.sort(byDate)
  }
  loading.value = false
}

const openModal = (workoutId) => {
  selectedWorkoutId.value = workoutId
  isModalOpen.value = true
}

const confirmDeleteWorkout = (workout) => {
  workoutToDelete.value = workout
  isDeleteModalOpen.value = true
}

const deleteWorkout = async () => {
  if (!workoutToDelete.value) return

  const { error } = await supabase
    .from('workouts')
    .delete()
    .eq('id', workoutToDelete.value.id)

  if (error) {
    alert("Erreur lors de la suppression : " + error.message)
  } else {
    isDeleteModalOpen.value = false
    workoutToDelete.value = null
    fetchWorkouts()
  }
}

const removeProgram = async (withWorkouts) => {
  deletingProgram.value = true
  const { error } = await deleteProgram(programToDelete.value.id, { withWorkouts })
  deletingProgram.value = false

  if (error) {
    alert("Erreur lors de la suppression : " + error.message)
  } else {
    programToDelete.value = null
    fetchWorkouts()
  }
}

onMounted(() => {
  fetchWorkouts()
})
</script>

<style scoped>
.program summary::-webkit-details-marker {
  display: none;
}

.program[open] .chevron {
  transform: rotate(180deg);
}
</style>
