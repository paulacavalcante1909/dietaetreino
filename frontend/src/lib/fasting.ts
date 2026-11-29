/** Jejum intermitente (calculado no servidor a partir dos registros de refeição). */
export interface FastingSettings {
  enabled: boolean
  plan: string // "16:8"
  window_start: string // "12:00"
  accepted: boolean
}

export type FastingStatus =
  | { state: 'window'; window_end: string; last_ate: string }
  | { state: 'fasting'; since: string; goal_at: string; elapsed_minutes: number; target_hours: number; window_open: boolean; next_window: string | null }

export interface FastingData {
  settings: FastingSettings
  plans: string[]
  status: FastingStatus | null
  history: { date: string; hours: number | null; met: boolean }[]
  markers: { id: number; at: string; kind: 'start' | 'break' }[]
}

/** "14 h 20 min" */
export function duration(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`
}

/** "20:05" (e "ontem 20:05" se não for hoje) */
export function clockOf(iso: string) {
  const d = new Date(iso)
  const hm = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  const today = new Date().toDateString()
  const yesterday = new Date(Date.now() - 864e5).toDateString()
  const tomorrow = new Date(Date.now() + 864e5).toDateString()
  return d.toDateString() === today ? hm : d.toDateString() === yesterday ? `ontem ${hm}` : d.toDateString() === tomorrow ? `amanhã ${hm}` : `${d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })} ${hm}`
}

export const PLAN_INFO: Record<string, string> = {
  '12:12': 'Para começar',
  '14:10': 'Leve',
  '16:8': 'O mais comum',
  '18:6': 'Avançado',
  '20:4': 'Avançado',
}

/** Fim da janela a partir do início e do plano: "12:00" + 16:8 → "20:00" */
export function windowEnd(start: string, plan: string) {
  const [h, m] = start.split(':').map(Number)
  const hours = Number(plan.split(':')[1])
  return `${String((h + hours) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}
