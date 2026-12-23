<template>
  <div class="space-y-3">
    <p v-if="items.length === 0" class="p-5 rounded-2xl bg-brand-soft text-ink-soft text-center">
      Aucune contrainte signalée.
    </p>

    <div v-for="(item, index) in items" :key="index" class="p-4 rounded-3xl bg-brand-soft space-y-4">
      <div class="flex items-center justify-between">
        <p class="text-lg font-semibold">Contrainte {{ index + 1 }}</p>
        <button type="button" @click="removeInjury(index)" :aria-label="`Supprimer la contrainte ${index + 1}`" title="Supprimer" class="btn-icon text-brand hover:bg-brand-muted">
          <AppIcon name="trash" />
        </button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label :for="`injury-category-${index}`" class="label">Type</label>
          <select :id="`injury-category-${index}`" v-model="item.category" @change="onCategoryChange(item)" class="field !bg-white">
            <option value="INJURY">Blessure / Lésion</option>
            <option value="PAIN">Douleur / Gêne</option>
            <option value="MEDICAL">Condition médicale</option>
          </select>
        </div>
        <div>
          <label :for="`injury-zone-${index}`" class="label">Zone</label>
          <select :id="`injury-zone-${index}`" v-model="item.zone" class="field !bg-white">
            <option disabled value="">Zone</option>
            <option v-for="z in zoneOptions" :key="z.value" :value="z.value">{{ z.label }}</option>
          </select>
        </div>
        <div>
          <label :for="`injury-side-${index}`" class="label">Côté</label>
          <select :id="`injury-side-${index}`" v-model="item.side" class="field !bg-white">
            <option v-for="s in sideOptions" :key="s.value" :value="s.value">{{ s.label }}</option>
          </select>
        </div>
        <div>
          <label :for="`injury-status-${index}`" class="label">Statut</label>
          <select :id="`injury-status-${index}`" v-model="item.status" class="field !bg-white">
            <option v-for="st in statusOptions" :key="st.value" :value="st.value">{{ st.label }}</option>
          </select>
        </div>
      </div>

      <div>
        <label :for="`injury-specificImpact-${index}`" class="label">Impact et consigne</label>
        <select :id="`injury-specificImpact-${index}`" v-model="item.specificImpact" class="field !bg-white">
          <template v-if="item.category === 'INJURY'">
            <option value="TENDINOPATHY">Tendinopathie (Éviter impacts et tensions excessives)</option>
            <option value="FRACTURE_REHAB">Fracture / Consolidation (Adapter charges et axes)</option>
            <option value="TEAR">Déchirure / Élongation</option>
            <option value="SPRAIN_SEQUELA">Instabilité chronique / Séquelle d'entorse</option>
          </template>
          <template v-else-if="item.category === 'PAIN'">
            <option value="CHRONIC_PAIN">Douleur chronique (Adapter l'amplitude)</option>
            <option value="STIFFNESS">Raideur structurelle (Insister sur la mobilité)</option>
            <option value="COMPENSATION">Zone de compensation biomécanique</option>
          </template>
          <template v-else>
            <option value="CHRONIC_FATIGUE">Fatigue chronique (Adapter le volume global)</option>
            <option value="MEDICAL_RESTRICTION">Restriction médicale spécifique</option>
          </template>
        </select>
      </div>
    </div>

    <button type="button" @click="addInjury" class="btn-soft w-full">
      <AppIcon name="plus" />
      Ajouter une contrainte
    </button>
  </div>
</template>

<script setup>
import AppIcon from './AppIcon.vue'

// Liste modifiée sur place : elle appartient au formulaire parent
const props = defineProps({
  items: { type: Array, required: true }
})

const zoneOptions = [
  { value: 'NECK', label: 'Cervicales / Cou' },
  { value: 'SHOULDER', label: 'Épaule' },
  { value: 'ELBOW_WRIST', label: 'Coude / Poignet / Main' },
  { value: 'LUMBAR', label: 'Lombaires / Bas du dos' },
  { value: 'HIP', label: 'Hanche / Bassin' },
  { value: 'KNEE', label: 'Genou' },
  { value: 'ANKLE_FOOT', label: 'Cheville / Pied' }
]

const sideOptions = [
  { value: 'BOTH', label: 'Global / Les deux' },
  { value: 'LEFT', label: 'Gauche' },
  { value: 'RIGHT', label: 'Droit' }
]

const statusOptions = [
  { value: 'ACTIVE', label: 'Actif (En cours)' },
  { value: 'LEGACY', label: 'Ancien (Séquelle)' }
]

const addInjury = () => {
  props.items.push({ 
    category: 'INJURY', 
    zone: 'KNEE', 
    side: 'RIGHT', 
    status: 'ACTIVE', 
    specificImpact: 'TENDINOPATHY' 
  })
}

const onCategoryChange = (item) => {
  if (item.category === 'INJURY') item.specificImpact = 'TENDINOPATHY'
  else if (item.category === 'PAIN') item.specificImpact = 'CHRONIC_PAIN'
  else item.specificImpact = 'CHRONIC_FATIGUE'
}

const removeInjury = (index) => {
  props.items.splice(index, 1)
}
</script>
