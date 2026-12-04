import { ChevronRight, Scale } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { addDays, isoDate, parseIso } from '../lib/date'
import { balanceTone, OBJECTIVE_LABEL, paceLabel, paceTone, TONE_BG, TONE_COLOR, TONE_TEXT, type Objective, type Tone } from '../lib/objective'
import { dateBr, kg, verdictLine, type GoalStatus, type WeightGoal } from '../lib/weightGoal'
import { ObjectiveSheet } from './ObjectiveSheet'
import { fmtKcal } from './Ring'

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
  useEffect(() => {
    const load = () => api<Trend>('/trend').then(setT).catch(() => {})
    load()
    window.addEventListener('dt:changed', load)
    return () => window.removeEventListener('dt:changed', load)
  }, [])
  if (!t) return <div className="h-32 animate-pulse rounded-[var(--radius-card)] bg-surface" />

  const { weight: w, goal, status, balance, objective } = t
  // Dentro da tela de peso, a meta já tem o próprio cartão
  const activeGoal = !embedded && goal && status && (!goal.achieved_at || status.verdict === 'reached') ? goal : null
  const perDay = balance ? balance.kcal / balance.days : 0
  // Atalho para se pesar: quando falta pesagem para o ritmo ou a última já tem 3 dias
  const askWeight = !embedded && (w.rate_kg_week === null || !w.last_date || w.last_date <= addDays(isoDate(), -3))
  const askObjective = !objective && !t.objective_answered
  const bTone = balance ? balanceTone(objective, perDay) : 'neutral'
  const real = w.rate_kg_week !== null
  // Ritmo: real (balança) ou, sem pesagens suficientes, o estimado pelo que comeu
  const rate = real ? w.rate_kg_week! : (balance?.rate_kg_week ?? null)
  const tone: Tone = rate !== null ? paceTone(objective, rate) : 'neutral'
  const pace = rate !== null ? paceLabel(rate) : null
  const verdict = activeGoal && status ? verdictLine(status, activeGoal) : null
  const pct = activeGoal && status ? Math.round(status.progress * 100) : null

  return (
    <>
      <div className="rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
        <Wrap embedded={embedded}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-muted">Seu rumo{objective ? ` · objetivo: ${OBJECTIVE_LABEL[objective]}` : ''}</p>
              {pace ? (
                <p className={`text-lg leading-snug font-extrabold ${TONE_TEXT[tone]}`}>
                  {pace.emoji} {pace.text}
                  {!real && <span className="ml-1 text-xs font-semibold text-muted">(estimado)</span>}
                </p>
              ) : (
                <p className="text-lg leading-snug font-extrabold">{w.current_kg !== null ? `${kg(w.current_kg)} kg` : 'Acompanhe seu peso'}</p>
              )}
              <p className="text-sm text-muted">
                {activeGoal && verdict
                  ? `${pace && w.current_kg !== null ? `${kg(w.current_kg)} kg → ` : ''}meta ${kg(activeGoal.target_kg)} kg em ${dateBr(activeGoal.target_date)} · ${verdict.emoji} ${verdict.title}`
                  : real && w.current_kg !== null
                    ? `${kg(w.current_kg)} kg hoje (pela tendência)`
                    : !real && balance
                      ? 'Pelo que você comeu nos últimos dias'
                      : w.current_kg !== null
                        ? 'Pese-se 2x por semana para ver seu ritmo'
                        : 'Registre seu peso para ver se está perdendo ou ganhando'}
              </p>
            </div>
            {w.points.length >= 2 ? <Sparkline points={w.points} color={TONE_COLOR[tone]} /> : !embedded && <ChevronRight className="mt-1 size-5 shrink-0 text-muted" />}
          </div>

          {pct !== null && (
            <div className="mt-3 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-soft">
                <div className="h-full rounded-full bg-gradient-to-r from-orchid to-primary" style={{ width: `${Math.max(pct, 2)}%` }} />
              </div>
              <span className="text-xs font-semibold text-muted">{pct}%</span>
            </div>
          )}

          {balance && (
            <p className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold ${TONE_BG[bTone]}`}>
              <span className="min-w-0 flex-1">
                Comendo ~{fmtKcal(Math.round(Math.abs(perDay) / 10) * 10)} kcal/dia {perDay >= 0 ? 'abaixo' : 'acima'} do que gasta
                <span className="block text-xs font-medium opacity-80">média {balance.days === 1 ? 'de ontem' : `dos últimos ${balance.days} dias`}</span>
              </span>
              {bTone === 'good' && <span aria-label="na direção do seu objetivo">✓</span>}
            </p>
          )}
        </Wrap>

        {/* Ações: pesar (quando faltam pesagens) e escolher o objetivo */}
        {(askWeight || askObjective) && (
          <div className="mt-3 flex flex-wrap gap-2">
            {askWeight && (
              <Link to="/progresso?aba=peso&registrar=1" className="flex h-9 items-center gap-1.5 rounded-full bg-soft px-3 text-sm font-semibold text-link active:scale-95">
                <Scale className="size-4" /> {w.current_kg === null ? 'Registrar peso' : 'Pesar agora'}
              </Link>
            )}
            {askObjective && (
              <button onClick={() => setObjOpen(true)} className="flex h-9 items-center rounded-full bg-soft px-3 text-sm font-semibold text-link active:scale-95">
                Qual é o seu objetivo?
              </button>
            )}
          </div>
        )}
      </div>
      <ObjectiveSheet open={objOpen} onClose={() => setObjOpen(false)} />
    </>
  )
}

/** Toca e abre o Resumo (Progresso); dentro da tela de peso, só o conteúdo */
function Wrap({ embedded, children }: { embedded: boolean; children: ReactNode }) {
  if (embedded) return <div>{children}</div>
  return <Link to="/progresso" className="block active:opacity-80" aria-label="Seu rumo: ver o resumo da semana">{children}</Link>
}

/** Mini gráfico das pesagens das últimas semanas */
function Sparkline({ points, color }: { points: { date: string; kg: number }[]; color: string }) {
  const W = 84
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
