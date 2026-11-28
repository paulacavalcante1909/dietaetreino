/**
 * Cronômetro de cardio ao ar livre (Corrida, Pedal, Caminhada).
 * Guarda só horários (não conta segundo a segundo): bloquear a tela ou fechar o app não para o tempo.
 */
export const CARDIO = {
  corrida: { name: 'Corrida', label: 'Corrida', emoji: '🏃' },
  pedal: { name: 'Pedal (bicicleta)', label: 'Pedal', emoji: '🚴' },
  caminhada: { name: 'Caminhada', label: 'Caminhada', emoji: '🚶' },
} as const

export type CardioSlug = keyof typeof CARDIO

export interface CardioTimer {
  slug: CardioSlug
  startedAt: number // primeiro "Iniciar"
  accumulated: number // ms já contados antes da última pausa
  runningSince: number | null // null = pausado
}

const KEY = 'dt_cardio'

export function loadCardio(): CardioTimer | null {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) ?? 'null') as CardioTimer | null
    return t && t.slug in CARDIO ? t : null
  } catch {
    return null
  }
}
export const saveCardio = (t: CardioTimer) => localStorage.setItem(KEY, JSON.stringify(t))
export const clearCardio = () => localStorage.removeItem(KEY)

export const elapsedMs = (t: CardioTimer, now = Date.now()) => t.accumulated + (t.runningSince ? now - t.runningSince : 0)

/** "12:05" ou "1:02:05" */
export function clock(ms: number) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** Ao finalizar: a folha "Treinar" reabre no registro rápido com a duração preenchida */
const PREFILL = 'dt_train_prefill'
export const setTrainPrefill = (key: string, minutes: number) => sessionStorage.setItem(PREFILL, JSON.stringify({ key, minutes }))
export function takeTrainPrefill(key: string): number | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(PREFILL) ?? 'null') as { key: string; minutes: number } | null
    if (!p || p.key !== key) return null
    sessionStorage.removeItem(PREFILL)
    return p.minutes
  } catch {
    return null
  }
}
