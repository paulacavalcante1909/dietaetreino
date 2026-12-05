import { meters, type LatLng } from './polyline'
import type { CardioSlug } from './cardio'

/**
 * Atividade gravada pelo GPS (só no app). Fica salva no aparelho a cada ponto:
 * fechar o app ou ficar sem internet não perde nada.
 *
 * Distância: soma dos trechos entre pontos bons (precisão até 25 m, sem saltos impossíveis).
 * Tempo em movimento: só os trechos com velocidade de quem está se mexendo (pausa automática no semáforo).
 */
export interface Track {
  slug: CardioSlug
  startedAt: number
  /** Pontos aceitos; `null` separa trechos (pausa manual ou app fechado) */
  points: (LatLng | null)[]
  last: { at: LatLng; time: number } | null // último ponto aceito, para o próximo trecho
  distanceM: number
  movingMs: number
  lastMoveAt: number
  paused: boolean // pausa manual
  splits: number[] // segundos em movimento de cada km completo
  splitStartMs: number // tempo em movimento quando o km atual começou
  recent: { time: number; m: number }[] // últimos trechos, para o ritmo atual
}

const KEY = 'dt_track'

/** Velocidade (m/s): abaixo de `moving` é parado; acima de `max` é erro do GPS */
const SPEED: Record<CardioSlug, { moving: number; max: number }> = {
  corrida: { moving: 1, max: 9 },
  caminhada: { moving: 0.5, max: 4 },
  pedal: { moving: 1.5, max: 25 },
}
const MAX_ACCURACY = 25
const MIN_STEP = 3 // metros: menos que isso é o GPS oscilando parado
const STOPPED_AFTER = 8_000 // sem se mexer por esse tempo: pausa automática

export const loadTrack = (): Track | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
export const saveTrack = (t: Track) => localStorage.setItem(KEY, JSON.stringify(t))
export const clearTrack = () => localStorage.removeItem(KEY)

export function newTrack(slug: CardioSlug): Track {
  const now = Date.now()
  return { slug, startedAt: now, points: [], last: null, distanceM: 0, movingMs: 0, lastMoveAt: now, paused: false, splits: [], splitStartMs: 0, recent: [] }
}

export interface Fix {
  latitude: number
  longitude: number
  accuracy: number
  time: number
}

/** Soma um ponto novo. Devolve a atividade atualizada (ou a mesma, se o ponto foi descartado). */
export function addFix(t: Track, fix: Fix): Track {
  if (t.paused || fix.accuracy > MAX_ACCURACY) return t
  const at: LatLng = [fix.latitude, fix.longitude]
  if (!t.last) return { ...t, points: [...t.points, at], last: { at, time: fix.time } }

  const d = meters(t.last.at, at)
  const dt = fix.time - t.last.time
  if (dt <= 0 || d < MIN_STEP) return t
  const speed = d / (dt / 1000)
  if (speed > SPEED[t.slug].max) return t // salto do GPS

  const moving = speed >= SPEED[t.slug].moving && dt < 60_000
  const distanceM = t.distanceM + d
  const movingMs = t.movingMs + (moving ? dt : 0)
  let { splits, splitStartMs } = t
  if (Math.floor(distanceM / 1000) > Math.floor(t.distanceM / 1000)) {
    splits = [...splits, Math.round((movingMs - splitStartMs) / 1000)]
    splitStartMs = movingMs
  }
  const recent = [...t.recent, { time: fix.time, m: moving ? d : 0 }].filter((x) => fix.time - x.time < 30_000)
  return { ...t, points: [...t.points, at], last: { at, time: fix.time }, distanceM, movingMs, splits, splitStartMs, recent, lastMoveAt: moving ? fix.time : t.lastMoveAt }
}

/** Pausa manual: o próximo ponto começa um trecho novo (não soma a distância do caminho feito pausado) */
export const pauseTrack = (t: Track): Track => ({ ...t, paused: true, last: null, points: t.points.at(-1) === null ? t.points : [...t.points, null], recent: [] })
export const resumeTrack = (t: Track): Track => ({ ...t, paused: false, lastMoveAt: Date.now() })
/** App reaberto: continua num trecho novo */
export const reopenTrack = (t: Track): Track => (t.paused ? t : { ...t, last: null, points: t.points.at(-1) === null ? t.points : [...t.points, null], recent: [] })

export const autoPaused = (t: Track, now: number) => !t.paused && t.points.length > 0 && now - t.lastMoveAt > STOPPED_AFTER

/** Velocidade atual (m/s) dos últimos ~30 s em movimento; nula sem dados */
export function currentSpeed(t: Track, now: number) {
  const r = t.recent.filter((x) => now - x.time < 30_000)
  if (r.length < 2 || autoPaused(t, now)) return null
  const m = r.reduce((a, x) => a + x.m, 0)
  const s = (r[r.length - 1].time - r[0].time) / 1000
  return s > 3 && m > 5 ? m / s : null
}

/** Pontos sem as quebras, para o desenho e o mapa */
export const linePoints = (t: Track) => t.points.filter((p): p is LatLng => p !== null)

/** "5:42" por km (corrida e caminhada) */
export function pace(secondsPerKm: number | null) {
  if (!secondsPerKm || !isFinite(secondsPerKm) || secondsPerKm > 60 * 60) return '–:––'
  const s = Math.round(secondsPerKm)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export const km = (m: number) => (m / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
