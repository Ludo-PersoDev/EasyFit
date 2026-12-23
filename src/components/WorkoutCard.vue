<template>
  <article class="flex flex-col gap-4 p-4 rounded-3xl" :class="inProgram ? 'bg-white/10 text-white' : 'bg-brand-soft text-ink'">
    <div class="flex items-center gap-3">
      <span
        v-if="inProgram"
        class="w-11 h-11 shrink-0 rounded-full bg-white text-brand flex items-center justify-center text-xl font-semibold"
        aria-hidden="true"
      >{{ position }}</span>
      <h4 class="flex-1 min-w-0 text-lg font-semibold leading-tight break-words">{{ workout.title }}</h4>
      <button
        v-if="workout.workout_exercises?.length"
        type="button"
        @click="showGuide = true"
        :aria-label="`Comment faire les exercices de ${workout.title}`"
        title="Comment faire ces exercices"
        class="btn-icon -mr-2"
        :class="iconClass"
      >
        <AppIcon name="info" />
      </button>
    </div>

    <ExerciseSummary :exercises="workout.workout_exercises" />

    <div class="flex items-center gap-2 mt-auto">
      <button @click="$emit('schedule', workout.id)" class="flex-1" :class="inProgram ? 'btn bg-white hover:bg-brand-soft text-brand' : 'btn-primary'">
        <AppIcon name="calendar" class="!w-5 !h-5" />
        Planifier
      </button>
      <router-link :to="`/workout?id=${workout.id}`" :aria-label="`Modifier ${workout.title}`" title="Modifier" class="btn-icon" :class="iconClass">
        <AppIcon name="edit" />
      </router-link>
      <button @click="$emit('delete', workout)" :aria-label="`Supprimer ${workout.title}`" title="Supprimer" class="btn-icon" :class="iconClass">
        <AppIcon name="trash" />
      </button>
    </div>

    <SessionGuide v-if="showGuide" :title="workout.title" :exercises="workout.workout_exercises" @close="showGuide = false" />
  </article>
</template>

<script setup>
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import ExerciseSummary from './ExerciseSummary.vue'
import SessionGuide from './SessionGuide.vue'

const props = defineProps({
  workout: { type: Object, required: true },
  // Rang dans le programme (à partir de 1), absent pour une séance hors programme
  position: { type: Number, default: null }
})

defineEmits(['delete', 'schedule'])

const showGuide = ref(false)

const inProgram = computed(() => props.position !== null)
const iconClass = computed(() => inProgram.value ? 'hover:bg-white/15 text-white' : 'hover:bg-brand-muted text-brand')
</script>
