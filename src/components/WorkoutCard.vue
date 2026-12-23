<template>
  <div class="bg-white p-5 rounded-2xl border border-gray-200 flex flex-col justify-between shadow-sm hover:border-indigo-300 hover:shadow-md transition group">
    <div class="mb-4">
      <h4 class="font-bold text-base lg:text-lg text-gray-800 group-hover:text-indigo-600 transition">{{ workout.title }}</h4>
      <p class="text-xs text-gray-400 mt-1">Modèle d'entraînement prêt à être planifié</p>
    </div>

    <div class="flex items-center gap-2 justify-end pt-3 border-t border-gray-100 flex-wrap">
      <router-link 
        :to="`/workout?id=${workout.id}`" 
        class="bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold px-3.5 py-2 rounded-xl text-xs transition border border-gray-200 active:scale-95"
      >
        ✏️ Modifier
      </router-link>
      <button 
        @click="$emit('delete', workout)" 
        class="bg-red-50 hover:bg-red-100 text-red-600 font-bold px-3.5 py-2 rounded-xl text-xs transition border border-red-200 active:scale-95"
      >
        🗑️ Supprimer
      </button>
      <button 
        @click="$emit('schedule', workout.id)" 
        class="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-4 py-2 rounded-xl text-xs transition border border-indigo-200 active:scale-95"
      >
        📅 Planifier
      </button>
    </div>
  </div>
</template>

<script setup>
defineProps({
  workout: { type: Object, required: true }
})

defineEmits(['delete', 'schedule'])
</script>
