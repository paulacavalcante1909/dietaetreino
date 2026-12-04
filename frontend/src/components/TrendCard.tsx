import { ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { addDays, isoDate, parseIso } from '../lib/date'
import { paceLabel, paceTone, TONE_COLOR, TONE_TEXT, type Objective, type Tone } from '../lib/objective'
import { dateBr, kg, verdictLine, type GoalStatus, type WeightGoal } from '../lib/weightGoal'
import { useModules } from '../lib/modules'
import { ObjectiveSheet } from './ObjectiveSheet'

interface Trend {
  objective: Objective | null
  objective_answered: boolean
  weight: { current_kg: number | null; rate_kg_week: number | null; weigh_ins_14d: number; last_date: string | null; points: { date: string; kg: number }[] }
  goal: WeightGoal | null
  status: GoalStatus | null
  balance: { kcal: number; days: number; rate_kg_week: number } | null
}

/**
 * "Seu rumo" (tela inicial, depois das refeições): estou perdendo ou ganhando peso?
 * A balança manda (ritmo pela reta das pesagens); o comido − gasto dos últimos 7 dias confirma
 * ou serve de previsão quando faltam pesagens. Verde = na direção do objetivo.
 * `embedded`: dentro da própria tela de peso (sem link nem botão de pesar, que já estão nela).
 */
export function TrendCard({ embedded = false }: { embedded?: boolean }) {
  const [t, setT] = useState<Trend | null>(null)
  const [objOpen, setObjOpen] = useState(false)
  const { has } = useModules()
  useEffect(() => {
    const load = () => api<Trend>('/trend').then(setT).catch(() => {})
    load()
    window.addEventListener('dt:changed', load)
    return () => window.removeEventListener('dt:changed', load)
  }, [])
  // Na tela inicial o cartão pode não aparecer: não reserva espaço enquanto carrega
  if (!t) return embedded ? <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-surface" /> : null

  const { weight: w, goal, status, balance, objective } = t
  // Dentro da tela de peso, a meta já tem o próprio cartão
  const activeGoal = !embedded && goal && status && (!goal.achieved_at || status.verdict === 'reached') ? goal : null
  // Na tela inicial, só com meta de peso e, para quem usa Alimentação, com refeição registrada nos últimos 7 dias
  if (!embedded && (!activeGoal || (has('food') && status!.logged_days === 0))) return null
  const reached = !!activeGoal && status!.verdict === 'reached'
  // Pesar: quando falta pesagem para o ritmo ou a última já tem 3 dias
  const askWeight = !embedded && (w.rate_kg_week === null || !w.last_date || w.last_date <= addDays(isoDate(), -3))
  const askObjective = !objective && !t.objective_answered
  const real = w.rate_kg_week !== null
  // Ritmo: real (balança) ou, sem pesagens suficientes, o estimado pelo que comeu
  const rate = real ? w.rate_kg_week! : (balance?.rate_kg_week ?? null)
  const tone: Tone = reached ? 'good' : rate !== null ? paceTone(objective, rate) : 'neutral'
  const pace = rate !== null ? paceLabel(rate) : null

  // Uma resposta e uma frase; o resto (comida × gasto, constância) fica no Resumo, a um toque
  const title = reached ? 'Você chegou à sua meta 🎉' : pace ? pace.text : w.current_kg !== null ? `${kg(w.current_kg)} kg` : 'Acompanhe seu peso'
  const phrase = reached
    ? 'Quer manter o peso ou definir uma nova meta?'
    : real
      ? activeGoal
        ? goalPhrase(status!, activeGoal)
        : tone === 'good' ? 'Na direção do seu objetivo' : tone === 'bad' ? 'Na direção contrária ao seu objetivo' : w.current_kg !== null ? `${kg(w.current_kg)} kg hoje` : ''
      : balance
        ? 'Estimativa pela comida. Pese-se para confirmar.'
        : w.current_kg !== null ? 'Pese-se 2x por semana para ver seu ritmo' : 'Veja se está perdendo ou ganhando'

  return (
    <>
      <div className="relative rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
        <Wrap embedded={embedded}>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted">Seu rumo</p>
              <p className={`mt-0.5 text-lg leading-snug font-extrabold ${tone === 'neutral' ? '' : TONE_TEXT[tone]}`}>
                {title}
                {pace?.weekly && !reached && <span className="text-sm font-semibold">/semana</span>}
              </p>
            </div>
            {/* À direita, uma coisa só: pesar (reservado para o botão) ou o gráfico das pesagens */}
            {askWeight ? <span className="w-16 shrink-0" /> : w.points.length >= 2 ? <Sparkline points={w.points} color={tone === 'neutral' ? 'var(--color-muted)' : TONE_COLOR[tone]} /> : !embedded && <ChevronRight className="size-5 shrink-0 text-muted" />}
          </div>
          {phrase && <p className="mt-0.5 text-sm text-muted">{phrase}</p>}

          {activeGoal && !reached && (
            <div className="mt-4">
              <div className="h-1.5 overflow-hidden rounded-full bg-soft">
                <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(Math.round(status!.progress * 100), 2)}%` }} />
              </div>
              <p className="mt-1.5 flex justify-between gap-3 text-xs text-muted">
                <span className="font-semibold text-ink">{kg(w.current_kg ?? activeGoal.start_kg)} kg</span>
                <span>meta {kg(activeGoal.target_kg)} kg · {dateBr(activeGoal.target_date)}</span>
              </p>
            </div>
          )}
        </Wrap>

        {askWeight && (
          <Link to="/progresso?aba=peso&registrar=1" className="absolute top-5 right-4 flex h-10 items-center rounded-full bg-soft px-4 text-sm font-semibold text-link active:scale-95">
            Pesar
          </Link>
        )}
        {askObjective && (
          <button onClick={() => setObjOpen(true)} className="mt-3 text-sm font-semibold text-link">
            Qual é o seu objetivo?
          </button>
        )}
      </div>
      <ObjectiveSheet open={objOpen} onClose={() => setObjOpen(false)} />
    </>
  )
}

/** A meta em uma frase: vou chegar no prazo? */
function goalPhrase(s: GoalStatus, g: WeightGoal) {
  const by = dateBr(g.target_date)
  switch (s.verdict) {
    case 'on_track':
      return `No ritmo para chegar à meta em ${by}`
    case 'slow':
      return `Nesse ritmo, você chega a ${kg(s.forecast_kg!)} kg em ${by}`
    case 'too_fast':
      return 'Mais rápido que o recomendado: pode pegar mais leve'
    default:
      return verdictLine(s, g).text
  }
}

/** Toca e abre o Resumo (Progresso); dentro da tela de peso, só o conteúdo */
function Wrap({ embedded, children }: { embedded: boolean; children: ReactNode }) {
  if (embedded) return <div>{children}</div>
  return <Link to="/progresso" className="block active:opacity-80" aria-label="Seu rumo: ver o resumo da semana">{children}</Link>
}

/** Mini gráfico das pesagens das últimas semanas */
function Sparkline({ points, color }: { points: { date: string; kg: number }[]; color: string }) {
  const W = 72
  const H = 40
  const kgs = points.map((p) => p.kg)
  const min = Math.min(...kgs)
  const max = Math.max(...kgs)
  // Na horizontal, o tempo de verdade (pesagens em dias irregulares não distorcem a linha)
  const ts = points.map((p) => parseIso(p.date).getTime())
  const t0 = ts[0]
  const dt = ts[ts.length - 1] - t0 || 1
  const span = max - min || 1
  const xy = kgs.map((v, i) => [((ts[i] - t0) / dt) * (W - 10) + 5, H - 5 - ((v - min) / span) * (H - 10)])
  const last = xy[xy.length - 1]
  return (
    <svg width={W} height={H} className="shrink-0" aria-hidden>
      <polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={3.5} fill={color} />
    </svg>
  )
}
