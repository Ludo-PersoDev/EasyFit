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
