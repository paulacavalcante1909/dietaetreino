import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Dumbbell, Gauge, Scale, TrendingDown, TrendingUp, Utensils, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import { addDays, isoDate, parseIso } from '../lib/date'
import { balanceTone, paceTone, TONE_BG, TONE_TEXT, type Objective, type Tone } from '../lib/objective'
import { notifyChanged } from './Layout'
import { fmtKcal } from './Ring'
import { useToast } from './Toast'
import { Button, Card } from './ui'

interface Insight {
  type: string
  emoji: string
  title: string
  text: string
  action: { label: string; to: string } | null
}

interface Real {
  state: 'profile' | 'collecting' | 'unstable' | 'implausible' | 'ready'
  days: number
  need_days: number
  weigh_ins: number
  need_weigh_ins: number
  current: number
  calibrated: boolean
  avg_kcal: number
  rate_kg_week: number
  expected_kg_week: number
  real: number
  differs: boolean
  goal_kcal: number | null
  suggested_kcal: number | null
}

interface Review {
  start: string
  current: boolean
  objective: Objective | null
  weight: { rate_kg_week: number | null; weigh_ins: number } | null
  food: { logged_days: number; elapsed_days: number; balance: { kcal: number; days: number } | null } | null
  workouts: { days: number; goal: number } | null
  real: Real | null
  insights: Insight[]
}

const num = (n: number, d = 1) => Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })
const ten = (n: number) => fmtKcal(Math.round(Math.abs(n) / 10) * 10)
const short = (s: string) => parseIso(s).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')
const sunday = (iso: string) => addDays(iso, -parseIso(iso).getDay())

/** Aba Resumo: a semana em uma tela (peso, balanço, constância), o gasto real e até 3 dicas com ação. */
export function ReviewTab() {
  const [params] = useSearchParams()
  const asked = params.get('semana')
  const [start, setStart] = useState(() => sunday(asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : isoDate()))
  const [r, setR] = useState<Review | null>(null)

  const load = useCallback(() => api<Review>(`/review?start=${start}`).then(setR).catch(() => {}), [start])
  useEffect(() => {
    setR(null)
    load()
  }, [load])
  useEffect(() => {
    window.addEventListener('dt:changed', load)
    return () => window.removeEventListener('dt:changed', load)
  }, [load])

  const thisWeek = start === sunday(isoDate())
  const dismiss = (type: string) => {
    setR((x) => x && { ...x, insights: x.insights.filter((i) => i.type !== type) })
    api(`/insights/${type}/dismiss`, { method: 'POST' }).catch(() => {})
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button aria-label="Semana anterior" onClick={() => setStart(addDays(start, -7))} className="flex size-9 items-center justify-center rounded-full bg-surface text-link shadow-sm active:scale-90">
          <ChevronLeft className="size-5" />
        </button>
        <p className="font-bold">{thisWeek ? 'Esta semana' : `${short(start)} – ${short(addDays(start, 6))}`}</p>
        <button aria-label="Próxima semana" disabled={thisWeek} onClick={() => setStart(addDays(start, 7))} className="flex size-9 items-center justify-center rounded-full bg-surface text-link shadow-sm active:scale-90 disabled:opacity-30">
          <ChevronRight className="size-5" />
        </button>
      </div>

      {!r && <div className="h-72 animate-pulse rounded-[var(--radius-card)] bg-soft" />}
      {r && (
        <>
          <div className="grid auto-cols-fr grid-flow-col gap-2 empty:hidden">
            {r.weight && <WeightBox r={r} />}
            {r.food && <BalanceBox r={r} />}
          </div>
          <Consistency r={r} />
          {r.real && <RealCard real={r.real} onChanged={load} />}

          {r.insights.length > 0 && (
            <section>
              <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Dicas</h2>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {r.insights.map((i) => (
                    <motion.li key={i.type} layout exit={{ opacity: 0, x: 40 }} className="flex items-start gap-3 rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
                      <span className="text-2xl">{i.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">{i.title}</p>
                        <p className="text-sm text-muted">{i.text}</p>
                        {i.action && (
                          <Link to={i.action.to} className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-link">
                            {i.action.label} <ChevronRight className="size-4" />
                          </Link>
                        )}
                      </div>
                      <button onClick={() => dismiss(i.type)} aria-label={`Dispensar dica: ${i.title}`} className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:bg-soft">
                        <X className="size-4" />
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function Box({ to, label, tone, value, hint }: { to: string; label: string; tone: Tone; value: ReactNode; hint: string }) {
  return (
    <Link to={to} className="rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.98]">
      <p className="text-xs font-semibold text-muted">{label}</p>
      <p className={`mt-0.5 flex items-center gap-1.5 text-xl font-extrabold ${tone === 'neutral' ? '' : TONE_TEXT[tone]}`}>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{hint}</p>
    </Link>
  )
}

function WeightBox({ r }: { r: Review }) {
  const rate = r.weight!.rate_kg_week
  if (rate === null) return <Box to="/progresso?aba=peso&registrar=1" label="Peso" tone="neutral" value="—" hint="Pese-se 2x na semana" />
  const flat = Math.abs(rate) < 0.1
  return (
    <Box
      to="/progresso?aba=peso"
      label="Peso"
      tone={paceTone(r.objective, rate)}
      value={flat ? 'Estável' : <>{rate < 0 ? <TrendingDown className="size-5" /> : <TrendingUp className="size-5" />}{rate < 0 ? '−' : '+'}{num(rate)} kg</>}
      hint={flat ? 'esta semana' : 'por semana'}
    />
  )
}

function BalanceBox({ r }: { r: Review }) {
  const b = r.food!.balance
  if (!b) return <Box to="/progresso?aba=semana" label="Comida" tone="neutral" value="—" hint="Registre suas refeições" />
  const perDay = b.kcal / b.days
  return <Box to="/progresso?aba=semana" label="Comida" tone={balanceTone(r.objective, perDay)} value={`${perDay >= 0 ? '−' : '+'}${ten(perDay)} kcal`} hint={`${perDay >= 0 ? 'abaixo' : 'acima'} do gasto por dia`} />
}

/** Constância: sem registro não há conta; aqui aparece o que falta */
function Consistency({ r }: { r: Review }) {
  const rows: { icon: LucideIcon; label: string; value: string; pct: number }[] = []
  if (r.food) rows.push({ icon: Utensils, label: 'Refeições', value: `${r.food.logged_days} de ${r.food.elapsed_days} ${r.food.elapsed_days === 1 ? 'dia' : 'dias'}`, pct: r.food.logged_days / r.food.elapsed_days })
  if (r.workouts) rows.push({ icon: Dumbbell, label: 'Treinos', value: `${r.workouts.days} de ${r.workouts.goal}`, pct: r.workouts.days / r.workouts.goal })
  if (r.weight) rows.push({ icon: Scale, label: 'Pesagens', value: r.weight.weigh_ins >= 2 ? `${r.weight.weigh_ins} ✓` : `${r.weight.weigh_ins} de 2`, pct: r.weight.weigh_ins / 2 })
  return (
    <Card className="space-y-3">
      <p className="text-sm font-bold">Constância</p>
      {rows.map(({ icon: Icon, ...x }) => (
        <div key={x.label} className="flex items-center gap-3 text-sm">
          <Icon className="size-4 shrink-0 text-link" />
          <span className="w-20 shrink-0 font-semibold">{x.label}</span>
          <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-soft"><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.min(1, x.pct) * 100}%` }} /></span>
          <span className="w-20 shrink-0 text-right text-muted">{x.value}</span>
        </div>
      ))}
    </Card>
  )
}

/** Gasto real: o que a balança diz sobre quanto a pessoa gasta. Só sugere; aceitar vale em todas as telas e dá para desfazer. */
function RealCard({ real, onChanged }: { real: Real; onChanged: () => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)

  const apply = async () => {
    setBusy(true)
    try {
      const x = await api<{ real: number; goal_kcal: number | null; previous: { factor: number | null; goal: Record<string, unknown> | null } }>('/real-expenditure', { method: 'POST' })
      notifyChanged()
      toast({
        text: x.goal_kcal ? `Gasto ~${fmtKcal(x.real)} e meta ${fmtKcal(x.goal_kcal)} kcal ✓` : `Seu gasto agora é ~${fmtKcal(x.real)} kcal ✓`,
        action: {
          label: 'Desfazer',
          run: async () => {
            await api('/real-expenditure', { method: 'PUT', body: { factor: x.previous.factor } }).catch(() => {})
            if (x.previous.goal) await api('/goals', { method: 'POST', body: x.previous.goal }).catch(() => {})
            notifyChanged()
            onChanged()
          },
        },
      })
    } catch (e) {
      toast({ text: (e as ApiError).message })
    } finally {
      setBusy(false)
    }
  }

  const head = (title: ReactNode, text: ReactNode = null, tone: Tone = 'neutral') => (
    <div className="flex items-start gap-3">
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${TONE_BG[tone]}`}><Gauge className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-muted">Seu gasto real</p>
        <p className="text-lg leading-snug font-extrabold">{title}</p>
        {text && <p className="mt-0.5 text-sm text-muted">{text}</p>}
      </div>
    </div>
  )

  if (real.state === 'profile')
    return (
      <Card className="space-y-3">
        {head('Quanto você gasta de verdade?', null)}
        <Link to="/ajustes?abrir=dados" className="flex h-11 items-center justify-center rounded-2xl bg-soft text-sm font-bold text-link">Completar meus dados</Link>
      </Card>
    )

  if (real.state === 'collecting')
    return (
      <Card className="space-y-3">
        {head('Estamos calculando')}
        <Progress label="Dias com refeições" n={real.days} of={real.need_days} />
        <Progress label="Pesagens em 3 semanas" n={real.weigh_ins} of={real.need_weigh_ins} />
        {real.days >= real.need_days && real.weigh_ins >= real.need_weigh_ins && <p className="text-xs text-muted">Falta completar 2 semanas de pesagens.</p>}
      </Card>
    )

  if (real.state === 'unstable') return <Card>{head('Quase lá', 'Pese-se sempre de manhã, em jejum.')}</Card>

  if (real.state === 'implausible')
    return (
      <Card>
        {head('A conta e a balança não batem', 'Pode ser retenção de líquido ou refeição sem registrar.')}
      </Card>
    )

  if (!real.differs)
    return (
      <Card className="space-y-3">
        {head(<>~{fmtKcal(real.current)} kcal por dia ✓</>, 'Confirmado pela balança.', 'good')}
        {real.suggested_kcal && <Suggest real={real} busy={busy} onApply={apply} />}
      </Card>
    )

  return (
    <Card className="space-y-3">
      {head(
        <>~{fmtKcal(real.real)} kcal por dia</>,
        <>Pela balança, você gasta {real.real > real.current ? 'mais' : 'menos'} que os {fmtKcal(real.current)} estimados.</>,
      )}
      <Suggest real={real} busy={busy} onApply={apply} />
    </Card>
  )
}

function Suggest({ real, busy, onApply }: { real: Real; busy: boolean; onApply: () => void }) {
  return (
    <>
      {real.suggested_kcal && real.goal_kcal && (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-soft p-3 text-center">
          <span><span className="block text-xs text-muted">meta hoje</span><span className="font-bold">{fmtKcal(real.goal_kcal)}</span></span>
          <ChevronRight className="size-4 text-muted" />
          <span><span className="block text-xs text-muted">sugerida</span><span className="font-bold text-link">{fmtKcal(real.suggested_kcal)} kcal</span></span>
        </div>
      )}
      <Button onClick={onApply} loading={busy}>{real.suggested_kcal ? 'Ajustar minha meta' : 'Usar este número'}</Button>
      <p className="text-center text-xs text-muted">Estimativa. Não substitui nutricionista.</p>
    </>
  )
}

function Progress({ label, n, of }: { label: string; n: number; of: number }) {
  return (
    <div>
      <p className="mb-1 flex justify-between text-sm"><span>{label}</span><span className="font-semibold text-muted">{Math.min(n, of)} de {of}</span></p>
      <div className="h-2 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(1, n / of) * 100}%` }} /></div>
    </div>
  )
}
