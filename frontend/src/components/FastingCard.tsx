import { ChevronRight, Hourglass, UtensilsCrossed } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { clockOf, duration, type FastingData } from '../lib/fasting'
import { useModules } from '../lib/modules'
import { Ring } from './Ring'

/** Tela inicial: jejum agora (só para quem ativou). Atualiza a cada minuto. */
export function FastingCard() {
  const [data, setData] = useState<FastingData | null>(null)

  useEffect(() => {
    const load = () => api<FastingData>('/fasting').then(setData).catch(() => {})
    load()
    const id = setInterval(load, 60_000)
    window.addEventListener('dt:changed', load)
    return () => {
      clearInterval(id)
      window.removeEventListener('dt:changed', load)
    }
  }, [])

  const { chosen } = useModules()
  const st = data?.status
  // Escolheu Jejum no primeiro acesso ou em Ajustes, mas ainda não ativou: convida
  if (data && !data.settings.enabled && chosen) {
    return (
      <Link to="/jejum" className="flex items-center gap-4 rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-soft text-link"><Hourglass className="size-5" /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-bold">Ative seu jejum</span>
          <span className="block text-sm text-muted">Escolha o plano (12:12, 16:8…). Ele começa e termina sozinho.</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-muted" />
      </Link>
    )
  }
  if (!data?.settings.enabled || !st) return null

  const fasting = st.state === 'fasting'
  const done = fasting && st.elapsed_minutes >= st.target_hours * 60

  return (
    <Link to="/jejum" className="flex items-center gap-4 rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
      {fasting ? (
        <Ring value={Math.min(st.elapsed_minutes, st.target_hours * 60)} max={st.target_hours * 60} size={64} stroke={6} color="var(--color-primary)">
          <Hourglass className="size-5 text-link" />
        </Ring>
      ) : (
        <span className="flex size-16 shrink-0 items-center justify-center rounded-full bg-soft text-link"><UtensilsCrossed className="size-6" /></span>
      )}
      <span className="min-w-0 flex-1">
        {fasting ? (
          <>
            <span className="block text-xs font-semibold text-muted">{done ? 'Meta de jejum batida 🎉' : 'Em jejum'}</span>
            <span className="block font-display text-xl font-semibold">{duration(st.elapsed_minutes)}</span>
            <span className="block truncate text-xs text-muted">
              {done ? (st.window_open ? 'janela aberta: pode comer' : `meta de ${st.target_hours} h`) : `meta de ${st.target_hours} h · ${clockOf(st.goal_at)}`}
            </span>
          </>
        ) : (
          <>
            <span className="block text-xs font-semibold text-muted">Janela de alimentação</span>
            <span className="block font-display text-xl font-semibold">Aberta até {clockOf(st.window_end)}</span>
            <span className="block truncate text-xs text-muted">O jejum começa sozinho no último registro</span>
          </>
        )}
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </Link>
  )
}
