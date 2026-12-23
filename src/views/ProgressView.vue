<template>
  <div class="min-h-dvh px-4 pt-6 sm:px-8 sm:pt-10">
    <div class="w-full max-w-3xl mx-auto space-y-5">

      <h1 class="text-[32px] sm:text-4xl font-semibold tracking-tight leading-tight">Progrès</h1>

      <!-- Vue par exercice, par séance ou par programme -->
      <div class="flex p-1 rounded-full bg-brand-soft">
        <button
          v-for="mode in MODES"
          :key="mode.id"
          @click="filterMode = mode.id; resetSelection()"
          :aria-pressed="filterMode === mode.id"
          class="flex-auto min-h-[48px] px-1 rounded-full whitespace-nowrap text-[15px] sm:text-base font-semibold transition"
          :class="filterMode === mode.id ? 'bg-brand text-white' : 'text-brand'"
        >
          {{ mode.label }}
        </button>
      </div>

      <div>
        <label for="progress-target" class="label">{{ MODES.find(mode => mode.id === filterMode).target }}</label>
        <select id="progress-target" v-model="selectedTarget" @change="fetchHistory" class="field">
          <option value="" disabled>Choisir dans la liste</option>
          <option v-for="item in targetList" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </select>
      </div>

      <div v-if="!selectedTarget" class="py-12 px-6 rounded-[30px] bg-brand-soft text-center">
        <AppIcon name="chart" class="!w-16 !h-16 mx-auto text-brand" />
        <p class="mt-3 text-xl font-semibold">Pas encore de progrès à afficher</p>
        <p class="mt-1 text-ink-soft">{{ filterMode === 'program' ? "Termine une séance d'un programme pour voir sa courbe apparaître ici." : 'Termine une séance pour voir ta courbe apparaître ici.' }}</p>
      </div>

      <!-- Record et courbe -->
      <section v-if="selectedTarget && historyData.length > 0" class="p-5 sm:p-7 rounded-[30px] bg-brand text-white">
        <div class="flex items-end justify-between gap-4">
          <div>
            <h2 class="text-brand-muted">{{ record.label }}</h2>
            <p class="text-5xl font-semibold leading-tight">{{ record.value }} <span class="text-2xl font-medium">{{ record.unit }}</span></p>
          </div>
          <p class="pb-1.5 text-right text-brand-muted"><span class="font-semibold text-white">{{ historyData.length }}</span> séance{{ historyData.length > 1 ? 's' : '' }}</p>
        </div>

        <div v-if="chartPoints.length > 1" class="mt-4 px-2">
          <div class="relative h-44">
            <svg class="absolute inset-0 w-full h-full" viewBox="0 0 500 160" preserveAspectRatio="none" aria-hidden="true">
              <line v-for="y in [20, 70, 120]" :key="y" x1="0" :y1="y" x2="500" :y2="y" stroke="#6d64e0" stroke-width="1" vector-effect="non-scaling-stroke" />
              <path :d="chartAreaPath" fill="#34d399" fill-opacity="0.18" />
              <path :d="chartLinePath" fill="none" stroke="#34d399" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
            </svg>
            <span
              v-for="(pt, idx) in chartPoints"
              :key="idx"
              :title="`${filterMode === 'program' ? 'Semaine du ' : ''}${formatDate(pt.date)} : ${pt.val} ${record.unit}`"
              class="absolute w-4 h-4 -ml-2 -mt-2 rounded-full bg-brand border-[3px] border-mint"
              :style="{ left: `${pt.x / 5}%`, top: `${pt.y / 1.6}%` }"
            ></span>
          </div>
          <div class="flex justify-between text-sm text-brand-muted">
            <span>{{ chartMinDate }}</span>
            <span>{{ chartMaxDate }}</span>
          </div>
        </div>
      </section>

      <!-- Historique -->
      <section v-if="selectedTarget" class="pt-2 space-y-3">
        <h2 class="text-2xl font-semibold">Historique</h2>

        <p v-if="loadingHistory" class="py-8 text-center text-ink-soft">Chargement de l'historique...</p>
        <p v-else-if="historyData.length === 0" class="p-6 rounded-3xl bg-brand-soft text-center text-ink-soft">Aucune donnée pour cette sélection.</p>

        <template v-else>
          <article v-for="session in historyData" :key="session.groupKey" class="rounded-3xl bg-brand-soft">
            <button @click="session.expanded = !session.expanded" :aria-expanded="session.expanded" class="w-full flex items-center gap-3 p-4 pl-5 text-left rounded-3xl">
              <span class="flex-1 min-w-0">
                <span v-if="filterMode === 'program'" class="block font-medium text-brand">{{ session.title }}</span>
                <span class="block text-lg font-semibold leading-tight">{{ sessionSummary(session) }}</span>
                <span class="block text-ink-soft first-letter:uppercase">{{ formatDate(session.date) }}</span>
              </span>
              <span
                v-if="session.evolution != null"
                class="shrink-0 px-3 py-1 rounded-full font-semibold"
                :class="session.evolution >= 0 ? 'bg-mint text-ink' : 'bg-white text-red-700'"
                :title="filterMode === 'program' ? 'Évolution par rapport à la même séance, la fois précédente' : 'Évolution par rapport à la séance précédente'"
              >
                {{ session.evolution >= 0 ? '+' : '' }}{{ session.evolution }} %
              </span>
              <AppIcon name="chevron" class="text-brand transition-transform" :class="{ 'rotate-180': session.expanded }" />
            </button>

            <div v-if="session.expanded" class="px-3 pb-3 space-y-3">
              <!-- Exercice de cardio -->
              <template v-if="filterMode === 'exercise' && session.isCardio">
                <StatGrid :stats="cardioStats(session)" />
                <button @click="openMapModal(session)" class="btn w-full bg-white hover:bg-brand-muted text-brand">
                  <AppIcon name="map" />
                  Voir la carte
                </button>
              </template>

              <!-- Exercice de musculation -->
              <div v-else-if="filterMode === 'exercise'" class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div v-for="set in session.sets" :key="set.id || set.set_number" class="p-3 rounded-2xl bg-white">
                    <p class="text-sm text-ink-soft truncate">Série {{ set.set_number }}</p>
                    <p class="font-semibold">{{ set.weight }} kg × {{ set.reps }}</p>
                  </div>
              </div>

              <!-- Séance complète -->
              <template v-else>
                <div v-if="session.sets.length > 0" class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div v-for="set in session.sets" :key="set.id || set.set_number" class="p-3 rounded-2xl bg-white">
                    <p class="text-sm text-ink-soft truncate">{{ set.exercise_name }}</p>
                    <p class="font-semibold">{{ set.weight }} kg × {{ set.reps }}</p>
                  </div>
                </div>

                <template v-if="session.cardioBlocks && session.cardioBlocks.length > 0">
                  <button v-if="session.gps_segments.length > 1" @click="openMapModal(session)" class="btn-primary w-full">
                    <AppIcon name="map" />
                    Parcours complet, {{ session.distance_km }} km
                  </button>
                  <div v-for="cardio in session.cardioBlocks" :key="cardio.id" class="pt-2 space-y-2">
                    <div class="flex items-center justify-between gap-3 pl-2">
                      <p class="min-w-0"><span class="font-semibold">{{ cardio.exercise_name || 'Cardio' }}</span>, {{ Number(cardio.distance_km || 0).toFixed(3) }} km</p>
                      <button @click="openMapModal(cardio)" class="btn-icon text-brand hover:bg-brand-muted" :aria-label="`Voir la carte de ${cardio.exercise_name || 'cardio'}`" title="Voir la carte">
                        <AppIcon name="map" />
                      </button>
                    </div>
                    <StatGrid :stats="cardioStats(cardio)" />
                  </div>
                </template>
              </template>
            </div>
          </article>
        </template>
      </section>

    </div>

    <!-- Carte GPS -->
    <div v-if="isMapModalOpen" class="overlay">
      <div class="sheet sm:max-w-2xl space-y-4">
        <button @click="closeMapModal" aria-label="Fermer" class="btn-icon absolute top-4 right-4 bg-brand-soft text-brand"><AppIcon name="close" /></button>
        <div class="!mt-0 pr-14">
          <h3 class="text-2xl font-semibold">Tracé GPS</h3>
          <p v-if="selectedGpsSession" class="text-ink-soft">
            {{ formatDate(selectedGpsSession.date || selectedGpsSession.created_at) }}, {{ Number(selectedGpsSession.distance_km || 0).toFixed(3) }} km
          </p>
        </div>

        <!-- isolate : garde les calques de Leaflet sous le bouton de fermeture -->
        <div class="relative isolate h-80 rounded-3xl overflow-hidden bg-brand-soft">
          <div ref="mapContainer" class="w-full h-full"></div>
          <div v-if="!selectedGpsSession?.gps_path || selectedGpsSession.gps_path.length === 0" class="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center bg-brand-soft">
            <AppIcon name="map" class="!w-12 !h-12 text-brand" />
            <p class="font-medium">Aucun point GPS pour cette séance</p>
          </div>
        </div>

        <div v-if="selectedGpsSession?.gps_path?.length > 0">
          <div class="h-3 rounded-full" style="background: linear-gradient(to right, hsl(120, 100%, 45%), hsl(60, 100%, 45%), hsl(30, 100%, 45%), hsl(0, 100%, 45%));"></div>
          <div class="flex justify-between mt-1.5 text-sm text-ink-soft">
            <span>0 km/h</span>
            <span>{{ Math.round((Number(selectedGpsSession.max_speed) || 8) * 0.33) }}</span>
            <span>{{ Math.round((Number(selectedGpsSession.max_speed) || 8) * 0.66) }}</span>
            <span>{{ selectedGpsSession.max_speed || '0' }} km/h</span>
          </div>
        </div>

        <StatGrid v-if="selectedGpsSession" :stats="cardioStats(selectedGpsSession)" class="p-2 rounded-3xl bg-brand-soft" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, computed, nextTick, watch } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import StatGrid from '../components/StatGrid.vue'
import { supabase } from '../lib/supabase'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { averageSpeed, distanceKm, formatPace } from '../lib/gps'
import { programIdOf, programsWithHistory, weeklyTotals } from '../lib/programs'

// Distingue, dans la liste, une séance supprimée (titre) d'un modèle existant (id)
const DELETED_PREFIX = 'deleted:'

const MODES = [
  { id: 'exercise', label: 'Par exercice', target: 'Exercice' },
  { id: 'workout', label: 'Par séance', target: 'Séance' },
  { id: 'program', label: 'Par programme', target: 'Programme' }
]

const filterMode = ref('exercise')
const targetList = ref([])
const selectedTarget = ref('')
const historyData = ref([])
const loadingHistory = ref(false)

const isMapModalOpen = ref(false)
const selectedGpsSession = ref(null)
const mapContainer = ref(null)
let mapInstance = null

watch(isMapModalOpen, async (isOpen) => {
  if (isOpen) {
    await nextTick()
    setTimeout(() => {
      initMap()
    }, 100)
  } else {
    if (mapInstance) {
      mapInstance.remove()
      mapInstance = null
    }
  }
})

const initMap = () => {
  if (!mapContainer.value) return
  const path = selectedGpsSession.value?.gps_path
  if (!path || !Array.isArray(path) || path.length === 0) return

  // Une séance de fractionné contient un tracé par étape : on ne les relie pas entre eux
  const segments = (selectedGpsSession.value.gps_segments || [path]).map(segment =>
    segment.map(p => Array.isArray(p) ? { lat: p[0], lng: p[1] } : p)
  )
  const normalizedPath = segments.flat()

  mapInstance = L.map(mapContainer.value).setView([normalizedPath[0].lat, normalizedPath[0].lng], 15)

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(mapInstance)

  const sessionMaxSpeed = Number(selectedGpsSession.value?.max_speed) || 0
  const ceilingSpeed = Math.max(sessionMaxSpeed, 8)

  for (const segment of segments) {
    for (let i = 0; i < segment.length - 1; i++) {
      const p1 = segment[i]
      const p2 = segment[i + 1]

      const distKm = distanceKm(p1, p2)
      const timeDiffHours = (p2.time && p1.time) ? (p2.time - p1.time) / 3600000 : 0
    
      let speed = timeDiffHours > 0 ? distKm / timeDiffHours : 0
      if (speed > 90) speed = 0

      let ratio = speed / ceilingSpeed
      if (ratio > 1) ratio = 1

      const hue = (1 - ratio) * 120
      const segmentColor = `hsl(${hue}, 100%, 45%)`

      L.polyline(
        [[p1.lat, p1.lng], [p2.lat, p2.lng]],
        {
          color: segmentColor,
          weight: 5,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round'
        }
      ).addTo(mapInstance)
    }
  }

  const bounds = L.latLngBounds(normalizedPath.map(p => [p.lat, p.lng]))
  mapInstance.fitBounds(bounds, { padding: [40, 40] })
}

// Totaux d'une séance de cardio, qui peut compter plusieurs étapes (fractionné)
const sumCardio = (logs) => {
  const segments = logs
    .map(log => log.gps_path)
    .filter(path => Array.isArray(path) && path.length > 0)
    .sort((a, b) => (a[0].time || 0) - (b[0].time || 0))
  const distance = Number(logs.reduce((sum, log) => sum + (Number(log.distance_km) || 0), 0).toFixed(3))
  const minutes = Number(logs.reduce((sum, log) => sum + (Number(log.duration_minutes) || 0), 0).toFixed(2))

  // Les étapes sans distance (échauffement sur place...) ne comptent pas dans la vitesse
  const movingMinutes = logs.reduce((sum, log) => sum + (log.distance_km > 0 ? Number(log.duration_minutes) || 0 : 0), 0)
  return {
    distance_km: distance,
    duration_minutes: minutes,
    avg_speed: averageSpeed(movingMinutes, distance),
    avg_pace: formatPace(movingMinutes, distance),
    max_speed: Math.max(...logs.map(log => Number(log.max_speed) || 0)),
    gps_path: segments.flat(),
    gps_segments: segments,
    gpsPointsCount: segments.flat().length
  }
}

const openMapModal = (session) => {
  if (!session) return
  selectedGpsSession.value = {
    ...session,
    duration_minutes: session.duration_minutes || null,
    distance_km: session.distance_km !== undefined ? session.distance_km : 0,
    avg_speed: session.avg_speed || 0,
    avg_pace: session.avg_pace || '--',
    max_speed: session.max_speed || 0,
    gps_path: session.gps_path || [],
    gpsPointsCount: (session.gps_path && Array.isArray(session.gps_path)) ? session.gps_path.length : 0
  }
  isMapModalOpen.value = true
}

const closeMapModal = () => {
  isMapModalOpen.value = false
  selectedGpsSession.value = null
}

const resetSelection = () => {
  selectedTarget.value = ''
  historyData.value = []
  targetList.value = []
  fetchTargetList()
}

// Chaque résultat est ignoré si l'utilisateur a changé d'onglet pendant le chargement
const fetchTargetList = async () => {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  if (filterMode.value === 'exercise') {
    const { data, error } = await supabase
      .from('workout_set_logs')
      .select('exercise_name')
      .eq('user_id', user.id)

    if (!error && data && filterMode.value === 'exercise') {
      const unique = [...new Set(data.map(item => item.exercise_name))]
      targetList.value = unique.map(name => ({ id: name, name }))
      if (unique.length > 0) {
        selectedTarget.value = unique[0]
        fetchHistory()
      }
    }
  } else if (filterMode.value === 'program') {
    const [programsResult, schedsResult] = await Promise.all([
      supabase.from('programs').select('id, title').eq('user_id', user.id),
      supabase
        .from('scheduled_workouts')
        .select('scheduled_date, program_id, program_title, workouts ( program_id )')
        .eq('user_id', user.id)
        .eq('status', 'completed')
    ])

    if (!programsResult.error && !schedsResult.error && filterMode.value === 'program') {
      targetList.value = programsWithHistory(programsResult.data, schedsResult.data)
      if (targetList.value.length > 0) {
        selectedTarget.value = targetList.value[0].id
        fetchHistory()
      }
    }
  } else {
    const { data, error } = await supabase
      .from('scheduled_workouts')
      .select(`
        workout_id,
        workout_title,
        workouts (
          id,
          title
        )
      `)
      .eq('user_id', user.id)
      .eq('status', 'completed')

    if (!error && data && filterMode.value === 'workout') {
      const map = new Map()
      data.forEach(item => {
        if (item.workouts) {
          map.set(item.workouts.id, item.workouts.title)
        } else if (item.workout_title) {
          // Modèle supprimé : ses séances réalisées sont regroupées par titre
          map.set(DELETED_PREFIX + item.workout_title, `${item.workout_title} (supprimée)`)
        }
      })
      const uniqueWorkouts = Array.from(map, ([id, name]) => ({ id, name }))
      targetList.value = uniqueWorkouts
      if (uniqueWorkouts.length > 0) {
        selectedTarget.value = uniqueWorkouts[0].id
        fetchHistory()
      }
    }
  }
}

const fetchHistory = async () => {
  if (!selectedTarget.value) return
  loadingHistory.value = true

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  let query = supabase
    .from('workout_set_logs')
    .select(`
      *,
      scheduled_workouts (
        scheduled_date,
        workout_id,
        workout_title,
        workouts ( title )
      )
    `)
    .eq('user_id', user.id)

  if (filterMode.value === 'exercise') {
    query = query.eq('exercise_name', selectedTarget.value)
  } else {
    const target = selectedTarget.value
    let schedIds = []
    if (filterMode.value === 'program') {
      const { data: scheds } = await supabase
        .from('scheduled_workouts')
        .select('id, program_id, workouts ( program_id )')
        .eq('user_id', user.id)
      schedIds = (scheds || []).filter(s => programIdOf(s) === target).map(s => s.id)
    } else {
      const schedsQuery = supabase.from('scheduled_workouts').select('id').eq('user_id', user.id)
      const { data: scheds } = await (target.startsWith(DELETED_PREFIX)
        ? schedsQuery.is('workout_id', null).eq('workout_title', target.slice(DELETED_PREFIX.length))
        : schedsQuery.eq('workout_id', target))
      schedIds = (scheds || []).map(s => s.id)
    }

    if (schedIds.length === 0) {
      historyData.value = []
      loadingHistory.value = false
      return
    }
    query = query.in('scheduled_workout_id', schedIds)
  }

  const { data, error } = await query.order('created_at', { ascending: false })

  if (!error && data) {
    const grouped = {}
    data.forEach(log => {
      const date = log.scheduled_workouts?.scheduled_date || log.created_at.split('T')[0]
      const schedId = log.scheduled_workout_id || log.id
      const groupKey = `${date}_${schedId}`

      if (!grouped[groupKey]) {
        grouped[groupKey] = {
          groupKey,
          date,
          title: log.scheduled_workouts?.workouts?.title || log.scheduled_workouts?.workout_title || 'Séance',
          workoutKey: log.scheduled_workouts?.workout_id || log.scheduled_workouts?.workout_title,
          sets: [],
          cardioBlocks: [],
          maxWeight: 0,
          max1RM: 0,
          totalVolume: 0,
          isCardio: false,
          isPureCardio: false,
          distance_km: 0,
          expanded: false
        }
      }

      const distVal = log.distance_km !== null && log.distance_km !== undefined ? Number(log.distance_km) : 0
      const isCardioLog = log.is_cardio === true || distVal > 0 || log.duration_minutes > 0 || (log.weight === 0 && log.reps === 0)

      if (isCardioLog) {
        grouped[groupKey].isCardio = true
        grouped[groupKey].cardioBlocks.push({
          ...log,
          distance_km: distVal,
          gpsPointsCount: log.gps_path ? log.gps_path.length : 0
        })
      } else {
        grouped[groupKey].sets.push(log)
        if (log.weight > grouped[groupKey].maxWeight) {
          grouped[groupKey].maxWeight = log.weight
        }

        const set1RM = log.weight * (1 + (log.reps / 30))
        if (set1RM > grouped[groupKey].max1RM) {
          grouped[groupKey].max1RM = Math.round(set1RM)
        }

        grouped[groupKey].totalVolume += (log.weight * log.reps)
      }
    })

    Object.values(grouped).forEach(g => {
      if (g.cardioBlocks.length > 0) {
        Object.assign(g, sumCardio(g.cardioBlocks))
        g.isPureCardio = g.sets.length === 0
      }
    })

    let sortedSessions = Object.values(grouped).sort((a, b) => new Date(b.date) - new Date(b.date === a.date ? 0 : b.date))

    for (let i = 0; i < sortedSessions.length; i++) {
      const current = sortedSessions[i]
      // Dans un programme, une séance se compare à la même séance, pas à la précédente
      const previous = filterMode.value === 'program'
        ? sortedSessions.slice(i + 1).find(s => s.workoutKey === current.workoutKey)
        : sortedSessions[i + 1]

      if (previous) {
        if (filterMode.value === 'exercise') {
          if (current.isCardio && previous.distance_km !== undefined && current.distance_km !== undefined) {
            const currDist = current.distance_km || 0
            const prevDist = previous.distance_km || 0
            if (prevDist > 0) {
              const diff = currDist - prevDist
              current.evolution = Math.round((diff / prevDist) * 100 * 10) / 10
            }
          } else if (!current.isCardio && previous.max1RM > 0) {
            const diff = current.max1RM - previous.max1RM
            current.evolution = Math.round((diff / previous.max1RM) * 100 * 10) / 10
          }
        } else if (previous.totalVolume > 0 && !current.isPureCardio && !previous.isPureCardio) {
          const diff = current.totalVolume - previous.totalVolume
          current.evolution = Math.round((diff / previous.totalVolume) * 100 * 10) / 10
        }
      }
    }

    historyData.value = sortedSessions
  }
  loadingHistory.value = false
}

const isCardioExercise = computed(() => {
  return historyData.value.length > 0 && historyData.value[0].isCardio
})

const estimated1RM = computed(() => {
  if (filterMode.value !== 'exercise' || isCardioExercise.value || historyData.value.length === 0) return 0
  let max = 0
  historyData.value.forEach(session => {
    if (session.max1RM > max) max = session.max1RM
  })
  return max
})

const maxCardioDistance = computed(() => {
  if (filterMode.value !== 'exercise' || !isCardioExercise.value || historyData.value.length === 0) return 0
  let max = 0
  historyData.value.forEach(session => {
    const dist = session.distance_km !== undefined ? Number(session.distance_km) : 0
    if (dist > max) max = dist
  })
  return Number(max).toFixed(3)
})

const isCardioGlobalSession = computed(() => {
  if (filterMode.value === 'exercise' || historyData.value.length === 0) return false
  // Un programme mixte se mesure en tonnage, un programme de course en distance
  if (filterMode.value === 'program') return historyData.value.every(s => s.isPureCardio)
  return historyData.value[0].isPureCardio
})

const maxVolumeGlobal = computed(() => {
  if (filterMode.value !== 'workout' || historyData.value.length === 0) return 0
  let max = 0
  historyData.value.forEach(s => {
    if (s.totalVolume > max) max = s.totalVolume
  })
  return max
})

const maxCardioGlobalDistance = computed(() => {
  if (filterMode.value !== 'workout' || historyData.value.length === 0) return 0
  let max = 0
  historyData.value.forEach(s => {
    if (s.distance_km > max) max = s.distance_km
  })
  return Number(max).toFixed(3)
})

const programWeeks = computed(() => {
  if (filterMode.value !== 'program') return []
  return weeklyTotals(historyData.value, s => Number(isCardioGlobalSession.value ? s.distance_km : s.totalVolume) || 0)
})

// --- LOGIQUE DU GRAPHIQUE SVG ---
const chartComputedData = computed(() => {
  if (!historyData.value || historyData.value.length === 0) return { points: [], minDate: '', maxDate: '' }

  // Un point par semaine pour un programme, un point par séance sinon,
  // par ordre chronologique croissant (du plus ancien au plus récent)
  const chronological = filterMode.value === 'program'
    ? programWeeks.value
    : [...historyData.value].sort((a, b) => new Date(a.date) - new Date(b.date))

  const values = chronological.map(session => {
    if (filterMode.value === 'program') return session.val
    if (filterMode.value === 'exercise') {
      return isCardioExercise.value ? (Number(session.distance_km) || 0) : (session.max1RM || 0)
    } else {
      return isCardioGlobalSession.value ? (Number(session.distance_km) || 0) : (session.totalVolume || 0)
    }
  })

  const minVal = Math.min(...values)
  const maxVal = Math.max(...values)
  const range = maxVal - minVal || 1

  const svgWidth = 500
  const svgHeight = 140
  const paddingY = 20

  const points = chronological.map((session, index) => {
    const x = chronological.length === 1 ? svgWidth / 2 : (index / (chronological.length - 1)) * svgWidth
    const val = values[index]
    // Inversion de l'axe Y car le SVG part du haut (0 en haut)
    const y = svgHeight - paddingY - ((val - minVal) / range) * (svgHeight - paddingY * 2)
    return { x, y, val, date: session.date }
  })

  const minDate = chronological.length > 0 ? formatDateShort(chronological[0].date) : ''
  const maxDate = chronological.length > 0 ? formatDateShort(chronological[chronological.length - 1].date) : ''

  return { points, minDate, maxDate }
})

const chartPoints = computed(() => chartComputedData.value.points)
const chartMinDate = computed(() => chartComputedData.value.minDate)
const chartMaxDate = computed(() => chartComputedData.value.maxDate)

const chartLinePath = computed(() => {
  const pts = chartPoints.value
  if (pts.length === 0) return ''
  return pts.reduce((acc, pt, idx) => (idx === 0 ? `M ${pt.x} ${pt.y}` : `${acc} L ${pt.x} ${pt.y}`), '')
})

const chartAreaPath = computed(() => {
  const pts = chartPoints.value
  if (pts.length === 0) return ''
  const first = pts[0]
  const last = pts[pts.length - 1]
  const line = chartLinePath.value
  return `${line} L ${last.x} 150 L ${first.x} 150 Z`
})

const record = computed(() => {
  if (filterMode.value === 'exercise') {
    return isCardioExercise.value
      ? { label: 'Distance maximale', value: maxCardioDistance.value, unit: 'km' }
      : { label: 'Charge maximale estimée (1RM)', value: estimated1RM.value, unit: 'kg' }
  }
  if (filterMode.value === 'program') {
    const best = Math.max(0, ...programWeeks.value.map(week => week.val))
    return isCardioGlobalSession.value
      ? { label: 'Meilleure semaine, distance', value: best, unit: 'km' }
      : { label: 'Meilleure semaine, tonnage', value: best, unit: 'kg' }
  }
  return isCardioGlobalSession.value
    ? { label: 'Distance maximale', value: maxCardioGlobalDistance.value, unit: 'km' }
    : { label: 'Tonnage maximal', value: maxVolumeGlobal.value, unit: 'kg' }
})

const sessionSummary = (session) => {
  if (filterMode.value === 'exercise') {
    return session.isCardio
      ? `${session.distance_km} km`
      : `${session.maxWeight} kg max, ${session.sets.length} série${session.sets.length > 1 ? 's' : ''}`
  }
  return session.isPureCardio ? `${session.distance_km} km` : `${session.totalVolume} kg soulevés`
}

const cardioStats = (cardio) => [
  { label: 'Durée', value: cardio.duration_minutes ? `${cardio.duration_minutes} min` : '--' },
  { label: 'Vitesse moy.', value: `${cardio.avg_speed || 0} km/h` },
  { label: 'Allure moy.', value: cardio.avg_pace || '--' },
  { label: 'Vitesse max', value: `${cardio.max_speed || 0} km/h` }
]

const formatDate = (dateStr) => {
  if (!dateStr) return ''
  const options = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' }
  return new Date(dateStr).toLocaleDateString('fr-FR', options)
}

const formatDateShort = (dateStr) => {
  if (!dateStr) return ''
  const options = { month: 'short', day: 'numeric' }
  return new Date(dateStr).toLocaleDateString('fr-FR', options)
}

onMounted(() => {
  fetchTargetList()
})
</script>