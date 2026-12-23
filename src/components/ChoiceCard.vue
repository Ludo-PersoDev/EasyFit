<template>
  <label
    class="flex items-center gap-3 min-h-[56px] px-4 py-3 rounded-2xl cursor-pointer transition focus-within:ring-4 focus-within:ring-brand-light/50"
    :class="checked ? 'bg-brand text-white' : 'bg-brand-soft hover:bg-brand-muted text-ink'"
  >
    <input :type="type" :name="name" :checked="checked" class="sr-only" @change="$emit('select')" />
    <span class="flex-1 min-w-0">
      <span class="block font-semibold leading-snug">{{ label }}</span>
      <span v-if="desc" class="block text-sm" :class="checked ? 'text-brand-muted' : 'text-ink-soft'">{{ desc }}</span>
    </span>
    <span
      class="w-6 h-6 shrink-0 flex items-center justify-center"
      :class="[type === 'radio' ? 'rounded-full' : 'rounded-lg', checked ? 'bg-mint text-ink' : 'bg-white']"
      aria-hidden="true"
    >
      <AppIcon v-if="checked" name="check" class="!w-4 !h-4" stroke-width="3.5" />
    </span>
  </label>
</template>

<script setup>
import AppIcon from './AppIcon.vue'

defineProps({
  type: { type: String, default: 'radio' },
  name: { type: String, required: true },
  label: { type: String, required: true },
  desc: { type: String, default: '' },
  checked: { type: Boolean, default: false }
})

defineEmits(['select'])
</script>
