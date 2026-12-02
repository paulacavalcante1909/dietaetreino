/** Meta de peso com data (perder ou ganhar) e o acompanhamento "devo continuar assim?". */
export interface WeightGoal {
  id: number
  start_kg: number
  target_kg: number
  start_date: string
  target_date: string
  achieved_at: string | null
}

export interface GoalStatus {
  verdict: 'reached' | 'few_data' | 'on_track' | 'slow' | 'too_fast' | 'overdue'
  current_kg: number
  done_kg: number
  total_kg: number
  progress: number
  days_left: number
  weeks_left: number
  logged_days: number
  weigh_ins: number
  rate_kg_week?: number
  forecast_kg?: number
  kcal_day?: number
  extra_workouts?: number | null
  goal_kcal?: number | null
  suggested_kcal?: number | null
  suggested_date?: string | null
}

export interface GoalPlan {
  direction: 'lose' | 'gain'
  current_kg: number
  delta_kg: number
  weeks: number
  rate_kg_week: number
  pct_week: number
  kcal_day: number
  level: 'ok' | 'hard' | 'no'
  suggested_date: string | null
  min_healthy_kg: number | null
  below_healthy: boolean
}

export interface WeightGoalData {
  goal: WeightGoal | null
  status: GoalStatus | null
  current_kg: number | null
}

export const kg = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const signedKg = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${kg(Math.abs(n))}`
export const dateBr = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')

/** Veredito em uma linha, com emoji (cartão da tela inicial e lembrete) */
export function verdictLine(s: GoalStatus, g: WeightGoal): { emoji: string; title: string; text: string } {
  const verb = g.target_kg < g.start_kg ? 'perder' : 'ganhar'
  switch (s.verdict) {
    case 'reached':
      return { emoji: '🎉', title: `Você chegou a ${kg(g.target_kg)} kg!`, text: 'Quer manter ou definir uma nova meta?' }
    case 'few_data':
      return { emoji: 'ℹ️', title: 'Preciso de mais dados', text: 'Registre o peso 2x por semana para eu prever.' }
    case 'on_track':
      return { emoji: '✅', title: 'Continue assim', text: `No ritmo: ${kg(s.forecast_kg!)} kg em ${dateBr(g.target_date)}.` }
    case 'slow':
      return { emoji: '⚠️', title: 'Um pouco devagar', text: `Previsão: ${kg(s.forecast_kg!)} kg em ${dateBr(g.target_date)}.` }
    case 'too_fast':
      return { emoji: '🟠', title: 'Mais rápido que o necessário', text: `${verb === 'perder' ? 'Perder' : 'Ganhar'} muito rápido não é o ideal.` }
    case 'overdue':
      return { emoji: '📅', title: 'O prazo passou', text: s.suggested_date ? `No seu ritmo, você chega em ${dateBr(s.suggested_date)}.` : 'Que tal uma nova data?' }
  }
}
