// Dates du planning, au format AAAA-MM-JJ. Jours : 1 = lundi ... 7 = dimanche.

export const WEEK_DAYS = [
  { id: 1, label: 'Lundi' },
  { id: 2, label: 'Mardi' },
  { id: 3, label: 'Mercredi' },
  { id: 4, label: 'Jeudi' },
  { id: 5, label: 'Vendredi' },
  { id: 6, label: 'Samedi' },
  { id: 7, label: 'Dimanche' },
]

export function localToday() {
  const now = new Date()
  return new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
}

/** Dates des jours choisis pendant `weeks` semaines à partir de `startDate`, dans l'ordre. */
export function recurringDates(days, startDate, weeks) {
  const dates = []
  const date = new Date(`${startDate}T00:00:00Z`)
  for (let i = 0; i < weeks * 7; i++) {
    if (days.includes(date.getUTCDay() || 7)) dates.push(date.toISOString().slice(0, 10))
    date.setUTCDate(date.getUTCDate() + 1)
  }
  return dates
}

/** Une date tous les `interval` jours pendant `weeks` semaines à partir de `startDate`. */
export function intervalDates(interval, startDate, weeks) {
  const dates = []
  for (let i = 0; i < weeks * 7; i += interval) dates.push(addDays(startDate, i))
  return dates
}

export function addDays(dateStr, count) {
  const date = new Date(`${dateStr}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

export function daysBetween(from, to) {
  return Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / 86400000)
}

// 1 = lundi ... 7 = dimanche
export function weekDayOf(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay() || 7
}

export function formatDay(dateStr) {
  return new Date(`${dateStr}T00:00:00Z`).toLocaleDateString('fr-FR', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  })
}

/**
 * Plus petit motif d'écarts (en jours) qui se répète dans des dates triées :
 * lundi/mercredi/vendredi donne [2, 2, 3], un jour sur deux donne [2].
 */
export function gapPattern(dates) {
  const gaps = dates.slice(1).map((date, i) => daysBetween(dates[i], date))
  let size = 1
  while (size < gaps.length && gaps.some((gap, i) => i >= size && gap !== gaps[i - size])) size++
  const pattern = gaps.slice(-size)
  // Une seule date, ou plusieurs séances le même jour : on répète chaque semaine
  return pattern.some((gap) => gap > 0) ? pattern : [7]
}

/**
 * Reprend les séances non faites dans l'ordre, sans en sauter : elles occupent les
 * dates déjà prévues à partir d'aujourd'hui, puis le même rythme se prolonge.
 * `pending` : séances non faites ; `allDates` : toutes les dates du programme.
 * Renvoie seulement les séances dont la date ou l'heure change.
 */
export function resumeFrom(today, pending, allDates) {
  const ordered = [...pending].sort(byDate)
  const pattern = gapPattern([...allDates].sort())
  const slots = ordered
    .filter((item) => item.scheduled_date >= today)
    .map((item) => ({ date: item.scheduled_date, time: item.scheduled_time }))

  let date = [...allDates].sort().at(-1)
  for (let i = 0; slots.length < ordered.length; i++) {
    date = addDays(date, pattern[i % pattern.length])
    if (date >= today) slots.push({ date, time: undefined })
  }

  return ordered
    .map((item, i) => ({
      ...item,
      scheduled_date: slots[i].date,
      scheduled_time: slots[i].time === undefined ? item.scheduled_time : slots[i].time,
    }))
    .filter((item, i) =>
      item.scheduled_date !== ordered[i].scheduled_date || item.scheduled_time !== ordered[i].scheduled_time)
}

export function byDate(a, b) {
  return a.scheduled_date.localeCompare(b.scheduled_date)
    || (a.scheduled_time || '').localeCompare(b.scheduled_time || '')
}
