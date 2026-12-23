<template>
  <div class="space-y-4">
    <p v-if="failed" role="alert" class="p-4 rounded-3xl bg-red-50 text-red-700">
      Impossible de lire ton profil et ton historique. Vérifie ta connexion.
      <button @click="refresh" class="block mt-2 font-semibold underline min-h-[44px]">Réessayer</button>
    </p>
    <p v-else-if="!context" class="py-10 text-center text-ink-soft">Je regarde ton historique...</p>

    <template v-else>
      <p v-if="offline" class="px-4 py-2 rounded-2xl bg-amber-100 text-amber-800">Hors ligne : je réponds avec tes dernières données enregistrées ici.</p>

      <div v-for="(message, index) in messages" :key="index" :ref="(el) => (rows[index] = el)" class="scroll-mt-4">
        <p v-if="message.question" class="w-fit max-w-[85%] ml-auto px-4 py-3 rounded-3xl rounded-br-lg bg-brand text-white font-medium break-words">{{ keepTogether(message.question) }}</p>

        <div v-else class="p-4 rounded-3xl rounded-tl-lg bg-brand-soft space-y-3 break-words">
          <template v-for="(block, i) in message.blocks" :key="i">
            <div v-if="block.type === 'list'">
              <h4 class="font-semibold first-letter:uppercase">{{ keepTogether(block.title) }}</h4>
              <p v-if="block.items.length === 1">{{ keepTogether(block.items[0]) }}</p>
              <ul v-else class="mt-1 pl-5 space-y-1 list-disc marker:text-brand">
                <li v-for="item in block.items" :key="item">{{ keepTogether(item) }}</li>
              </ul>
            </div>
            <p v-else-if="block.type === 'warning'" class="p-3 rounded-2xl bg-white"><span class="font-semibold">Attention :</span> {{ keepTogether(block.text) }}</p>
            <p v-else>{{ keepTogether(block.text) }}</p>
          </template>
          <button v-if="message.exercise" @click="guideOf = message.exercise" class="btn bg-white hover:bg-brand-muted text-brand">
            <AppIcon name="info" />
            Voir le mouvement
          </button>
          <router-link v-if="message.link" :to="message.link.to" @click="emit('leave')" class="btn bg-white hover:bg-brand-muted text-brand">{{ message.link.label }}</router-link>
        </div>
      </div>

      <!-- Exercice demandé par la question -->
      <section v-if="pending" class="space-y-3">
        <p class="font-semibold">Quel exercice ?</p>
        <CoachExercisePicker :own="own" :catalog="catalogNames" @select="(name) => reply({ ...pending, exercise: name })" />
        <button @click="pending = null" class="btn-soft w-full">Choisir une autre question</button>
      </section>

      <section v-else class="space-y-2">
        <template v-if="next.length > 0 && !showAll">
          <button v-for="question in next" :key="question.id + question.label" @click="ask(question)" class="btn-soft w-full !justify-start text-left py-2">{{ keepTogether(question.label) }}</button>
          <button @click="showAll = true" class="w-full min-h-[44px] font-semibold text-brand hover:underline">Toutes les questions</button>
        </template>

        <template v-else>
          <details v-for="topic in TOPICS" :key="topic.label" class="topic rounded-3xl border-2 border-brand-soft">
            <summary class="flex items-center gap-2 min-h-[52px] pl-4 pr-3 cursor-pointer list-none rounded-3xl">
              <span class="flex-1 font-semibold">{{ keepTogether(topic.label) }}</span>
              <AppIcon name="chevron" class="chevron text-brand transition-transform" />
            </summary>
            <div class="px-3 pb-3 space-y-2">
              <button v-for="question in topic.questions" :key="question.id" @click="ask(question)" class="btn-soft w-full !justify-start text-left py-2">{{ keepTogether(question.label) }}</button>
            </div>
          </details>
        </template>
      </section>
    </template>

    <SessionGuide v-if="guideOf" :title="guideOf" :exercises="[{ exercise_name: guideOf }]" @close="guideOf = null" />
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import CoachExercisePicker from './CoachExercisePicker.vue'
import SessionGuide from './SessionGuide.vue'
import { TOPICS, answer, asksExercise, greeting, ownExercises } from '../lib/coach/questions'
import { keepTogether } from '../lib/typography'
import { useCoach } from '../lib/useCoach'

const emit = defineEmits(['leave'])

const { context, offline, failed, review, refresh } = useCoach()

const messages = ref([])
const next = ref([])
const pending = ref(null)
const showAll = ref(false)
const guideOf = ref(null)
const rows = []

const own = computed(() => ownExercises(context.value))
const catalogNames = computed(() => context.value.catalog.map((ex) => ex.name))

watch(
  context,
  (ctx) => {
    if (ctx && messages.value.length === 0) messages.value = [review.value || greeting(ctx)]
  },
  { immediate: true },
)

const ask = (question) => {
  if (asksExercise(context.value, question)) pending.value = question
  else reply(question)
}

const reply = async (question) => {
  const { next: suggestions, ...message } = answer(context.value, question)
  const asked = messages.value.length
  messages.value.push(
    { question: question.exercise ? `${question.label} ${question.exercise}` : question.label },
    { ...message, exercise: question.exercise },
  )
  next.value = suggestions
  pending.value = null
  showAll.value = false
  await nextTick()
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  rows[asked]?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
}
</script>

<style scoped>
.topic summary::-webkit-details-marker {
  display: none;
}

.topic[open] .chevron {
  transform: rotate(180deg);
}
</style>
