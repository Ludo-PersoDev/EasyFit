<template>
  <div role="alert" class="flex items-center gap-4 p-4 pl-6 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-mint text-ink">
    <div class="flex-1 min-w-0">
      <p class="text-lg font-semibold leading-tight">{{ message }}</p>
      <p>{{ hint }}</p>
    </div>
    <button @click="$emit('stop')" class="btn bg-ink text-white">Arrêter</button>
  </div>
</template>

<script setup>
defineProps({
  message: { type: String, required: true },
  hint: { type: String, default: '' }
})

defineEmits(['stop'])
</script>
