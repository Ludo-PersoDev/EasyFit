// Résumé des exercices d'une séance, pour l'aperçu sous son nom.

const isCardio = (ex) => Boolean(ex.is_cardio || Number(ex.duration_minutes) > 0)

const formatDuration = (minutes) => {
  const total = Math.round(Number(minutes) * 60)
  const min = Math.floor(total / 60)
  const sec = total % 60
  return [min && `${min} min`, sec && `${sec} s`].filter(Boolean).join(' ')
}

const cardioAmount = (ex) =>
  [
    Number(ex.duration_minutes) > 0 && formatDuration(ex.duration_minutes),
    Number(ex.distance_km) > 0 && `${Number(ex.distance_km).toLocaleString('fr-FR')} km`,
  ].filter(Boolean).join(', ')

/**
 * Renvoie [{ name, amount }], par exemple « Squat » et « 4 × 8 ».
 * Les répétitions d'un fractionné (« Fractionné 1/8 », « 2/8 »…) tiennent sur
 * une seule ligne : « 8 × 1 min ».
 */
export function summarizeExercises(exercises) {
  const lines = []
  for (const ex of exercises) {
    if (!isCardio(ex)) {
      lines.push({ name: ex.exercise_name, amount: `${ex.sets ?? 3} × ${ex.reps || 10}` })
      continue
    }
    const name = ex.exercise_name.replace(/\s+\d+\/\d+/, '')
    const effort = cardioAmount(ex)
    const same = lines.find((line) => line.count && line.name === name && line.effort === effort)
    if (same) same.count++
    else lines.push({ name, effort, count: 1 })
  }
  return lines.map(({ name, amount, effort, count }) => ({
    name,
    amount: amount ?? (count > 1 ? `${count} ×${effort ? ` ${effort}` : ''}` : effort),
  }))
}
