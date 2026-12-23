<template>
  <fieldset>
    <legend class="text-xl font-semibold">Charge max disponible</legend>
    <p class="mb-3 text-ink-soft">Optionnel. Le coach ne te proposera jamais plus lourd et te fera progresser autrement.</p>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div v-for="item in fields" :key="item.value">
        <label :for="`max-load-${item.value}`" class="label">{{ item.label }} ({{ item.hint }})</label>
        <input
          :id="`max-load-${item.value}`"
          v-model.number="loads[item.value]"
          type="number"
          min="0"
          step="0.5"
          inputmode="decimal"
          placeholder="Ex : 20"
          class="field"
        />
      </div>
    </div>
  </fieldset>
</template>

<script setup>
// `loads` est l'objet réactif du formulaire parent, modifié en place (comme InjuryEditor).
defineProps({
  fields: { type: Array, required: true },
  loads: { type: Object, required: true }
})
</script>
