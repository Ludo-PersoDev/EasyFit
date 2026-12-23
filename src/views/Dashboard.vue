<template>
  <div class="min-h-dvh bg-brand sm:bg-white">
    <div class="max-w-5xl mx-auto sm:p-8 lg:grid lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-8 lg:items-start">

      <!-- Champ de couleur : la semaine d'un coup d'œil -->
      <section class="bg-brand text-white px-6 pt-7 pb-14 sm:pb-8 sm:rounded-[32px] lg:sticky lg:top-8">
        <h1 class="text-[30px] font-semibold tracking-tight leading-tight">{{ firstName ? `Salut ${firstName}` : 'Salut' }}</h1>
        <WeekRing :done="weekDone" :total="weekWorkouts.length" class="w-60 lg:w-full max-w-[280px] mx-auto mt-5" />
        <p class="mt-4 text-center text-lg font-medium">{{ weekSummary }}</p>
      </section>

      <div class="relative -mt-8 sm:mt-6 lg:mt-0 bg-white rounded-t-[32px] sm:rounded-none px-4 sm:px-0 pt-6 sm:pt-0 pb-6 min-h-[50dvh] space-y-6">

        <InstallCard dismissible />
        <UpdateCard dismissible />

        <!-- Semaine -->
        <section>
          <div class="flex items-center justify-between">
            <button @click="changeWeek(-1)" aria-label="Semaine précédente" class="btn-icon text-brand hover:bg-brand-soft"><AppIcon name="left" /></button>
            <h2 class="text-lg font-semibold">{{ weekRangeLabel }}</h2>
            <button @click="changeWeek(1)" aria-label="Semaine suivante" class="btn-icon text-brand hover:bg-brand-soft"><AppIcon name="right" /></button>
          </div>
          <div class="grid grid-cols-7 mt-2">
            <div v-for="day in rollingDays" :key="day.dateStr" class="flex flex-col items-center gap-1.5">
              <span class="text-sm text-ink-soft first-letter:uppercase">{{ day.shortDayName.replace('.', '') }}</span>
              <span class="w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center font-semibold" :class="dayClass(day)" :aria-current="day.isToday ? 'date' : undefined">{{ day.dayNumber }}</span>
            </div>
          </div>
        </section>

        <CoachBubble v-if="weekOffset === 0 && coach.tip.value" />

        <!-- Séances manquées, une carte par programme -->
        <template v-if="weekOffset === 0">
          <MissedSessions v-for="group in missedGroups" :key="group.key" :title="group.title" :sessions="group.sessions" @saved="fetchDashboardData" />
        </template>

        <!-- Séances de la semaine -->
        <template v-for="day in agendaDays" :key="day.dateStr">
          <section class="space-y-2">
            <h2 class="font-semibold first-letter:uppercase" :class="day.isToday ? 'text-brand' : 'text-ink-soft'">
              {{ day.isToday ? "Aujourd'hui" : day.fullDateName }}
            </h2>
            <article
              v-for="workout in day.workouts"
              :key="workout.id"
              class="p-4 pl-5 rounded-[26px] bg-brand-soft"
            >
              <div class="flex items-start gap-2">
                <div class="flex-1 min-w-0 pt-2">
                  <h3 class="font-semibold leading-tight break-words" :class="day.isToday ? 'text-2xl' : 'text-lg'">{{ workoutName(workout) }}</h3>
                  <p v-if="workout.scheduled_time && workout.status !== 'completed'" class="font-medium text-brand">{{ workout.scheduled_time.slice(0, 5).replace(':', ' h ') }}</p>
                  <p v-if="workout.status === 'completed' || workout.hasGps" class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-ink-soft">
                    <span v-if="workout.status === 'completed'" class="inline-flex items-center gap-1.5">
                      <span class="w-5 h-5 rounded-full bg-mint text-ink flex items-center justify-center"><AppIcon name="check" class="!w-3 !h-3" stroke-width="4" /></span>
                      Terminée
                    </span>
                    <span v-if="workout.hasGps" class="inline-flex items-center gap-1" title="Suivi GPS configuré pour cette séance">
                      <AppIcon name="map" class="!w-5 !h-5" />
                      GPS
                    </span>
                  </p>
                </div>
                <button v-if="workout.status !== 'completed'" @click="sessionToMove = workout" :aria-label="`Déplacer ${workoutName(workout)}`" title="Déplacer la séance" class="btn-icon text-brand hover:bg-brand-muted">
                  <AppIcon name="calendar" />
                </button>
                <button @click="confirmDeletion(workout)" :aria-label="`Supprimer ${workoutName(workout)}`" title="Supprimer la séance" class="btn-icon text-brand hover:bg-brand-muted">
                  <AppIcon name="trash" />
                </button>
              </div>
              <ExerciseSummary v-if="workout.status !== 'completed'" :exercises="workout.exercises" class="mt-3 pr-2" />
              <button
                @click="openExecutionModal(workout.id)"
                class="w-full mt-3"
                :class="workout.status === 'completed' ? 'btn bg-white hover:bg-brand-muted text-brand' : day.isToday ? 'btn-primary min-h-[56px] text-lg' : 'btn-primary'"
              >
                <AppIcon v-if="workout.status !== 'completed'" name="play" class="!w-5 !h-5 fill-current" />
                {{ workout.status === 'completed' ? 'Modifier mes performances' : 'Commencer la séance' }}
              </button>
            </article>
          </section>
        </template>

        <section v-if="!loading && weekWorkouts.length === 0" class="py-10 px-6 rounded-[30px] bg-brand-soft text-center">
          <p class="text-xl font-semibold">Rien de prévu cette semaine-là</p>
          <p class="mt-1 text-ink-soft">Choisis une séance et place-la dans ton planning.</p>
          <router-link to="/workoutlist" class="btn-primary mt-5">Planifier une séance</router-link>
        </section>

        <!-- Rappel de pesée -->
        <section v-if="showWeightReminder" class="p-5 rounded-3xl bg-mint text-ink">
          <h2 class="text-lg font-semibold">Où en est ton poids ?</h2>
          <p>Ta dernière pesée remonte à plus d'un mois.</p>
          <div class="flex flex-wrap gap-2 mt-4">
            <router-link to="/profile" class="btn bg-ink text-white">Mettre à jour</router-link>
            <button @click="dismissWeightReminder" class="btn hover:bg-white/30">Plus tard</button>
          </div>
        </section>
      </div>
    </div>

    <MoveSession
      v-if="sessionToMove"
      :session="sessionToMove"
      :title="workoutName(sessionToMove)"
      :siblings="siblingsOf(sessionToMove)"
      :planning="scheduledWorkouts"
      @close="sessionToMove = null"
      @saved="onSessionMoved"
    />

    <!-- Modale de suppression -->
    <div v-if="isDeleteModalOpen" class="overlay">
      <div class="sheet sm:max-w-md space-y-4">
        <h3 class="text-2xl font-semibold">Supprimer la séance</h3>
        <p v-if="workoutToDelete?.status === 'completed'" class="text-ink-soft">
          Cette séance est déjà réalisée. La supprimer efface définitivement les performances enregistrées ce jour-là.
        </p>
        <p v-else class="text-ink-soft">
          Souhaites-tu supprimer uniquement cette séance, ou aussi toutes les occurrences futures ?
        </p>

        <div v-if="workoutToDelete?.status === 'completed'" class="space-y-2 pt-2">
          <button @click="deleteWorkout(false)" class="btn-danger w-full">Effacer la séance et ses performances</button>
          <button @click="isDeleteModalOpen = false" class="btn-soft w-full">Annuler</button>
        </div>
        <div v-else class="space-y-2 pt-2">
          <button @click="deleteWorkout(false)" class="btn-primary w-full">Uniquement cette séance</button>
          <button @click="deleteWorkout(true)" class="btn-danger w-full">Cette séance et toutes les futures</button>
          <button @click="isDeleteModalOpen = false" class="btn-soft w-full">Annuler</button>
        </div>
      </div>
    </div>

    <!-- Séance en cours -->
    <div v-if="isExecutionModalOpen" class="overlay">
      <div class="relative w-full h-full sm:h-auto sm:max-h-[92dvh] sm:max-w-xl flex flex-col bg-brand-soft sm:rounded-[32px] overflow-hidden">

        <header class="shrink-0 bg-brand text-white rounded-b-[32px] pl-5 pr-3 pt-3 pb-5">
          <div class="flex items-center gap-2">
            <h2 class="flex-1 min-w-0 text-xl font-semibold leading-tight truncate">{{ activeTitle }}</h2>
            <button @click="closeExecutionModal" aria-label="Quitter la séance" class="btn-icon hover:bg-white/15"><AppIcon name="close" /></button>
          </div>

          <!-- Effort en cours -->
          <div v-if="isEffortTimerActive" class="flex items-center gap-3 pr-2">
            <div class="flex-1">
              <p class="text-5xl font-semibold tabular-nums leading-none">{{ formatTime(isFreeRunMode ? effortElapsedSeconds : effortTimeRemaining) }}</p>
              <p class="mt-1 text-brand-muted">{{ isFreeRunMode ? 'Chrono libre' : 'Effort en cours' }}</p>
            </div>
            <button v-if="!chain" @click="stopEffortTimer" class="btn-mint">Arrêter</button>
          </div>

          <!-- Repos -->
          <div v-else-if="isTimerActive" class="flex items-center gap-4 pr-2">
            <div class="relative w-24 h-24 shrink-0">
              <svg viewBox="0 0 100 100" class="w-full h-full -rotate-90" aria-hidden="true">
                <circle cx="50" cy="50" r="43" fill="none" stroke="#6d64e0" stroke-width="9" />
                <circle cx="50" cy="50" r="43" fill="none" stroke="#34d399" stroke-width="9" stroke-linecap="round" pathLength="100" :stroke-dasharray="`${(restTimeRemaining / restDuration) * 100} 100`" />
              </svg>
              <span class="absolute inset-0 flex items-center justify-center text-2xl font-semibold tabular-nums">{{ formatTime(restTimeRemaining) }}</span>
            </div>
            <p class="flex-1 text-lg">Repos</p>
            <button v-if="!chain" @click="stopRestTimer" class="btn bg-white text-brand">Passer</button>
          </div>

          <!-- Enchaînement du fractionné -->
          <div v-if="chain" class="mt-4 pr-2">
            <p class="font-semibold truncate">Étape {{ chainPosition }} sur {{ chain.steps.length }} : {{ chain.current.exercise.exercise_name }}</p>
            <p class="text-brand-muted truncate">Ensuite : {{ chainNextLabel }}</p>
            <div class="flex gap-2 mt-3">
              <button @click="skipChainStep" class="btn-mint flex-1">Passer</button>
              <button @click="stopChain" class="btn flex-1 bg-white text-brand">Arrêter</button>
            </div>
          </div>

          <div v-if="!loadingModal && sessionProgress.total > 0" class="pr-2" :class="{ 'mt-4': isEffortTimerActive || isTimerActive }">
            <div class="h-2 rounded-full bg-brand-light overflow-hidden">
              <div class="h-full rounded-full bg-mint transition-all" :style="{ width: `${(sessionProgress.done / sessionProgress.total) * 100}%` }"></div>
            </div>
            <p class="mt-1.5 text-sm text-brand-muted">{{ sessionProgress.done }} sur {{ sessionProgress.total }} validés</p>
          </div>
        </header>

        <!-- Le coach, sous les minuteurs pour ne jamais les masquer -->
        <button
          v-if="!loadingModal && coachTip"
          @click="isCoachInSession = !isCoachInSession"
          :aria-expanded="isCoachInSession"
          class="shrink-0 flex items-center gap-3 mx-4 mt-3 p-2 pr-4 rounded-3xl bg-white text-left"
        >
          <CoachFace :mood="coachTip.mood" class="w-12 h-12" />
          <span class="flex-1 min-w-0 leading-snug">{{ isCoachInSession ? 'Revenir à la séance' : keepTogether(coachTip.text) }}</span>
          <AppIcon name="chevron" class="text-brand transition-transform" :class="{ 'rotate-180': isCoachInSession }" />
        </button>

        <div v-if="loadingModal" class="flex-1 text-center py-16 text-ink-soft">
          Chargement des exercices...
        </div>

        <!-- Exercices -->
        <div v-else v-show="!isCoachInSession" class="overflow-y-auto flex-1 px-4 py-5 space-y-8">
          <section
            v-for="(block, bIndex) in executionBlocks"
            :key="bIndex"
            class="space-y-6"
            :class="{ 'p-3 -mx-1 rounded-[30px] bg-brand-muted': block.isSupersetGroup }"
          >
            <p v-if="block.isSupersetGroup" class="px-2 pt-1 font-medium">
              <span class="font-semibold text-brand">Superset</span> : enchaîne ces exercices sans repos
            </p>

            <div v-for="(item, exIndex) in block.exercises" :key="exIndex" :id="stepId(bIndex, exIndex)" class="space-y-3 scroll-mt-4">
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 pl-1">
                <h3 class="flex-1 min-w-32 text-xl font-semibold leading-tight break-words">{{ item.exercise_name }}</h3>
                <button
                  @click="guideOpenFor = guideOpenFor === item ? null : item"
                  :aria-expanded="guideOpenFor === item"
                  :aria-label="`Comment faire : ${item.exercise_name}`"
                  title="Comment faire cet exercice"
                  class="btn-icon -my-1"
                  :class="guideOpenFor === item ? 'bg-brand text-white' : 'text-brand hover:bg-white'"
                >
                  <AppIcon name="info" />
                </button>
                <label v-if="exIndex === block.exercises.length - 1" class="shrink-0 ml-auto flex items-center gap-1.5 text-sm text-ink-soft">
                  Repos
                  <input v-model.number="item.defaultRest" type="number" inputmode="numeric" class="w-14 h-11 rounded-xl bg-white text-base font-semibold text-ink text-center outline-none border-2 border-transparent focus:border-brand" />
                  s
                </label>
              </div>

              <ExerciseGuide v-if="guideOpenFor === item" :name="item.exercise_name" />

              <!-- Cardio -->
              <div v-if="item.is_cardio" class="p-4 rounded-3xl bg-white space-y-4">
                <p class="text-ink-soft">
                  {{ item.duration_minutes ? `${item.duration_minutes} min` : 'Sortie libre' }}<template v-if="item.distance_km_target">, objectif {{ item.distance_km_target }} km</template>
                </p>

                <div class="flex gap-2">
                  <button @click="launchCardio(block, item)" class="btn-primary flex-1 !px-3">
                    <AppIcon name="play" class="!w-5 !h-5 fill-current" />
                    {{ intervalSteps(executionBlocks, item).length > 0 ? "Lancer l'enchaînement" : 'Lancer le chrono' }}
                  </button>
                  <button
                    @click="item.completed = !item.completed"
                    :aria-pressed="item.completed"
                    :aria-label="item.completed ? 'Annuler la validation' : 'Valider'"
                    class="btn-icon border-2 border-mint"
                    :class="item.completed ? 'bg-mint text-ink' : 'text-brand'"
                  >
                    <AppIcon name="check" stroke-width="3" />
                  </button>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <label class="flex items-center gap-3 min-h-[44px] font-medium cursor-pointer">
                    <input type="checkbox" v-model="item.enableGps" :disabled="item === effortExercise" class="w-6 h-6 accent-brand" />
                    Suivi GPS
                  </label>
                  <span v-if="item.enableGps && item === effortExercise && GPS_STATUS[gpsStatus]" :class="GPS_STATUS[gpsStatus].class" class="text-sm font-medium px-3 py-1 rounded-2xl">
                    {{ GPS_STATUS[gpsStatus].label }}
                  </span>
                </div>

                <dl v-if="item.enableGps" class="grid grid-cols-3 gap-2 p-4 rounded-2xl bg-brand text-white">
                  <div>
                    <dt class="text-sm text-brand-muted">Distance</dt>
                    <dd class="text-xl font-semibold tabular-nums">{{ (item.distance_km || 0).toFixed(2) }} <span class="text-sm font-normal">km</span></dd>
                  </div>
                  <div>
                    <dt class="text-sm text-brand-muted">Vitesse</dt>
                    <dd class="text-xl font-semibold tabular-nums">{{ (item.currentSpeed || 0).toFixed(1) }} <span class="text-sm font-normal">km/h</span></dd>
                  </div>
                  <div v-if="item.gpsActivity === 'BIKE'">
                    <dt class="text-sm text-brand-muted">Moyenne</dt>
                    <dd class="text-xl font-semibold tabular-nums">{{ (item.avgSpeed || 0).toFixed(1) }} <span class="text-sm font-normal">km/h</span></dd>
                  </div>
                  <div v-else>
                    <dt class="text-sm text-brand-muted">Allure</dt>
                    <dd class="text-xl font-semibold tabular-nums">{{ item.avgPace || '--' }} <span class="text-sm font-normal">/km</span></dd>
                  </div>
                </dl>

                <div class="grid grid-cols-2 gap-3">
                  <label><span class="label">Durée (min)</span><input v-model.number="item.duration_minutes" type="number" step="0.5" inputmode="decimal" class="field" /></label>
                  <label><span class="label">Distance (km)</span><input v-model.number="item.distance_km" type="number" step="0.1" inputmode="decimal" class="field" /></label>
                </div>
              </div>

              <!-- Musculation -->
              <div v-else class="space-y-2">
                <div v-if="item.showAiSuggestion && item.aiRecommendation" class="p-4 rounded-3xl bg-ink text-white">
                  <p><span class="font-semibold">Conseil du coach :</span> {{ item.aiRecommendation.text }}</p>
                  <div class="flex gap-2 mt-3">
                    <button @click="applyAiSuggestion(item)" class="btn-mint flex-1">Appliquer</button>
                    <button @click="dismissAiSuggestion(item)" class="btn hover:bg-white/15">Ignorer</button>
                  </div>
                </div>
                <button v-else @click="fetchSingleAiSuggestion(item)" :disabled="item.isLoadingAi" class="btn w-full bg-brand-muted hover:bg-white text-brand">
                  {{ item.isLoadingAi ? 'Analyse en cours...' : 'Demander conseil au coach' }}
                </button>

                <p v-if="item.startingNote" class="px-3 pt-1 text-ink-soft">{{ item.startingNote }}</p>

                <div class="grid grid-cols-[24px_minmax(0,1fr)_minmax(0,1fr)_48px] gap-2 px-3 pt-1 text-sm text-ink-soft text-center" aria-hidden="true">
                  <span></span><span>Poids (kg)</span><span>Répétitions</span><span></span>
                </div>
                <div
                  v-for="(set, sIndex) in item.setsList"
                  :key="sIndex"
                  class="grid grid-cols-[24px_minmax(0,1fr)_minmax(0,1fr)_48px] gap-2 items-center p-3 rounded-3xl bg-white"
                >
                  <span class="text-lg font-semibold text-ink-soft text-center">{{ sIndex + 1 }}</span>
                  <input v-model.number="set.weight" type="number" step="0.5" inputmode="decimal" placeholder="–" :aria-label="`Poids de la série ${sIndex + 1}`" class="field !px-1 text-center !text-xl !font-semibold" />
                  <input v-model.number="set.reps" type="number" inputmode="numeric" placeholder="0" :aria-label="`Répétitions de la série ${sIndex + 1}`" class="field !px-1 text-center !text-xl !font-semibold" />
                  <button
                    @click="completeSet(block, item, set)"
                    :aria-pressed="set.completed"
                    :aria-label="`Valider la série ${sIndex + 1}`"
                    class="btn-icon border-2 border-mint"
                    :class="set.completed ? 'bg-mint text-ink' : 'text-brand'"
                  >
                    <AppIcon name="check" stroke-width="3" />
                  </button>
                </div>

                <button @click="addSet(item)" class="w-full min-h-[44px] font-semibold text-brand hover:underline">Ajouter une série</button>
              </div>
            </div>
          </section>
        </div>

        <div v-if="isCoachInSession" class="overflow-y-auto flex-1 mx-4 mt-3 p-3 rounded-3xl bg-white">
          <CoachChat @leave="closeExecutionModal" />
        </div>

        <footer class="shrink-0 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <button @click="requestFinish" class="btn-primary w-full min-h-[56px] text-lg">Enregistrer et terminer</button>
        </footer>

        <!-- Séries non cochées -->
        <div v-if="isUncheckedOpen" class="absolute inset-0 z-10 flex items-end bg-ink/60" @click.self="isUncheckedOpen = false">
          <div role="alertdialog" aria-labelledby="unchecked-title" class="w-full p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))] rounded-t-[32px] bg-white space-y-4">
            <h3 id="unchecked-title" class="text-2xl font-semibold">{{ sessionProgress.total - sessionProgress.done }} non coché{{ sessionProgress.total - sessionProgress.done > 1 ? 's' : '' }} sur {{ sessionProgress.total }}</h3>
            <p class="text-ink-soft">Seules les séries réellement faites servent à suivre tes progrès.</p>
            <div class="space-y-2">
              <button @click="finishWorkout(false)" class="btn-primary w-full">Garder seulement ce qui est coché</button>
              <button @click="finishWorkout(true)" class="btn-soft w-full">J'ai tout fait, tout enregistrer</button>
              <button @click="isUncheckedOpen = false" class="w-full min-h-[44px] font-semibold text-brand hover:underline">Revenir à la séance</button>
            </div>
          </div>
        </div>

        <AlarmBanner v-if="isAlarmRinging" :message="alarmMessage" hint="Prépare la suite" class="absolute inset-x-0 bottom-0 z-10" @stop="stopAlarm" />
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, shallowRef, markRaw, computed, onMounted, onUnmounted } from 'vue'
import AlarmBanner from '../components/AlarmBanner.vue'
import AppIcon from '../components/AppIcon.vue'
import CoachBubble from '../components/CoachBubble.vue'
import CoachChat from '../components/CoachChat.vue'
import CoachFace from '../components/CoachFace.vue'
import ExerciseGuide from '../components/ExerciseGuide.vue'
import ExerciseSummary from '../components/ExerciseSummary.vue'
import MissedSessions from '../components/MissedSessions.vue'
import MoveSession from '../components/MoveSession.vue'
import InstallCard from '../components/InstallCard.vue'
import UpdateCard from '../components/UpdateCard.vue'
import WeekRing from '../components/WeekRing.vue'
import { supabase } from '../lib/supabase'
import { syncAppReminders } from '../lib/appReminders'
import { liveTip } from '../lib/coach/liveTips'
import { isSpontaneous, suggestProgression } from '../lib/coach/progression'
import { cardioGoal } from '../lib/coach/questions'
import { fetchLoads } from '../lib/coach/loads'
import { averageSpeed, detectGpsActivity, formatPace, shouldTrackGps } from '../lib/gps'
import { intervalSteps } from '../lib/intervals'
import { removable } from '../lib/planning'
import { programIdOf } from '../lib/programs'
import { localToday } from '../lib/schedule'
import { isNativeApp } from '../lib/nativeSession'
import { useAlerts } from '../lib/useAlerts'
import { keepTogether } from '../lib/typography'
import { useCoach } from '../lib/useCoach'
import { useGpsTracking } from '../lib/useGpsTracking'

const scheduledWorkouts = ref([])
const weekOffset = ref(0)
const isExecutionModalOpen = ref(false)
const activeScheduledId = ref(null)
const executionBlocks = ref([])
const loadingModal = ref(false)
// Exercice dont l'explication est dépliée
const guideOpenFor = shallowRef(null)
const activeWorkoutIdCache = ref(null)

// Gestion du rappel de poids sur le Dashboard
const showWeightReminder = ref(false)
const firstName = ref('')
const loading = ref(true)

// Minuteur de Repos
const restTimeRemaining = ref(0)
const restDuration = ref(0)
const isTimerActive = ref(false)
let timerInterval = null
let checkRestEnd = null

// Minuteur / Chrono d'Effort (Cardio)
const effortTimeRemaining = ref(0)
const effortElapsedSeconds = ref(0)
const isEffortTimerActive = ref(false)
const isFreeRunMode = ref(false)
let effortInterval = null
let checkEffortEnd = null
let effortStartTime = 0
const effortExercise = shallowRef(null)

// Alarme & Bips
const isAlarmRinging = ref(false)
const alarmMessage = ref("Temps de repos terminé !")
const alerts = useAlerts({
  onDeadline: () => {
    checkEffortEnd?.()
    checkRestEnd?.()
  },
  onAlarmStopped: () => { isAlarmRinging.value = false }
})

// Suivi GPS couplé au chrono d'effort
const { gpsStatus, openGps, startTrack, endTrack, stopGps } = useGpsTracking()

const GPS_STATUS = {
  searching: { label: 'Recherche du signal…', class: 'bg-amber-100 text-amber-800' },
  weak: { label: 'Signal faible', class: 'bg-amber-100 text-amber-800' },
  ok: { label: 'En direct', class: 'bg-mint text-ink' },
  denied: { label: isNativeApp ? 'Position exacte refusée : autorise-la dans les réglages du téléphone' : 'Localisation refusée : autorise-la dans le navigateur', class: 'bg-red-100 text-red-700' },
  disabled: { label: 'Localisation désactivée sur le téléphone', class: 'bg-red-100 text-red-700' },
  unsupported: { label: 'GPS indisponible sur cet appareil', class: 'bg-red-100 text-red-700' }
}

const startGpsTrackingForExercise = (exercise) => {
  const targetDistanceKm = Number(exercise.distance_km_target) || 0
  let distanceAlertTriggered = false

  exercise.distance_km = 0
  exercise.currentSpeed = 0
  exercise.maxSpeed = 0
  exercise.avgSpeed = 0
  exercise.avgPace = '--'
  exercise.gpsPath = null

  startTrack(exercise.gpsActivity, (track) => {
    const elapsedMinutes = (Date.now() - effortStartTime) / 60000
    exercise.gpsPath = markRaw(track.path)
    exercise.distance_km = Number(track.distanceKm.toFixed(3))
    exercise.currentSpeed = track.currentSpeed
    exercise.maxSpeed = track.maxSpeed
    exercise.avgSpeed = averageSpeed(elapsedMinutes, track.distanceKm)
    exercise.avgPace = formatPace(elapsedMinutes, track.distanceKm)

    if (targetDistanceKm > 0 && track.distanceKm >= targetDistanceKm && !distanceAlertTriggered) {
      distanceAlertTriggered = true
      const message = `Objectif de ${targetDistanceKm} kilomètres atteint ! Continuez sur votre lancée !`
      if (chain.value) alerts.announce(message)
      else triggerAlarm(message)
      exercise.completed = true
    }
  })
}

const triggerAlarm = (msg = "Temps de repos terminé !") => {
  alarmMessage.value = msg
  isAlarmRinging.value = true
  alerts.ring(msg)
}

const stopAlarm = () => {
  isAlarmRinging.value = false
  alerts.silence()
}

// Enchaînement du fractionné : { steps, current }, ou null hors enchaînement
const chain = shallowRef(null)

const stepId = (blockIndex, exerciseIndex) => `step-${blockIndex}-${exerciseIndex}`

const chainPosition = computed(() => chain.value.steps.indexOf(chain.value.current) + 1)

const nextChainStep = () => {
  const { steps, current } = chain.value
  return steps.slice(steps.indexOf(current) + 1).find(step => !step.exercise.completed)
}

// Le repos se règle sur le dernier exercice du bloc
const restAfter = ({ block, exercise }) =>
  block.exercises.indexOf(exercise) === block.exercises.length - 1 ? Number(exercise.defaultRest) || 0 : 0

const chainNextLabel = computed(() => {
  const next = nextChainStep()
  if (!next) return 'fin du fractionné'
  const rest = isTimerActive.value ? 0 : restAfter(chain.value.current)
  return rest > 0 ? `repos de ${rest} s` : next.exercise.exercise_name
})

const launchCardio = (block, exercise) => {
  alerts.unlock()
  const steps = intervalSteps(executionBlocks.value, exercise)
  // Ouvert dès maintenant : le téléphone refuse d'activer le GPS plus tard, écran éteint
  if (steps.some(step => step.exercise.enableGps)) openGps()
  chain.value = null
  if (steps.length > 0) startChainStep(steps, steps.find(step => step.exercise === exercise))
  else startCardioEffort(block, exercise)
}

const startChainStep = (steps, step) => {
  startCardioEffort(step.block, step.exercise)
  chain.value = { steps, current: step }
  alerts.announce(step.exercise.exercise_name)

  const blockIndex = executionBlocks.value.indexOf(step.block)
  const exerciseIndex = step.block.exercises.indexOf(step.exercise)
  document.getElementById(stepId(blockIndex, exerciseIndex))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const goToNextChainStep = () => {
  const next = nextChainStep()
  if (next) {
    startChainStep(chain.value.steps, next)
  } else {
    chain.value = null
    triggerAlarm('Fractionné terminé, bravo !')
  }
}

// Fin d'une étape : repos s'il y en a un, sinon étape suivante
const endChainStep = () => {
  const rest = restAfter(chain.value.current)
  if (rest > 0 && nextChainStep()) {
    alerts.announce(`Repos, ${rest} secondes`)
    startRestTimer(rest, goToNextChainStep)
  } else {
    goToNextChainStep()
  }
}

const skipChainStep = () => {
  if (isTimerActive.value) {
    stopRestTimer()
    goToNextChainStep()
  } else {
    chain.value.current.exercise.completed = true
    stopEffortTimer()
    endChainStep()
  }
}

const stopChain = () => {
  chain.value = null
  stopRestTimer()
  stopEffortTimer()
}

const startCardioEffort = (block, exercise) => {
  stopEffortTimer()
  stopRestTimer()
  exercise.completed = false

  // Relance après un arrêt : on repart de la durée prévue, pas de la durée mesurée.
  if (exercise.measuredMinutes != null && exercise.measuredMinutes === exercise.duration_minutes) {
    exercise.duration_minutes = exercise.plannedMinutes
  }
  exercise.measuredMinutes = null
  const effortMinutes = Number(exercise.duration_minutes) || 0
  exercise.plannedMinutes = effortMinutes

  effortStartTime = Date.now()
  effortExercise.value = exercise
  isEffortTimerActive.value = true

  if (exercise.enableGps) {
    startGpsTrackingForExercise(exercise)
  }

  if (effortMinutes <= 0) {
    isFreeRunMode.value = true
    effortElapsedSeconds.value = 0

    alerts.setTimer('effort', { title: exercise.exercise_name, since: effortStartTime })
    effortInterval = setInterval(() => {
      const secondsElapsed = Math.floor((Date.now() - effortStartTime) / 1000)
      effortElapsedSeconds.value = secondsElapsed
      exercise.duration_minutes = Number((secondsElapsed / 60).toFixed(1))
    }, 200)

  } else {
    isFreeRunMode.value = false
    const effortSeconds = effortMinutes * 60
    const targetTime = effortStartTime + effortSeconds * 1000
    effortTimeRemaining.value = effortSeconds

    alerts.setTimer('effort', { title: exercise.exercise_name, until: targetTime, fallback: 'Effort terminé !' })

    checkEffortEnd = () => {
      const now = Date.now()
      const remainingMs = targetTime - now
      const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000))
      
      effortTimeRemaining.value = remainingSec

      if (remainingSec <= 0 || remainingMs <= 0) {
        clearEffortTimer()
        isEffortTimerActive.value = false
        
        effortExercise.value = null
        exercise.completed = true
        endGpsTracking()

        if (chain.value) {
          endChainStep()
          return
        }

        const rest = restAfter({ block, exercise })
        triggerAlarm(rest > 0 ? "Effort terminé ! C'est l'heure du repos." : 'Effort terminé ! Passez à la suite.')
        if (rest > 0) startRestTimer(rest)
      }
    }
    effortInterval = setInterval(checkEffortEnd, 200)
  }
}

// Coupe le GPS dès qu'aucun exercice restant n'en a besoin.
const endGpsTracking = () => {
  endTrack()
  const remaining = executionBlocks.value.some(block =>
    block.exercises.some(ex => ex.is_cardio && ex.enableGps && !ex.completed)
  )
  if (!remaining) stopGps()
}

const clearEffortTimer = () => {
  clearInterval(effortInterval)
  effortInterval = null
  checkEffortEnd = null
  alerts.setTimer('effort', null)
}

const stopEffortTimer = () => {
  const exercise = effortExercise.value
  if (exercise) {
    // Arrêt manuel : on garde la durée réelle pour que vitesse et allure soient justes.
    exercise.measuredMinutes = Number(((Date.now() - effortStartTime) / 60000).toFixed(2))
    exercise.duration_minutes = exercise.measuredMinutes
    effortExercise.value = null
    endGpsTracking()
  }
  clearEffortTimer()
  effortTimeRemaining.value = 0
  effortElapsedSeconds.value = 0
  isEffortTimerActive.value = false
  isFreeRunMode.value = false
  stopAlarm()
}

const clearRestTimer = () => {
  clearInterval(timerInterval)
  timerInterval = null
  checkRestEnd = null
  alerts.setTimer('rest', null)
}

const startRestTimer = (seconds, onEnd = () => triggerAlarm("Repos terminé, c'est reparti !")) => {
  const safeSeconds = Number(seconds) > 0 ? Number(seconds) : 90
  
  clearRestTimer()

  const targetTime = Date.now() + safeSeconds * 1000
  restTimeRemaining.value = safeSeconds
  restDuration.value = safeSeconds
  isTimerActive.value = true

  alerts.setTimer('rest', { title: 'Repos', until: targetTime, fallback: "Repos terminé, c'est reparti !" })

  checkRestEnd = () => {
    const now = Date.now()
    const remainingMs = targetTime - now
    const remainingSec = Math.max(0, Math.ceil(remainingMs / 1000))
    
    restTimeRemaining.value = remainingSec

    if (remainingSec <= 0 || remainingMs <= 0) {
      clearRestTimer()
      isTimerActive.value = false
      onEnd()
    }
  }
  timerInterval = setInterval(checkRestEnd, 200)
}

const stopRestTimer = () => {
  clearRestTimer()
  restTimeRemaining.value = 0
  isTimerActive.value = false
  stopAlarm()
}

const formatTime = (totalSeconds) => {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

const closeExecutionModal = () => {
  stopChain()
  stopGps()
  alerts.close()
  isExecutionModalOpen.value = false
}

const isDeleteModalOpen = ref(false)
const workoutToDelete = ref(null)

const checkWeightReminder = async (userId) => {
  const { data: profile } = await supabase
    .from('profiles')
    .select('track_weight, first_name')
    .eq('id', userId)
    .single()

  firstName.value = profile?.first_name || ''
  if (!profile || !profile.track_weight) return

  const { data: measurements } = await supabase
    .from('body_measurements')
    .select('recorded_at')
    .eq('user_id', userId)
    .order('recorded_at', { ascending: false })
    .limit(1)

  if (!measurements || measurements.length === 0) {
    showWeightReminder.value = true
  } else {
    const lastDate = new Date(measurements[0].recorded_at)
    const now = new Date()
    const diffDays = (now - lastDate) / (1000 * 60 * 60 * 24)
    if (diffDays > 30) {
      showWeightReminder.value = true
    }
  }
}

const dismissWeightReminder = () => {
  showWeightReminder.value = false
}

const fetchDashboardData = async () => {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  await checkWeightReminder(user.id)

  const { data: schedData, error } = await supabase
    .from('scheduled_workouts')
    .select(`id, workout_id, workout_title, scheduled_date, scheduled_time, status, program_id, program_title, workouts ( title, program_id, programs ( title ) ), workout_set_logs ( id )`)
    .eq('user_id', user.id)
    .limit(1, { referencedTable: 'workout_set_logs' }) // sert seulement à savoir s'il y en a

  loading.value = false
  if (error || !schedData) return

  // workout_id est vide quand le modèle a été supprimé après la séance
  const workoutIds = [...new Set(schedData.map(s => s.workout_id).filter(Boolean))]
  
  const exercisesByWorkout = {}
  if (workoutIds.length > 0) {
    const { data: exData } = await supabase
      .from('workout_exercises')
      .select('workout_id, exercise_name, sets, reps, is_cardio, duration_minutes, distance_km, enable_gps')
      .in('workout_id', workoutIds)

    if (exData) {
      exData.forEach(ex => {
        (exercisesByWorkout[ex.workout_id] ||= []).push(ex)
      })
    }
  }

  scheduledWorkouts.value = schedData.map(s => {
    const exercises = exercisesByWorkout[s.workout_id] || []
    return { ...s, exercises, hasGps: exercises.some(shouldTrackGps) }
  })
}

const changeWeek = (direction) => {
  weekOffset.value += direction
}

const rollingDays = computed(() => {
  const days = []
  const today = new Date()
  const currentDayOfWeek = today.getDay()
  const distanceToMonday = currentDayOfWeek === 0 ? -6 : 1 - currentDayOfWeek
  const startOfWeek = new Date(today)
  startOfWeek.setDate(today.getDate() + distanceToMonday + (weekOffset.value * 7))
  const todayStr = today.toLocaleDateString('sv-SE') // AAAA-MM-JJ, heure locale

  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfWeek)
    d.setDate(startOfWeek.getDate() + i)
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const dayNum = String(d.getDate()).padStart(2, '0')
    const dateStr = `${year}-${month}-${dayNum}`

    const shortDayName = d.toLocaleDateString('fr-FR', { weekday: 'short' })
    const fullDateName = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    const dayWorkouts = scheduledWorkouts.value.filter(w => w.scheduled_date === dateStr)

    days.push({
      dateStr,
      dayNumber: d.getDate(),
      shortDayName,
      fullDateName,
      isToday: dateStr === todayStr,
      workouts: dayWorkouts
    })
  }
  return days
})

const weekRangeLabel = computed(() => {
  if (rollingDays.value.length === 0) return ''
  const first = rollingDays.value[0]
  const last = rollingDays.value[6]
  return `${first.dayNumber} au ${last.dayNumber} ${new Date(`${last.dateStr}T12:00`).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })}`
})

// Jours avec séance, aujourd'hui en premier
const agendaDays = computed(() => rollingDays.value
  .filter(day => day.workouts.length > 0)
  .sort((a, b) => b.isToday - a.isToday))

const weekWorkouts = computed(() => rollingDays.value.flatMap(day => day.workouts))
const weekDone = computed(() => weekWorkouts.value.filter(w => w.status === 'completed').length)

const weekSummary = computed(() => {
  const total = weekWorkouts.value.length
  const when = weekOffset.value === 0 ? 'cette semaine' : 'sur la semaine'
  if (total === 0) return `Aucune séance ${when}`
  return `${weekDone.value} séance${weekDone.value > 1 ? 's' : ''} sur ${total} ${when}`
})

const workoutName = (workout) => workout?.workouts?.title || workout?.workout_title || "Séance d'entraînement"

// Séances qui se suivent : celles du même programme, sinon les répétitions du même modèle
const seriesKey = (session) => programIdOf(session) ?? session.workout_id ?? session.id

const sessionToMove = ref(null)

const siblingsOf = (session) => removable(scheduledWorkouts.value).filter(s =>
  s.id !== session.id && seriesKey(s) === seriesKey(session))

const onSessionMoved = () => {
  sessionToMove.value = null
  fetchDashboardData()
}

const missedGroups = computed(() => {
  const today = localToday()
  const missed = removable(scheduledWorkouts.value).filter(s => s.scheduled_date < today)
  return [...new Map(missed.map(s => [seriesKey(s), s]))].map(([key, session]) => ({
    key,
    title: session.workouts?.programs?.title || workoutName(session),
    sessions: scheduledWorkouts.value.filter(s => seriesKey(s) === key)
  }))
})

const dayClass = (day) => {
  if (day.workouts.length > 0 && day.workouts.every(w => w.status === 'completed')) return 'bg-mint text-ink'
  if (day.isToday) return 'bg-brand text-white'
  return day.workouts.length > 0 ? 'bg-brand-muted text-ink' : 'text-ink-soft'
}

const activeTitle = computed(() => workoutName(scheduledWorkouts.value.find(w => w.id === activeScheduledId.value)))

// Avancement de la séance : une unité par série ou par effort de cardio
const sessionProgress = computed(() => {
  const units = executionBlocks.value.flatMap(block =>
    block.exercises.flatMap(ex => ex.is_cardio ? [ex.completed] : ex.setsList.map(set => set.completed))
  )
  return { done: units.filter(Boolean).length, total: units.length }
})

// --- Le coach pendant la séance ---
const coach = useCoach()
const isCoachInSession = ref(false)
const lastSet = shallowRef(null) // dernière série cochée

const coachTip = computed(() => {
  const effort = effortExercise.value
  return liveTip({
    blocks: executionBlocks.value,
    effort,
    resting: isTimerActive.value,
    lastSet: lastSet.value,
    goal: effort && coach.context.value ? cardioGoal(coach.context.value, effort.exercise_name) : null
  })
})

// Suggestion de charge calculée par le moteur de règles (double progression), sans IA
const fetchSingleAiSuggestion = async (item) => {
  item.isLoadingAi = true

  try {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return

    const fourWeeksAgo = new Date()
    fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28)

    // Historique de CET exercice sur les 4 dernières semaines
    const { data: historyData, error } = await supabase
      .from('workout_set_logs')
      .select('weight, reps, set_number, created_at')
      .eq('user_id', user.id)
      .eq('exercise_name', item.exercise_name)
      .eq('is_cardio', false)
      .gte('created_at', fourWeeksAgo.toISOString())
      .order('created_at', { ascending: true })

    if (error) throw error

    item.aiRecommendation = suggestProgression({
      exerciseName: item.exercise_name,
      history: historyData || [],
      targetReps: item.targetReps,
      currentWeight: item.setsList[0]?.weight,
      maxWeight: item.maxWeight,
      caution: item.caution
    })
    item.showAiSuggestion = true
  } catch (err) {
    console.error("Erreur suggestion du coach :", err)
  } finally {
    item.isLoadingAi = false
  }
}

// Charge les explications dès l'ouverture, pour qu'elles s'ouvrent même si le réseau coupe ensuite
const preloadGuides = async () => {
  try {
    const { fetchGuides } = await import('../lib/exerciseGuides')
    await fetchGuides(executionBlocks.value.flatMap(block => block.exercises.map(ex => ex.exercise_name)))
  } catch (err) {
    console.warn('Explications non chargées', err) // réessayé à l'ouverture d'une explication
  }
}

const openExecutionModal = async (scheduledId) => {
  activeScheduledId.value = scheduledId
  isExecutionModalOpen.value = true
  loadingModal.value = true
  executionBlocks.value = []
  activeWorkoutIdCache.value = null
  isCoachInSession.value = false
  isUncheckedOpen.value = false
  guideOpenFor.value = null
  lastSet.value = null

  try {
    const { data: { user } } = await supabase.auth.getUser()

    const { data: scheduledData, error: schedError } = await supabase
      .from('scheduled_workouts')
      .select('workout_id, workouts(training_location, programs(questionnaire))')
      .eq('id', scheduledId)
      .single()

    if (schedError) throw schedError

    if (scheduledData) {
      activeWorkoutIdCache.value = scheduledData.workout_id

      const { data: existingLogs } = await supabase
        .from('workout_set_logs')
        .select('*')
        .eq('scheduled_workout_id', scheduledId)

      // Si la séance a déjà été validée/enregistrée pour cette occurrence exacte, on recharge ses propres logs
      if (existingLogs && existingLogs.length > 0) {
        const map = {}
        existingLogs.forEach(log => {
          // Chaque étape de cardio garde sa propre ligne, même si le nom se répète (fractionné)
          const key = log.is_cardio ? log.id : log.exercise_name
          if (!map[key]) {
            map[key] = {
              exercise_name: log.exercise_name,
              defaultRest: log.is_cardio ? 0 : 90,
              is_cardio: log.is_cardio || false,
              duration_minutes: log.duration_minutes || 0,
              distance_km: log.distance_km || 0,
              distance_km_target: log.distance_km || 0,
              gpsActivity: detectGpsActivity(log.exercise_name),
              enableGps: Boolean(log.gps_path?.length) || shouldTrackGps(log),
              gpsPath: log.gps_path ? markRaw(log.gps_path) : null,
              currentSpeed: 0,
              maxSpeed: log.max_speed || 0,
              avgSpeed: Number(log.avg_speed) || 0,
              avgPace: log.avg_pace || '--',
              setsList: [],
              completed: true
            }
          }
          if (!log.is_cardio && (log.weight > 0 || log.set_number > 0)) {
            map[key].setsList.push({
              weight: log.weight > 0 ? log.weight : null,
              reps: log.reps,
              completed: true
            })
          }
        })
        
        executionBlocks.value = Object.values(map).map(ex => ({
          isSupersetGroup: false,
          exercises: [ex]
        }))
      } else {
        // Sinon, c'est une nouvelle exécution : on va chercher les exercices du modèle
        const { data: exercisesData, error: exError } = await supabase
          .from('workout_exercises')
          .select('*')
          .eq('workout_id', scheduledData.workout_id)

        if (exError) throw exError

        if (exercisesData) {
          let lastLogsMap = {}
          let historyByEx = {}
          const exerciseNames = exercisesData.filter(ex => !ex.is_cardio && !(ex.duration_minutes > 0)).map(ex => ex.exercise_name)

          if (exerciseNames.length > 0 && user) {
            const fourWeeksAgo = new Date()
            fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28)

            const { data: historyData } = await supabase
              .from('workout_set_logs')
              .select('weight, reps, set_number, created_at, exercise_name')
              .eq('user_id', user.id)
              .in('exercise_name', exerciseNames)
              .eq('is_cardio', false)
              .gte('created_at', fourWeeksAgo.toISOString())
              .order('created_at', { ascending: true })

            if (historyData && historyData.length > 0) {
              const groupedByEx = {}
              historyData.forEach(log => {
                if (!groupedByEx[log.exercise_name]) {
                  groupedByEx[log.exercise_name] = []
                }
                groupedByEx[log.exercise_name].push(log)
              })

              historyByEx = groupedByEx
              Object.keys(groupedByEx).forEach(exName => {
                const logs = groupedByEx[exName]
                const maxDate = logs.reduce((latest, l) => l.created_at > latest ? l.created_at : latest, logs[0].created_at)
                const lastSessionLogs = logs.filter(l => l.created_at === maxDate)
                lastLogsMap[exName] = lastSessionLogs.sort((a, b) => a.set_number - b.set_number)
              })
            }
          }

          const loads = user
            ? await fetchLoads({
                userId: user.id,
                exercises: exercisesData.filter(ex => exerciseNames.includes(ex.exercise_name)),
                location: scheduledData.workouts?.training_location,
                activity: scheduledData.workouts?.programs?.questionnaire?.activity
              })
            : {}

          const parsedExercises = exercisesData.map((ex) => {
            // Charge max disponible à la maison : plafonne la suggestion et les séries préremplies
            const maxWeight = loads[ex.exercise_name]?.max ?? null
            const caution = loads[ex.exercise_name]?.caution ?? null
            const capWeight = (kg) => {
              if (!(kg > 0)) return null
              return maxWeight === null ? Number(kg) : Math.min(Number(kg), maxWeight)
            }
            const isCardio = Boolean(ex.is_cardio || (ex.duration_minutes !== null && ex.duration_minutes > 0))
            let setsArray = []
            let aiRecommendation = null
            let startingNote = ''

            if (!isCardio) {
              const cleanExName = ex.exercise_name ? ex.exercise_name.trim().toLowerCase() : ""
              const matchedLastLogKey = Object.keys(lastLogsMap).find(
                k => k.trim().toLowerCase() === cleanExName
              )

              if (matchedLastLogKey && lastLogsMap[matchedLastLogKey].length > 0) {
                const lastSets = lastLogsMap[matchedLastLogKey]
                
                aiRecommendation = suggestProgression({
                  exerciseName: ex.exercise_name,
                  history: historyByEx[matchedLastLogKey] || lastSets,
                  targetReps: ex.reps,
                  currentWeight: ex.weight,
                  maxWeight,
                  caution
                })

                lastSets.forEach(s => {
                  setsArray.push({
                    weight: capWeight(s.weight),
                    reps: Number(s.reps) || (ex.reps || 10),
                    completed: false
                  })
                })
                // La dernière fois, des séries ont pu être laissées de côté : on garde le nombre prévu
                while (setsArray.length < Number(ex.sets)) setsArray.push({ ...setsArray[setsArray.length - 1] })
              } else {
                if (ex.weight > 0) {
                  aiRecommendation = {
                    weight: capWeight(ex.weight),
                    reps: ex.reps || 10,
                    text: `Objectif de base : ${capWeight(ex.weight)} kg x ${ex.reps || 10} reps`
                  }
                }

                // Ni historique ni poids programmé : poids de départ estimé, à ajuster
                const start = ex.weight > 0 ? null : loads[ex.exercise_name]?.start
                if (start) {
                  startingNote = `Poids de départ estimé : ${start.weight} kg${start.unit}. Ajuste-le pour garder 2 répétitions en réserve.`
                }

                const totalSets = (ex.sets !== null && ex.sets !== undefined) ? Number(ex.sets) : 3
                for (let i = 0; i < totalSets; i++) {
                  setsArray.push({
                    weight: start ? start.weight : capWeight(ex.weight),
                    reps: ex.reps || 10,
                    completed: false
                  })
                }
              }
            } else {
              setsArray = []
            }

            const initialDistance = ex.distance_km ? Number(ex.distance_km) : 0

            return {
              exercise_name: ex.exercise_name,
              targetReps: ex.reps || 10,
              maxWeight,
              caution,
              startingNote,
              // 0 signifie « pas de repos » (étapes de cardio, étirements)
              defaultRest: ex.rest_seconds == null ? (isCardio ? 0 : 90) : Number(ex.rest_seconds),
              is_cardio: isCardio,
              duration_minutes: ex.duration_minutes ? Number(ex.duration_minutes) : 0,
              distance_km: initialDistance,
              distance_km_target: initialDistance,
              gpsActivity: detectGpsActivity(ex.exercise_name),
              enableGps: shouldTrackGps(ex),
              gpsPath: null,
              currentSpeed: 0,
              maxSpeed: 0,
              avgSpeed: 0,
              avgPace: '--',
              is_superset: Boolean(ex.is_superset),
              setsList: setsArray,
              aiRecommendation: aiRecommendation,
              // Stagnation, recul ou objectif atteint : le coach le dit sans attendre qu'on lui demande
              showAiSuggestion: isSpontaneous(aiRecommendation),
              isLoadingAi: false,
              completed: false
            }
          })

          let blocks = []
          let currentBlock = null

          parsedExercises.forEach((ex, idx) => {
            if (idx === 0 || !ex.is_superset) {
              if (currentBlock) blocks.push(currentBlock)
              currentBlock = {
                isSupersetGroup: false,
                exercises: [ex]
              }
            } else {
              if (currentBlock) {
                currentBlock.isSupersetGroup = true
                currentBlock.exercises.push(ex)
              } else {
                currentBlock = {
                  isSupersetGroup: false,
                  exercises: [ex]
                }
              }
            }
          })
          if (currentBlock) blocks.push(currentBlock)

          executionBlocks.value = blocks
        }
      }
    }
  } catch (err) {
    console.error("Erreur critique :", err)
  } finally {
    loadingModal.value = false
  }
  preloadGuides()
}

const applyAiSuggestion = (item) => {
  if (!item.aiRecommendation) return
  item.setsList.forEach(set => {
    // Un poids à 0 signifie « pas de charge à imposer » (première fois, poids du corps)
    if (item.aiRecommendation.weight > 0) set.weight = item.aiRecommendation.weight
    set.reps = item.aiRecommendation.reps
  })
  item.showAiSuggestion = false
}

const dismissAiSuggestion = (item) => {
  item.showAiSuggestion = false
}

const completeSet = (block, exercise, set) => {
  set.completed = !set.completed
  if (set.completed) {
    lastSet.value = { exercise, set }
    const exerciseIndex = block.exercises.indexOf(exercise)
    const isLastExerciseInBlock = exerciseIndex === block.exercises.length - 1
    if (isLastExerciseInBlock && !chain.value) {
      const rest = exercise.defaultRest === '' ? 90 : Number(exercise.defaultRest)
      if (rest > 0) startRestTimer(rest)
    }
  }
}

const addSet = (exercise) => {
  const last = exercise.setsList[exercise.setsList.length - 1]
  exercise.setsList.push({
    weight: last ? last.weight : null,
    reps: last ? last.reps : 10,
    completed: false
  })
}

const isUncheckedOpen = ref(false)

// Un effort interrompu avant la fin a quand même été mesuré : il compte comme fait
const isCardioDone = (item) => item.completed || item.measuredMinutes != null || item.gpsPath?.length > 0

const requestFinish = () => {
  if (sessionProgress.value.done < sessionProgress.value.total) isUncheckedOpen.value = true
  else finishWorkout(true)
}

// `includeUnchecked` : enregistre aussi ce qui n'est pas coché, à la demande de l'utilisateur
const finishWorkout = async (includeUnchecked) => {
  isUncheckedOpen.value = false
  stopChain()
  stopGps()
  alerts.close()

  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const { data: previousLogs, error: previousError } = await supabase
    .from('workout_set_logs')
    .select('id, created_at')
    .eq('scheduled_workout_id', activeScheduledId.value)

  if (previousError) {
    alert("Erreur lors de l'enregistrement : " + previousError.message)
    return
  }

  // Corriger une ancienne séance ne change pas sa date : l'historique resterait faux
  const madeAt = previousLogs[0] ? { created_at: previousLogs[0].created_at } : {}
  let logsToInsert = []
  executionBlocks.value.forEach(block => {
    block.exercises.forEach(item => {
      if (!item.is_cardio && item.setsList.length > 0) {
        item.setsList.forEach((s, index) => {
          if (!s.completed && !includeUnchecked) return
          logsToInsert.push({
            ...madeAt,
            user_id: user.id,
            scheduled_workout_id: activeScheduledId.value,
            exercise_name: item.exercise_name,
            set_number: index + 1,
            reps: s.reps,
            weight: s.weight || 0,
            is_cardio: false,
            duration_minutes: null,
            distance_km: null,
            gps_path: null
          })
        })
      } else if (item.is_cardio && (includeUnchecked || isCardioDone(item))) {
        const finalDist = Number(item.distance_km) || 0
        const finalDuration = Number(item.duration_minutes) || 0

        logsToInsert.push({
          ...madeAt,
          user_id: user.id,
          scheduled_workout_id: activeScheduledId.value,
          exercise_name: item.exercise_name,
          set_number: 1,
          reps: 0,
          weight: 0,
          is_cardio: true,
          duration_minutes: finalDuration,
          distance_km: finalDist,
          gps_path: item.gpsPath?.length > 0 ? item.gpsPath : null,
          avg_speed: averageSpeed(finalDuration, finalDist),
          max_speed: item.maxSpeed || 0,
          avg_pace: formatPace(finalDuration, finalDist)
        })
      }
    })
  })

  const { error: insertError } = logsToInsert.length > 0
    ? await supabase.from('workout_set_logs').insert(logsToInsert)
    : {}

  if (insertError) {
    alert("Erreur lors de l'enregistrement : " + insertError.message)
    return
  }

  // Les anciens résultats ne sont effacés qu'une fois les nouveaux enregistrés
  if (previousLogs.length > 0) {
    const { error: deleteError } = await supabase
      .from('workout_set_logs')
      .delete()
      .in('id', previousLogs.map(log => log.id))

    if (deleteError) {
      alert("Les anciens résultats n'ont pas pu être remplacés : " + deleteError.message)
      return
    }
  }

  const { error: updateError } = await supabase
    .from('scheduled_workouts')
    .update({ status: 'completed' })
    .eq('id', activeScheduledId.value)

  if (!updateError) {
    isExecutionModalOpen.value = false
    fetchDashboardData()
    syncAppReminders()
    // Bilan seulement à la première validation, pas quand on corrige une ancienne séance
    if (previousLogs.length === 0) coach.showReview(activeScheduledId.value)
    else coach.refresh()
  }
}

const confirmDeletion = (workout) => {
  workoutToDelete.value = workout
  isDeleteModalOpen.value = true
}

const deleteWorkout = async (deleteAllFuture) => {
  if (!workoutToDelete.value) return
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  let query = supabase.from('scheduled_workouts').delete().eq('user_id', user.id)

  if (deleteAllFuture) {
    query = query
      .eq('workout_id', workoutToDelete.value.workout_id)
      .gte('scheduled_date', workoutToDelete.value.scheduled_date)
      // Les séances réalisées portent les progrès : on n'y touche pas
      .or('status.is.null,status.neq.completed')
  } else {
    query = query.eq('id', workoutToDelete.value.id)
  }

  const { error } = await query

  if (error) {
    alert("Erreur lors de la suppression : " + error.message)
  } else {
    isDeleteModalOpen.value = false
    workoutToDelete.value = null
    fetchDashboardData()
    syncAppReminders()
  }
}

onMounted(() => {
  fetchDashboardData()
})

onUnmounted(() => {
  stopChain()
  stopGps()
  stopAlarm()
  alerts.close({ dispose: true })
})
</script>