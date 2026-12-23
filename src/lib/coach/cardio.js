// Analyse du cardio et du fractionné, sans IA.
//
// Principe :
// - en fractionné, on cherche d'abord la régularité : si les derniers efforts faiblissent,
//   on part moins vite ; on n'accélère que quand les séances sont régulières ;
// - en endurance, on allonge avant d'accélérer, par petites étapes (environ 10 %) ;
// - après un gros progrès, on stabilise une séance ;
// - sur une zone fragile, on ne pousse jamais.

import { averageSpeed, detectGpsActivity, formatPace } from '../gps.js'
import { strip } from './equipment.js'
import { fragileFor } from './injuryAdvice.js'

const KINDS = {
  interval: { label: 'Fractionné', test: /^fractionn|\binterval/ },
  tempo: { label: 'Allure soutenue', test: /allure soutenue|\btempo\b/ },
  long: { label: 'Sortie longue', test: /sortie longue/ },
  endurance: { label: 'Endurance', test: /endurance/ },
  free: { label: 'Sortie', test: null },
}
const EASY = /^(recuperation|recup\b|echauffement|retour au calme|mise en|cardio modere)/

/** 'easy' (échauffement, récupération, retour au calme) ou une clé de KINDS. */
export function effortKind(name) {
  const text = strip(name)
  if (EASY.test(text)) return 'easy'
  return Object.keys(KINDS).find((kind) => KINDS[kind].test?.test(text)) || 'free'
}

const MAIN_ORDER = Object.keys(KINDS)

/** Type principal d'une suite d'étapes : un fractionné reste un fractionné même s'il finit en endurance. */
export function mainKind(names) {
  const kinds = names.map(effortKind)
  return MAIN_ORDER.find((kind) => kinds.includes(kind)) || null
}

export const formatSpeed = (kmh, activity) =>
  activity === 'BIKE' ? `${kmh.toFixed(1).replace('.', ',')} km/h` : `${formatPace(60, kmh)} /km`

const formatMinutes = (minutes) => `${Math.round(minutes)} min`
const formatKm = (km) => `${km.toFixed(2).replace('.', ',')} km`
const sum = (list) => list.reduce((a, b) => a + b, 0)
const mean = (list) => sum(list) / list.length

/**
 * Séances de cardio, de la plus ancienne à la plus récente. `key` relie les séances
 * comparables : même type et même activité.
 */
export function cardioSessions(logs) {
  const groups = new Map()
  for (const log of logs) {
    const id = log.scheduled_workout_id || log.created_at.slice(0, 10)
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(log)
  }
  const sessions = []
  for (const [id, lines] of groups) {
    const kind = mainKind(lines.map((l) => l.exercise_name))
    if (!kind) continue
    // Une séance libre peut mêler plusieurs activités : on suit la première.
    const all = lines.filter((l) => effortKind(l.exercise_name) === kind)
    const main = kind === 'free' ? all.filter((l) => l.exercise_name === all[0].exercise_name) : all
    const activity = detectGpsActivity(main[0].exercise_name)
    const efforts = main
      .map((l) => ({ number: effortNumber(l.exercise_name), minutes: Number(l.duration_minutes) || 0, km: Number(l.distance_km) || 0 }))
      .filter((e) => e.minutes > 0 && e.km > 0)
      .sort((a, b) => a.number - b.number)
      .map((e) => ({ ...e, speed: averageSpeed(e.minutes, e.km) }))
    const minutes = sum(main.map((l) => Number(l.duration_minutes) || 0))
    const km = sum(efforts.map((e) => e.km))
    sessions.push({
      id,
      date: lines.map((l) => l.created_at).sort()[0].slice(0, 10),
      kind,
      activity,
      key: kind === 'free' ? strip(main[0].exercise_name) : `${kind}:${activity}`,
      label: kind === 'free' ? main[0].exercise_name : `${KINDS[kind].label}${activity === 'BIKE' ? ' à vélo' : ''}`,
      efforts,
      minutes,
      km,
      speed: averageSpeed(sum(efforts.map((e) => e.minutes)), km),
    })
  }
  return sessions.sort((a, b) => a.date.localeCompare(b.date))
}

// « Fractionné 3/8 · Course » : 3
export const effortNumber = (name) => Number(/(\d+)\s*\/\s*\d+/.exec(name || '')?.[1]) || 0

/** Baisse de vitesse entre le premier et le dernier tiers des efforts (0,1 = 10 %), ou null. */
export function fade(speeds) {
  if (speeds.length < 3) return null
  const third = Math.max(1, Math.floor(speeds.length / 3))
  return 1 - mean(speeds.slice(-third)) / mean(speeds.slice(0, third))
}

export const MAX_FADE = 0.08
const SAME_SPEED = 0.02
const BIG_CHANGE = 0.05
const SPEED_STEP = 1.02
const DURATION_STEP = 1.1

const percent = (x) => `${Math.round(Math.abs(x) * 100)} %`

/**
 * Conseil pour la prochaine séance du même type.
 * @param {Array} sessions séances comparables (même `key`), dans l'ordre
 * @returns {{kind: 'protect'|'no_gps'|'steady'|'up'|'stabilize'|'hold'|'keep', text: string, targetSpeed: number|null}}
 */
export function cardioAdvice(sessions, profile) {
  const last = sessions.at(-1)
  const speedOf = (kmh) => formatSpeed(kmh, last.activity)
  const target = last.speed || null
  const caution = fragileFor(profile, last.activity === 'FOOT' ? ['KNEE', 'ANKLE_FOOT'] : [])
  if (caution) {
    return {
      kind: 'protect',
      targetSpeed: null,
      text: `N'accélère pas et n'allonge pas pour l'instant : ${caution}. Reste sur un effort facile${last.activity === 'FOOT' ? ', ou passe au vélo pour éviter les impacts' : ''}.`,
    }
  }
  if (last.efforts.length === 0) {
    return {
      kind: 'no_gps',
      targetSpeed: null,
      text: last.activity
        ? "Je n'ai pas de distance sur ta dernière séance. Active le suivi GPS pour que je compare tes allures."
        : "Note la distance à la fin de l'effort pour que je puisse suivre tes progrès.",
    }
  }

  const measured = sessions.filter((s) => s.efforts.length > 0)
  const prev = measured.at(-2)
  const recent = measured.slice(-3)
  const change = prev ? last.speed / prev.speed - 1 : 0
  const isFlat = (value) => recent.length === 3 && recent.every((s) => Math.abs(value(s) / value(recent[0]) - 1) <= SAME_SPEED)

  if (last.kind === 'interval' || last.kind === 'tempo') {
    const drop = fade(last.efforts.map((e) => e.speed))
    if (drop > MAX_FADE) {
      return {
        kind: 'steady',
        targetSpeed: target,
        text: `Tes derniers efforts étaient ${percent(drop)} plus lents que les premiers : n'accélère pas. Vise ${speedOf(target)} dès le premier et tiens cette allure jusqu'au bout.`,
      }
    }
    if (change <= -BIG_CHANGE) {
      return { kind: 'hold', targetSpeed: target, text: `Tu étais ${percent(change)} plus lent que la fois d'avant : garde ${speedOf(target)} et soigne la récupération avant d'accélérer.` }
    }
    if (change >= BIG_CHANGE) {
      return { kind: 'stabilize', targetSpeed: target, text: `Tu as gagné ${percent(change)} de vitesse d'un coup : stabilise à ${speedOf(target)} avant d'aller plus vite.` }
    }
    if (isFlat((s) => s.speed)) {
      const next = target * SPEED_STEP
      return { kind: 'up', targetSpeed: next, text: `Trois séances à la même allure, et tu tiens jusqu'au bout : tu peux accélérer un peu. Vise ${speedOf(next)}.` }
    }
    return { kind: 'keep', targetSpeed: target, text: `${drop === null ? '' : "Efforts réguliers, c'est ce qu'il faut. "}Garde ${speedOf(target)} la prochaine fois.` }
  }

  // Endurance, sortie longue, sortie libre : la durée d'abord.
  const longer = prev ? last.minutes / prev.minutes - 1 : 0
  if (longer > 0.15) {
    return { kind: 'stabilize', targetSpeed: target, text: `Tu as allongé de ${percent(longer)} d'un coup : reste à ${formatMinutes(last.minutes)} la prochaine fois avant d'en rajouter.` }
  }
  if (change <= -BIG_CHANGE) {
    return { kind: 'hold', targetSpeed: target, text: `Tu étais ${percent(change)} plus lent que la fois d'avant : garde ${formatMinutes(last.minutes)}, en aisance, sans chercher à rattraper.` }
  }
  if (isFlat((s) => s.speed) && isFlat((s) => s.minutes)) {
    return { kind: 'up', targetSpeed: target, text: `Trois séances identiques : allonge un peu, à ${formatMinutes(last.minutes * DURATION_STEP)}, en gardant ${speedOf(target)}.` }
  }
  return { kind: 'keep', targetSpeed: target, text: `Garde ${speedOf(target)}, à une allure où tu peux encore parler.` }
}

const day = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

export function cardioLine(session) {
  if (session.efforts.length === 0) return `${day(session.date)} : ${formatMinutes(session.minutes)}, sans distance`
  const speed = formatSpeed(session.speed, session.activity)
  return session.kind === 'interval' || session.kind === 'tempo'
    ? `${day(session.date)} : ${session.efforts.length} effort${session.efforts.length > 1 ? 's' : ''} à ${speed} en moyenne`
    : `${day(session.date)} : ${formatKm(session.km)} en ${formatMinutes(session.minutes)}, ${speed}`
}

/** Séances regroupées par type : [{ label, sessions, advice }], le plus récent d'abord. */
export function cardioFollowUp(logs, profile) {
  const byKey = new Map()
  for (const session of cardioSessions(logs)) {
    if (!byKey.has(session.key)) byKey.set(session.key, [])
    byKey.get(session.key).push(session)
  }
  return [...byKey.entries()]
    .map(([key, sessions]) => ({ key, label: sessions.at(-1).label, sessions, advice: cardioAdvice(sessions, profile) }))
    .sort((a, b) => b.sessions.at(-1).date.localeCompare(a.sessions.at(-1).date))
}
