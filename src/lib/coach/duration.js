// Durée réelle estimée d'une séance, repos compris.
//
// Mêmes règles que l'écran d'exécution : un repos suit chaque série ; en super-set,
// les exercices s'enchaînent et seul le dernier est suivi d'un repos.

const SECONDS_PER_REP = 3
const SETUP_SECONDS = 45 // installation et choix de la charge, une fois par exercice
const TRANSITION_SECONDS = 10 // passage d'un exercice à l'autre dans un super-set

export function lineSeconds(line, { inSuperset = false } = {}) {
  const rest = Number(line.rest_seconds) || 0
  if (line.is_cardio) return (Number(line.duration_minutes) || 0) * 60 + rest
  const set = line.reps * SECONDS_PER_REP + rest + (inSuperset ? TRANSITION_SECONDS : 0)
  return line.sets * set + (inSuperset ? 0 : SETUP_SECONDS)
}

export function estimateSeconds(lines) {
  return lines.reduce((total, line, i) => {
    const inSuperset = Boolean(line.is_superset || lines[i + 1]?.is_superset)
    return total + lineSeconds(line, { inSuperset })
  }, 0)
}

export const estimateMinutes = (lines) => estimateSeconds(lines) / 60
