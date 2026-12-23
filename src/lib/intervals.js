// Enchaînement automatique des étapes d'une séance de fractionné.

const INTERVAL_NAME = /fractionn|interval|r[ée]cup/i

/**
 * Suite d'exercices de cardio consécutifs qui contient `exercise`, sous la
 * forme [{ block, exercise }]. Vide si cette suite n'est pas du fractionné.
 */
export function intervalSteps(blocks, exercise) {
  const all = blocks.flatMap((block) => block.exercises.map((ex) => ({ block, exercise: ex })))
  const index = all.findIndex((step) => step.exercise === exercise)
  if (index === -1 || !exercise.is_cardio) return []

  let start = index
  while (start > 0 && all[start - 1].exercise.is_cardio) start--
  let end = index + 1
  while (end < all.length && all[end].exercise.is_cardio) end++

  const steps = all.slice(start, end)
  const isInterval = steps.some((step) => INTERVAL_NAME.test(step.exercise.exercise_name))
  return isInterval && steps.length > 1 ? steps : []
}
