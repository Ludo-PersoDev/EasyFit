// État du coach, partagé entre le visage flottant et la séance en cours.
import { computed, ref, shallowRef } from 'vue'
import { loadCoachContext } from './coach/coachContext'
import { beforeSession, sessionReview } from './coach/questions'

const SEEN_KEY = 'easyfit-coach-seen' // dernier conseil masqué ou lu

const context = shallowRef(null)
const offline = ref(false)
const failed = ref(false)
const isOpen = ref(false)
const review = shallowRef(null) // bilan à montrer à la prochaine ouverture

// Le dernier appel l'emporte : un chargement lent n'écrase pas un plus récent.
let lastLoad = 0
async function refresh() {
  const id = ++lastLoad
  try {
    const result = await loadCoachContext()
    if (id !== lastLoad) return
    context.value = result.context
    offline.value = result.offline
    failed.value = false
  } catch (err) {
    if (id !== lastLoad) return
    console.error('Coach :', err)
    failed.value = !context.value
  }
}

/** Après l'enregistrement d'une séance : le coach ouvre de lui-même son bilan. */
async function showReview(scheduledId) {
  await refresh()
  if (!context.value || offline.value) return
  review.value = sessionReview(context.value, scheduledId)
  if (review.value) isOpen.value = true
}

function readSeen() {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

// Conseil de l'accueil, montré une seule fois
const seen = ref(readSeen())
const tip = computed(() => {
  const message = context.value && beforeSession(context.value)
  return message && message.text !== seen.value ? message : null
})

function dismissTip() {
  if (!tip.value) return
  seen.value = tip.value.text
  try {
    localStorage.setItem(SEEN_KEY, seen.value)
  } catch {
    // Stockage bloqué : le conseil reviendra à la prochaine ouverture.
  }
}

function open() {
  dismissTip()
  isOpen.value = true
}

function close() {
  isOpen.value = false
  review.value = null
}

export function useCoach() {
  return { context, offline, failed, isOpen, review, tip, dismissTip, refresh, showReview, open, close }
}
