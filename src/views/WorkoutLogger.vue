<template>
  <div class="min-h-dvh px-4 pt-4 sm:px-8 sm:pt-8 pb-32">
    <div class="w-full max-w-4xl mx-auto space-y-6">

      <header class="flex items-center gap-2">
        <router-link to="/workoutlist" aria-label="Revenir aux séances" class="btn-icon -ml-2 text-brand hover:bg-brand-soft"><AppIcon name="left" /></router-link>
        <h1 class="text-[28px] sm:text-4xl font-semibold tracking-tight leading-tight">{{ isEditing ? 'Modifier la séance' : 'Nouvelle séance' }}</h1>
      </header>

      <div>
        <label for="workout-title" class="label">Titre</label>
        <input id="workout-title" v-model="workoutTitle" type="text" placeholder="Ex : Haut du corps, force" class="field" />
      </div>

      <!-- Blocs d'exercices -->
      <section
        v-for="(block, bIndex) in exerciseBlocks"
        :key="bIndex"
        class="rounded-[30px]"
        :class="{ 'p-3 bg-brand': block.isSupersetGroup }"
      >
        <p v-if="block.isSupersetGroup" class="px-2 pt-1 pb-3 text-white"><span class="text-lg font-semibold">Superset</span>, {{ block.exercises.length }} exercices enchaînés</p>

        <div class="grid gap-3" :class="{ 'md:grid-cols-2': block.isSupersetGroup }">
          <article v-for="(elem, subIndex) in block.exercises" :key="elem.originalIndex" class="p-4 rounded-3xl bg-brand-soft space-y-4">
            <div class="flex items-center gap-2">
              <h2 class="flex-1 min-w-0 pl-1 text-xl font-semibold leading-tight break-words">{{ elem.item.exercise_name || `Exercice ${elem.originalIndex + 1}` }}</h2>
              <button @click="removeExerciseRow(elem.originalIndex)" :aria-label="`Supprimer ${elem.item.exercise_name || 'cet exercice'}`" title="Supprimer" class="btn-icon text-brand hover:bg-brand-muted"><AppIcon name="trash" /></button>
            </div>

            <button v-if="!elem.item.exercise_name" @click="openExerciseModal(elem.originalIndex)" class="btn-primary w-full">
              <AppIcon name="search" />
              Choisir un exercice
            </button>
            <div v-else class="flex flex-wrap items-center gap-2">
              <button @click="openExerciseModal(elem.originalIndex)" class="btn !px-4 bg-white hover:bg-brand-muted text-brand">Changer</button>
              <div class="flex-1 grid grid-cols-2 p-1 rounded-full bg-white">
                <button @click="elem.item.is_cardio = false" :aria-pressed="!elem.item.is_cardio" :class="!elem.item.is_cardio ? 'bg-brand text-white' : 'text-brand'" class="min-h-[44px] px-1 rounded-full font-semibold transition">Muscu</button>
                <button @click="setCardio(elem.item)" :aria-pressed="elem.item.is_cardio" :class="elem.item.is_cardio ? 'bg-brand text-white' : 'text-brand'" class="min-h-[44px] px-1 rounded-full font-semibold transition">Cardio</button>
              </div>
            </div>

            <template v-if="elem.item.is_cardio">
              <div class="grid grid-cols-2 gap-3">
                <label><span class="label">Durée (min)</span><input v-model.number="elem.item.duration_minutes" type="number" step="0.5" inputmode="decimal" placeholder="Ex : 30" class="field !bg-white" /></label>
                <label><span class="label">Distance (km)</span><input v-model.number="elem.item.distance_km" type="number" step="0.1" inputmode="decimal" placeholder="Ex : 5" class="field !bg-white" /></label>
              </div>
              <label class="flex items-center gap-3 min-h-[44px] cursor-pointer">
                    <input type="checkbox" v-model="elem.item.enable_gps" class="w-6 h-6 shrink-0 accent-brand" />
                    <span>Suivi GPS</span>
                  </label>
            </template>
            <div v-else class="grid grid-cols-2 gap-3">
              <label><span class="label">Séries</span><input v-model.number="elem.item.sets" type="number" inputmode="numeric" placeholder="Ex : 3" class="field !bg-white" /></label>
              <label><span class="label">Répétitions</span><input v-model.number="elem.item.reps" type="number" inputmode="numeric" placeholder="Ex : 10" class="field !bg-white" /></label>
            </div>

            <label v-if="elem.originalIndex > 0" class="flex items-center gap-3 min-h-[44px] cursor-pointer">
                    <input type="checkbox" v-model="elem.item.is_superset" class="w-6 h-6 shrink-0 accent-brand" />
                    <span>Enchaîner avec l'exercice précédent</span>
                  </label>

            <!-- Repos : uniquement après le dernier exercice du bloc -->
            <div v-if="subIndex === block.exercises.length - 1">
              <label v-if="elem.item.is_cardio" class="flex items-center gap-3 min-h-[44px] cursor-pointer">
                    <input type="checkbox" v-model="elem.item.has_rest" class="w-6 h-6 shrink-0 accent-brand" />
                    <span>Temps de récupération (fractionné)</span>
                  </label>
              <p v-else class="label">Repos après ce bloc</p>
              <div v-if="!elem.item.is_cardio || elem.item.has_rest" class="grid grid-cols-2 gap-3">
                <select v-model.number="elem.item.rest_minutes" @change="updateRestSeconds(elem.item)" aria-label="Minutes de repos" class="field !bg-white">
                  <option v-for="m in [0, 1, 2, 3, 4, 5, 10]" :key="m" :value="m">{{ m }} min</option>
                </select>
                <select v-model.number="elem.item.rest_secs_part" @change="updateRestSeconds(elem.item)" aria-label="Secondes de repos" class="field !bg-white">
                  <option v-for="s in [0, 15, 30, 45]" :key="s" :value="s">{{ s }} s</option>
                </select>
              </div>
            </div>
          </article>
        </div>
      </section>

      <button @click="addExerciseRow" class="btn-soft w-full min-h-[56px]">
        <AppIcon name="plus" />
        Ajouter un exercice
      </button>
    </div>

    <!-- Enregistrement toujours accessible -->
    <div class="fixed inset-x-0 bottom-0 z-40 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-white border-t border-brand-soft">
      <button @click="saveWorkout" class="btn-primary flex w-full max-w-4xl mx-auto min-h-[56px] text-lg">
        {{ isEditing ? 'Mettre à jour la séance' : 'Enregistrer la séance' }}
      </button>
    </div>

    <AlarmBanner v-if="isAlarmRinging" message="Temps de repos terminé !" hint="Reprends l'entraînement" class="fixed inset-x-0 bottom-0 z-50" @stop="stopAlarm" />

    <!-- Choix d'un exercice -->
    <div v-if="isModalOpen" class="overlay">
      <div class="sheet flex flex-col h-[85dvh] !overflow-hidden !pb-0">
        <div class="shrink-0 flex items-center gap-2 mb-4">
          <button v-if="modalStep === 2" @click="modalStep = 1" aria-label="Changer de catégorie" class="btn-icon -ml-3 text-brand hover:bg-brand-soft"><AppIcon name="left" /></button>
          <h3 class="flex-1 min-w-0 text-2xl font-semibold leading-tight first-letter:uppercase">{{ modalStep === 1 ? 'Choisir une catégorie' : selectedCategory }}</h3>
          <button @click="isModalOpen = false" aria-label="Fermer" class="btn-icon bg-brand-soft text-brand"><AppIcon name="close" /></button>
        </div>

        <div v-if="modalStep === 1" class="flex-1 overflow-y-auto pb-6">
          <div class="grid grid-cols-2 gap-2">
            <button v-for="cat in availableCategories" :key="cat" @click="selectBodyCategory(cat)" class="min-h-[72px] px-4 py-3 rounded-2xl bg-brand-soft hover:bg-brand-muted text-left text-lg font-semibold text-brand leading-tight capitalize break-words transition">{{ cat }}</button>
          </div>
        </div>

        <template v-if="modalStep === 2">
          <div class="shrink-0 space-y-3 pb-3">
            <input v-model="searchQuery" type="search" aria-label="Rechercher un exercice" placeholder="Rechercher" class="field" />
            <div v-if="availableSubGroups.length > 0" class="flex gap-2 -mx-6 px-6 py-1 overflow-x-auto">
              <button
                v-for="sub in ['', ...availableSubGroups]"
                :key="sub"
                @click="selectMuscleGroup(sub)"
                :aria-pressed="selectedGroup === sub"
                class="shrink-0 min-h-[44px] px-4 rounded-full font-semibold capitalize transition"
                :class="selectedGroup === sub ? 'bg-brand text-white' : 'bg-brand-soft text-brand'"
              >{{ sub || 'Tous' }}</button>
            </div>
          </div>

          <div class="flex-1 overflow-y-auto pb-6 space-y-2">
            <button v-for="item in filteredExercises" :key="item.id" @click="pickExercise(item)" class="w-full px-4 py-3 rounded-2xl bg-brand-soft hover:bg-brand-muted text-left transition">
              <span class="block font-semibold">{{ item.name }}</span>
              <span class="block text-sm text-ink-soft capitalize">{{ item.muscle_group || item.category || 'Général' }}</span>
            </button>
            <p v-if="filteredExercises.length === 0" class="py-12 text-center text-ink-soft">Aucun exercice trouvé.</p>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, computed } from 'vue'
import AlarmBanner from '../components/AlarmBanner.vue'
import AppIcon from '../components/AppIcon.vue'
import { supabase } from '../lib/supabase'
import { useRouter, useRoute } from 'vue-router'
import { detectGpsActivity, shouldTrackGps } from '../lib/gps'

const router = useRouter()
const route = useRoute()

const workoutId = ref(route.query.id || null)
const isEditing = computed(() => !!workoutId.value)
const workoutTitle = ref('Séance du ' + new Date().toLocaleDateString())

const allExercises = ref([])
const exercises = ref([{ 
  exercise_name: '', 
  is_cardio: false, 
  sets: 3, 
  reps: 10, 
  rest_minutes: 1,
  rest_secs_part: 30,
  rest_seconds: 90, 
  has_rest: true,
  is_superset: false, 
  duration_minutes: null, 
  distance_km: null,
  enable_gps: false 
}])

const isModalOpen = ref(false)
const modalStep = ref(1)
const activeRowIndex = ref(null)
const selectedCategory = ref('')
const selectedGroup = ref('')
const searchQuery = ref('')

const isAlarmRinging = ref(false)
let audioCtx = null
let alarmInterval = null

onMounted(async () => {
  const { data: exData } = await supabase.from('exercises').select('*').order('name')
  if (exData) allExercises.value = exData

  if (workoutId.value) {
    const { data: workoutData, error: wError } = await supabase
      .from('workouts')
      .select('*')
      .eq('id', workoutId.value)
      .single()

    if (!wError && workoutData) {
      workoutTitle.value = workoutData.title
    }

    const { data: exercisesData, error: eError } = await supabase
      .from('workout_exercises')
      .select('*')
      .eq('workout_id', workoutId.value)

    if (!eError && exercisesData && exercisesData.length > 0) {
      exercises.value = exercisesData.map(ex => {
        const totalSecs = ex.rest_seconds || 0
        const isCardio = Boolean(ex.is_cardio || (ex.duration_minutes !== null && ex.duration_minutes > 0))
        return {
          exercise_name: ex.exercise_name,
          is_cardio: isCardio, 
          sets: isCardio ? 0 : (ex.sets ?? 3),
          reps: isCardio ? 0 : (ex.reps ?? 10),
          rest_seconds: totalSecs,
          rest_minutes: Math.floor(totalSecs / 60),
          rest_secs_part: totalSecs % 60,
          has_rest: totalSecs > 0,
          is_superset: ex.is_superset || false,
          duration_minutes: ex.duration_minutes || null,
          distance_km: ex.distance_km || null,
          enable_gps: shouldTrackGps(ex)
        }
      })
    }
  }
})

onUnmounted(() => {
  stopAlarm()
})

const playBeep = () => {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume()
    }
    const oscillator = audioCtx.createOscillator()
    const gainNode = audioCtx.createGain()

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(880, audioCtx.currentTime)
    gainNode.gain.setValueAtTime(0.15, audioCtx.currentTime)

    oscillator.connect(gainNode)
    gainNode.connect(audioCtx.destination)

    oscillator.start()
    oscillator.stop(audioCtx.currentTime + 0.3)
  } catch (e) {
    console.log("Erreur audio", e)
  }
}

const triggerAlarm = () => {
  if (isAlarmRinging.value) return
  isAlarmRinging.value = true
  playBeep()
  alarmInterval = setInterval(() => {
    playBeep()
  }, 1000)
}

const stopAlarm = () => {
  isAlarmRinging.value = false
  if (alarmInterval) {
    clearInterval(alarmInterval)
    alarmInterval = null
  }
}

const availableCategories = computed(() => {
  const cats = allExercises.value.map(item => item.category).filter(Boolean)
  return [...new Set(cats)]
})

const addExerciseRow = () => {
  exercises.value.push({ 
    exercise_name: '', 
    is_cardio: false, 
    sets: 3, 
    reps: 10, 
    rest_minutes: 1,
    rest_secs_part: 30,
    rest_seconds: 90, 
    has_rest: true,
    is_superset: false, 
    duration_minutes: null, 
    distance_km: null,
    enable_gps: false 
  })
}

const removeExerciseRow = (index) => {
  exercises.value.splice(index, 1)
}

const updateRestSeconds = (item) => {
  const mins = item.rest_minutes || 0
  const secs = item.rest_secs_part || 0
  item.rest_seconds = (mins * 60) + secs
}

const openExerciseModal = (index) => {
  activeRowIndex.value = index
  modalStep.value = 1
  selectedCategory.value = ''
  selectedGroup.value = ''
  searchQuery.value = ''
  isModalOpen.value = true
}

const selectBodyCategory = (cat) => {
  selectedCategory.value = cat
  selectedGroup.value = ''
  modalStep.value = 2
}

const selectMuscleGroup = (group) => {
  selectedGroup.value = group
}

const availableSubGroups = computed(() => {
  const matches = allExercises.value.filter(item => 
    String(item.category || '').trim().toLowerCase() === String(selectedCategory.value).trim().toLowerCase()
  )
  const groups = matches.map(item => String(item.muscle_group || '').trim()).filter(Boolean)
  const uniqueMap = new Map()
  groups.forEach(g => {
    const lower = g.toLowerCase()
    if (!uniqueMap.has(lower)) {
      uniqueMap.set(lower, g)
    }
  })
  return Array.from(uniqueMap.values())
})

const filteredExercises = computed(() => {
  return allExercises.value.filter(item => {
    const itemName = String(item.name || '').toLowerCase()
    const itemCat = String(item.category || '').trim().toLowerCase()
    const itemMuscle = String(item.muscle_group || '').trim().toLowerCase()

    const matchesCategory = itemCat === String(selectedCategory.value).trim().toLowerCase()
    const matchesSearch = itemName.includes(String(searchQuery.value || '').toLowerCase())
    const matchesSubGroup = selectedGroup.value ? itemMuscle === String(selectedGroup.value).trim().toLowerCase() : true

    return matchesCategory && matchesSearch && matchesSubGroup
  })
})

const setCardio = (exercise) => {
  if (exercise.is_cardio) return
  exercise.is_cardio = true
  exercise.enable_gps = detectGpsActivity(exercise.exercise_name) !== null
}

const pickExercise = (item) => {
  if (activeRowIndex.value !== null) {
    const catLower = String(item.category || '').toLowerCase()
    const nameLower = String(item.name || '').toLowerCase()
    const isCardio = catLower.includes('cardio') || nameLower.includes('fractionné') || nameLower.includes('course') || nameLower.includes('cardio')

    exercises.value[activeRowIndex.value].exercise_name = item.name
    exercises.value[activeRowIndex.value].is_cardio = isCardio
    exercises.value[activeRowIndex.value].enable_gps = isCardio && detectGpsActivity(item.name) !== null
    if (isCardio) {
      exercises.value[activeRowIndex.value].sets = 0
      exercises.value[activeRowIndex.value].reps = 0
      exercises.value[activeRowIndex.value].duration_minutes = 15
    }
  }
  isModalOpen.value = false
}

const saveWorkout = async () => {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  let currentWorkoutId = workoutId.value

  if (isEditing.value) {
    const { error: updateError } = await supabase
      .from('workouts')
      .update({ title: workoutTitle.value })
      .eq('id', currentWorkoutId)

    if (updateError) return alert(updateError.message)

    await supabase
      .from('workout_exercises')
      .delete()
      .eq('workout_id', currentWorkoutId)

  } else {
    const { data: workout, error: wError } = await supabase
      .from('workouts')
      .insert([{ user_id: user.id, title: workoutTitle.value }])
      .select()
      .single()

    if (wError) return alert(wError.message)
    currentWorkoutId = workout.id
  }

  const exercisesToSave = exercises.value.map(ex => {
    const finalRest = (!ex.is_cardio || ex.has_rest) ? ((ex.rest_minutes || 0) * 60 + (ex.rest_secs_part || 0)) : 0
    return {
      workout_id: currentWorkoutId,
      exercise_name: ex.exercise_name || 'Exercice libre',
      sets: ex.is_cardio ? 0 : (ex.sets || 0),
      reps: ex.is_cardio ? 0 : (ex.reps || 0),
      rest_seconds: finalRest,
      is_superset: ex.is_superset || false,
      is_cardio: ex.is_cardio || false,
      duration_minutes: ex.is_cardio ? (ex.duration_minutes || 0) : null,
      distance_km: ex.is_cardio ? (ex.distance_km || 0) : null,
      enable_gps: ex.is_cardio ? (ex.enable_gps || false) : false,
      weight: 0
    }
  })

  const { error: eError } = await supabase.from('workout_exercises').insert(exercisesToSave)
  
  if (eError) {
    alert("Erreur : " + eError.message)
  } else {
    router.push('/dashboard')
  }
}

const exerciseBlocks = computed(() => {
  let blocks = []
  let currentBlock = null

  exercises.value.forEach((ex, idx) => {
    if (idx === 0 || !ex.is_superset) {
      if (currentBlock) blocks.push(currentBlock)
      currentBlock = {
        isSupersetGroup: false,
        exercises: [{ item: ex, originalIndex: idx }]
      }
    } else {
      if (currentBlock) {
        currentBlock.isSupersetGroup = true
        currentBlock.exercises.push({ item: ex, originalIndex: idx })
      } else {
        currentBlock = {
          isSupersetGroup: false,
          exercises: [{ item: ex, originalIndex: idx }]
        }
      }
    }
  })
  if (currentBlock) blocks.push(currentBlock)

  return blocks
})
</script>