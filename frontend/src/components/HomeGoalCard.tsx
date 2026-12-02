import { ChevronRight } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { dateBr, kg, verdictLine, type WeightGoalData } from '../lib/weightGoal'

/** Tela inicial (embaixo, antes da alimentação): meta de peso e o veredito. Some sem meta. */
export function HomeGoalCard() {
  const [data, setData] = useState<WeightGoalData | null>(null)
  useEffect(() => {
    const load = () => api<WeightGoalData>('/weight-goal').then(setData).catch(() => {})
    load()
    window.addEventListener('dt:changed', load)
    return () => window.removeEventListener('dt:changed', load)
  }, [])
  if (!data?.goal || !data.status) return null
  const v = verdictLine(data.status, data.goal)
  const pct = Math.round(data.status.progress * 100)
  return (
    <Link to="/progresso?aba=peso" className="block rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-muted">Meta {kg(data.goal.target_kg)} kg · {dateBr(data.goal.target_date)}</span>
          <span className="block truncate font-bold">{v.emoji} {v.title}</span>
          <span className="block truncate text-xs text-muted">{v.text}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" />
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-soft">
        <div className="h-full rounded-full bg-gradient-to-r from-orchid to-primary" style={{ width: `${Math.max(pct, 2)}%` }} />
      </div>
    </Link>
  )
}
