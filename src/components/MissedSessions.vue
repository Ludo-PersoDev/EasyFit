<template>
  <section class="p-5 rounded-3xl bg-ink text-white">
    <h2 class="text-lg font-semibold">{{ missed.length > 1 ? `${missed.length} séances manquées` : '1 séance manquée' }}</h2>
    <p>{{ confirming ? 'Les retirer du planning ? Le reste ne change pas.' : `${title}. ${resumeText}` }}</p>
    <p v-if="errorMsg" role="alert" class="mt-3 p-3 bg-red-50 text-red-700 rounded-2xl">{{ errorMsg }}</p>
    <div class="flex flex-wrap gap-2 mt-4">
      <template v-if="confirming">
        <button @click="run(() => removePending(missed))" :disabled="saving" class="btn-danger">Retirer</button>
        <button @click="confirming = false" :disabled="saving" class="btn hover:bg-white/15">Annuler</button>
      </template>
      <template v-else>
        <button @click="resume" :disabled="saving" class="btn-mint">{{ saving ? 'Enregistrement...' : "Reprendre où j'en étais" }}</button>
        <button @click="confirming = true" :disabled="saving" class="btn hover:bg-white/15">Ne pas les rattraper</button>
      </template>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { supabase } from '../lib/supabase'
import { moveSessions, removable, removePending } from '../lib/planning'
import { byDate, formatDay, localToday, resumeFrom } from '../lib/schedule'

const props = defineProps({
  title: { type: String, required: true },
  // Toutes les séances planifiées du même programme, réalisées ou non
  sessions: { type: Array, required: true }
})
const emit = defineEmits(['saved'])

const saving = ref(false)
const confirming = ref(false)
const errorMsg = ref('')

const pending = computed(() => removable(props.sessions).sort(byDate))
const missed = computed(() => pending.value.filter((s) => s.scheduled_date < localToday()))
const moves = computed(() => resumeFrom(localToday(), pending.value, props.sessions.map((s) => s.scheduled_date)))

// La première séance manquée change toujours de date
const resumeText = computed(() => {
  const first = formatDay(moves.value[0].scheduled_date)
  return pending.value.length > 1
    ? `Tu peux reprendre ${first} : les séances suivantes glissent, au même rythme.`
    : `Tu peux la reprendre ${first}.`
})

const run = async (action) => {
  errorMsg.value = ''
  saving.value = true
  try {
    await action()
    emit('saved')
  } catch (err) {
    errorMsg.value = `Le planning n'a pas changé : ${err.message}`
  } finally {
    saving.value = false
    confirming.value = false
  }
}

const resume = () => run(async () => {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('reconnecte-toi puis réessaie.')
  await moveSessions(user.id, moves.value)
})
</script>
