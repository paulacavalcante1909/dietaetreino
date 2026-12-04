/**
 * Objetivo (perder / manter / ganhar peso) e o "tom" dos números: verde quando vai na direção
 * do objetivo, coral quando vai contra, neutro sem objetivo. Para quem quer ganhar, superávit é bom.
 */
import type { Objective } from './goalSuggestion'

export type { Objective }
/** O que a pessoa responde: um objetivo ou "só quero me organizar" */
export type ObjectiveChoice = Objective | 'none'
export type Tone = 'good' | 'bad' | 'neutral'

export const OBJECTIVE_LABEL: Record<Objective, string> = { lose: 'perder peso', keep: 'manter o peso', gain: 'ganhar peso' }

/** Ritmo do peso (kg/semana; negativo = perdendo) contra o objetivo */
export function paceTone(objective: Objective | null | undefined, rate: number): Tone {
  if (!objective) return 'neutral'
  if (objective === 'keep') return Math.abs(rate) <= 0.2 ? 'good' : 'bad'
  const sign = objective === 'lose' ? -1 : 1
  if (sign * rate >= 0.05) return 'good'
  if (sign * rate <= -0.1) return 'bad'
  return 'neutral'
}

/** Balanço médio por dia (kcal; positivo = comeu menos do que gastou) contra o objetivo */
export function balanceTone(objective: Objective | null | undefined, perDay: number): Tone {
  if (!objective) return 'neutral'
  if (objective === 'keep') return Math.abs(perDay) <= 300 ? 'good' : 'bad'
  const sign = objective === 'lose' ? 1 : -1
  if (sign * perDay >= 100) return 'good'
  if (sign * perDay <= -100) return 'bad'
  return 'neutral'
}

/** Passar da meta de calorias é ruim? (para quem quer ganhar, não) */
export const overIsBad = (objective: Objective | null | undefined) => objective !== 'gain'

export const TONE_TEXT: Record<Tone, string> = { good: 'text-fiber', bad: 'text-coral', neutral: 'text-link' }
export const TONE_BG: Record<Tone, string> = { good: 'bg-fiber/15 text-fiber', bad: 'bg-coral/15 text-coral', neutral: 'bg-soft text-link' }
export const TONE_COLOR: Record<Tone, string> = { good: 'var(--color-fiber)', bad: 'var(--color-coral)', neutral: 'var(--color-orchid)' }

const kgW = (n: number) => Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** "Perdendo ~0,4 kg por semana" / "Ganhando ~0,3 kg por semana" / "Peso estável" */
export function paceLabel(rate: number): { emoji: string; text: string } {
  if (Math.abs(rate) < 0.1) return { emoji: '➡️', text: 'Peso estável' }
  return rate < 0 ? { emoji: '📉', text: `Perdendo ~${kgW(rate)} kg por semana` } : { emoji: '📈', text: `Ganhando ~${kgW(rate)} kg por semana` }
}
