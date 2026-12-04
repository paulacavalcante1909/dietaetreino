import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { notifyChanged } from '../components/Layout'
import { ReviewTab } from '../components/ReviewTab'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { WeeklyGoalSheet } from '../components/WeeklyGoalSheet'
import { WeightChart } from '../components/WeightChart'
import { WeightGoalCard } from '../components/WeightGoalCard'
import type { WeightGoalData } from '../lib/weightGoal'
import { Bar, Ring, fmt, fmtKcal } from '../components/Ring'
import { Activity, CalendarCheck, ChevronDown, ChevronLeft, ChevronRight, Droplet, Flame, Info, Pencil, Target, Timer, TrendingDown, TrendingUp } from 'lucide-react'
import { Alert, Button, Card, EmptyState, Field } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { balanceTone, TONE_BG, type Objective } from '../lib/objective'
import { addDays, isoDate, parseIso } from '../lib/date'
import { useModules } from '../lib/modules'
import { num } from '../lib/nutrition'
import type { Energy, Goal, Weight, WeightSummary } from '../lib/types'
import { NUTRIENTS, RankBars, type FoodNutrients, type NutrientKey } from '../components/NutrientBreakdown'
import { HIGH_LIMIT, inGoal as inGoalDay, LOW_LIMIT, modeOf, outlier, RANGE } from '../lib/goalDays'

const RANGES = [
  ['30', '30 dias'],
  ['90', '90 dias'],
  ['365', '1 ano'],
  ['all', 'Tudo'],
] as const

const kg = (n: number) => n.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${kg(Math.abs(n))} kg`
const shortDate = (s: string) => parseIso(s).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')
const longDate = (s: string) => parseIso(s).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '')

/* ───────────────────────── Alimentos ───────────────────────── */

const OF_YOUR: Record<NutrientKey, string> = {
  kcal: 'das suas calorias',
  carbs: 'dos seus carboidratos',
  protein: 'das suas proteínas',
  fat: 'das suas gorduras',
  sodium: 'do seu sódio',
  fiber: 'das suas fibras',
}

interface FoodStat extends FoodNutrients {
  times: number
  days: number
}

/**
 * Aba Alimentos: o que mais pesa na dieta.
 * Para cada nutriente, os alimentos que mais contribuíram no período; e os mais registrados.
 */
function FoodsTab() {
  const [days, setDays] = useState<7 | 30>(30)
  const [params] = useSearchParams()
  // ?nutriente=protein: vindo de uma dica do Resumo
  const [nutrient, setNutrient] = useState<NutrientKey>(NUTRIENTS.find((x) => x.key === params.get('nutriente'))?.key ?? 'kcal')
  const [data, setData] = useState<{ foods: FoodStat[]; logged_days: number; totals: Record<NutrientKey, number> } | null>(null)

  useEffect(() => {
    setData(null)
    api<{ foods: FoodStat[]; logged_days: number; totals: Record<NutrientKey, number> }>(`/stats/foods?days=${days}`)
      .then(setData)
      .catch(() => setData({ foods: [], logged_days: 0, totals: { kcal: 0, carbs: 0, protein: 0, fat: 0, sodium: 0, fiber: 0 } }))
  }, [days])

  const n = NUTRIENTS.find((x) => x.key === nutrient)!
  const top = data?.foods.filter((f) => f[nutrient] > 0).sort((a, b) => b[nutrient] - a[nutrient])[0]
  const topPct = top && data && data.totals[nutrient] > 0 ? Math.round((top[nutrient] / data.totals[nutrient]) * 100) : 0
  const frequent = [...(data?.foods ?? [])].sort((a, b) => b.times - a.times).slice(0, 6)
  const maxTimes = Math.max(1, ...frequent.map((f) => f.times))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-soft p-1" role="tablist" aria-label="Período">
        {([7, 30] as const).map((d) => (
          <button key={d} role="tab" aria-selected={days === d} onClick={() => setDays(d)} className={`rounded-xl py-2 text-sm font-bold ${days === d ? 'bg-surface text-link shadow-sm' : 'text-muted'}`}>
            Últimos {d} dias
          </button>
        ))}
      </div>

      {!data && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-soft" />}
      {data && data.foods.length === 0 && (
        <Card>
          <EmptyState title="Ainda sem dados" text="Registre suas refeições por alguns dias para ver quais alimentos mais pesam na sua dieta." />
        </Card>
      )}

      {data && data.foods.length > 0 && (
        <>
          <Card className="space-y-4">
            <div>
              <h2 className="font-bold">O que mais pesa na sua dieta</h2>
              <p className="text-sm text-muted">
                {top ? (
                  <>
                    <strong className="text-ink">{top.name}</strong> responde por <strong className="text-ink">{topPct}%</strong> {OF_YOUR[nutrient]} em {data.logged_days} {data.logged_days === 1 ? 'dia registrado' : 'dias registrados'}.
                  </>
                ) : (
                  `Nada de ${n.label.toLowerCase()} registrado no período.`
                )}
              </p>
            </div>
            {/* Nutriente: cada um com a cor das barras de macros */}
            <div className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none]">
              <div className="flex gap-2" role="radiogroup" aria-label="Nutriente">
                {NUTRIENTS.map((x) => (
                  <button
                    key={x.key}
                    role="radio"
                    aria-checked={nutrient === x.key}
                    onClick={() => setNutrient(x.key)}
                    className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-semibold whitespace-nowrap ${nutrient === x.key ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink'}`}
                  >
                    <span className="size-2 rounded-full" style={{ background: x.color }} aria-hidden />
                    {x.short}
                  </button>
                ))}
              </div>
            </div>
            <RankBars rows={data.foods} nutrient={nutrient} limit={6} />
          </Card>

          <Card className="space-y-3">
            <h2 className="font-bold">Mais registrados</h2>
            <ul className="space-y-2.5">
              {frequent.map((f) => (
                <li key={f.name}>
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate font-semibold">{f.name}</span>
                    <span className="shrink-0 text-muted">
                      <span className="font-bold text-ink">{f.times}×</span> · em {f.days} {f.days === 1 ? 'dia' : 'dias'}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-soft" aria-hidden>
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(f.times / maxTimes) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  )
}

/** Aba Peso: peso atual, variação, gráfico por período e histórico. É também a tela inicial de quem usa só Peso (`top` = "Seu rumo"). */
export function WeightTab({ top }: { top?: ReactNode }) {
  const [params, setParams] = useSearchParams()
  const [range, setRange] = useState<string>('90')
  const [weights, setWeights] = useState<Weight[] | null>(null)
  const [summary, setSummary] = useState<WeightSummary | null>(null)
  const [editing, setEditing] = useState<Weight | 'new' | null>(null)
  // ?registrar=1 abre o registro, inclusive com a tela já aberta (botão "+")
  const register = params.get('registrar')
  useEffect(() => {
    if (register) setEditing('new')
  }, [register])
  const [goalData, setGoalData] = useState<WeightGoalData | null>(null)
  const loadGoal = useCallback(() => {
    api<WeightGoalData>('/weight-goal').then(setGoalData).catch(() => {})
  }, [])

  const load = useCallback(() => {
    api<{ weights: Weight[]; summary: WeightSummary }>(`/weights?range=${range}`).then((r) => {
      setWeights(r.weights)
      setSummary(r.summary)
    })
    loadGoal() // peso novo muda a tendência e o veredito da meta
  }, [range, loadGoal])

  useEffect(load, [load])

  const close = () => {
    setEditing(null)
    if (register)
      setParams((p) => {
        p.delete('registrar')
        return p
      }, { replace: true })
  }

  const empty = summary && summary.current === null

  return (
    <div className="space-y-4">
      {empty ? (
        <Card>
          <EmptyState title="Acompanhe seu peso" text="Registre hoje e veja sua evolução no gráfico.">
            <Button onClick={() => setEditing('new')}>Registrar peso</Button>
          </EmptyState>
        </Card>
      ) : (
        summary && (
          <>
            {top}
            {/* Número em destaque + variações */}
            <Card>
              <p className="text-sm text-muted">Peso atual</p>
              <div className="flex items-end justify-between gap-3">
                <p className="text-4xl font-bold tracking-tight">
                  {kg(summary.current!)} <span className="text-lg font-semibold text-muted">kg</span>
                </p>
                <Button className="!h-10 !w-auto !px-4 text-sm" onClick={() => setEditing('new')}>+ Registrar</Button>
              </div>
              <p className="mt-1 text-xs text-muted">em {longDate(summary.current_date!)}</p>
              {summary.start_date === summary.current_date ? (
                // Só um registro: comparar não faz sentido ainda
                <p className="mt-4 rounded-2xl bg-soft p-3 text-sm text-muted">Primeiro registro feito! Registre de novo em alguns dias para ver sua evolução aqui.</p>
              ) : (
                <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  <Delta label="Desde o início" value={summary.change_total} hint={summary.start !== null ? `de ${kg(summary.start)} kg · ${shortDate(summary.start_date!)}` : ''} />
                  <Delta label="No período" value={summary.change_range} hint={RANGES.find((r) => r[0] === range)?.[1] ?? ''} />
                </div>
              )}
            </Card>

            {/* Meta de peso: definir e "devo continuar assim?" */}
            {goalData && <WeightGoalCard data={goalData} onChanged={loadGoal} />}

            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Evolução do peso</h2>
              </div>
              <div className="mb-4 flex gap-1 rounded-2xl bg-soft p-1" role="tablist" aria-label="Período">
                {RANGES.map(([k, label]) => (
                  <button key={k} role="tab" aria-selected={range === k} onClick={() => setRange(k)} className="relative flex-1 rounded-xl py-2 text-xs font-semibold">
                    {range === k && <motion.span layoutId="range-pill" className="absolute inset-0 rounded-xl bg-surface shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                    <span className={`relative ${range === k ? 'text-link' : 'text-muted'}`}>{label}</span>
                  </button>
                ))}
              </div>
              {weights && weights.length > 0 ? (
                <WeightChart key={range} data={weights} goal={goalData?.goal && !goalData.goal.achieved_at ? goalData.goal : null} />
              ) : (
                <p className="py-10 text-center text-sm text-muted">Sem registros neste período.</p>
              )}
            </Card>

            {/* Histórico (também serve de visão em tabela do gráfico) */}
            <div>
              <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Histórico</h2>
              <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] bg-surface shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
                <AnimatePresence initial={false}>
                  {[...(weights ?? [])].reverse().map((w, i, arr) => {
                    const prev = arr[i + 1]
                    const diff = prev ? Math.round((w.kg - prev.kg) * 10) / 10 : null
                    return (
                      <motion.li key={w.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }}>
                        <button onClick={() => setEditing(w)} className="flex w-full items-center justify-between px-4 py-3.5 text-left active:bg-soft">
                          <span className="text-sm">{longDate(w.date)}</span>
                          <span className="flex items-baseline gap-3">
                            {diff !== null && diff !== 0 && <span className="text-xs text-muted">{signed(diff)}</span>}
                            <span className="font-semibold">{kg(w.kg)} kg</span>
                          </span>
                        </button>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            </div>
          </>
        )
      )}

      <WeightSheet
        weight={editing}
        onClose={close}
        onSaved={() => {
          close()
          load()
          notifyChanged() // "Seu rumo" e a tela inicial acompanham
        }}
      />
    </div>
  )
}

function Delta({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  return (
    <div className="rounded-2xl bg-soft p-3">
      <p className="text-xs text-muted">{label}</p>
      <p className="text-lg font-bold">{value === null ? '—' : signed(value)}</p>
      <p className="truncate text-xs text-muted">{hint}</p>
    </div>
  )
}

/** Registrar/editar peso (um por dia: registrar de novo no mesmo dia substitui). */
function WeightSheet({ weight, onClose, onSaved }: { weight: Weight | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const [value, setValue] = useState('')
  const [date, setDate] = useState(isoDate())
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null)
  const existing = weight && weight !== 'new' ? weight : null

  useEffect(() => {
    if (!weight) return
    setError(null)
    setValue(existing ? String(existing.kg).replace('.', ',') : '')
    setDate(existing ? existing.date : isoDate())
  }, [weight, existing])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy('save')
    setError(null)
    try {
      await api(existing ? `/weights/${existing.id}` : '/weights', { method: existing ? 'PUT' : 'POST', body: { date, kg: num(value) } })
      toast({ text: 'Peso registrado ✓' })
      onSaved()
    } catch (err) {
      setError(err as ApiError)
    } finally {
      setBusy(null)
    }
  }

  const remove = async () => {
    if (!existing) return
    setBusy('delete')
    await api(`/weights/${existing.id}`, { method: 'DELETE' }).catch(() => {})
    setBusy(null)
    toast({ text: 'Registro excluído' })
    onSaved()
  }

  return (
    <Sheet open={!!weight} onClose={onClose} title={existing ? 'Editar peso' : 'Registrar peso'}>
      <form onSubmit={submit} className="space-y-4">
        {error && !error.field('kg') && !error.field('date') && <Alert>{error.message}</Alert>}
        <div className="flex h-20 items-center justify-center rounded-2xl border border-line bg-surface focus-within:border-orchid focus-within:ring-4 focus-within:ring-orchid/15">
          <input
            aria-label="Peso em quilos"
            inputMode="decimal"
            autoFocus
            placeholder="0,0"
            className="w-32 bg-transparent text-center text-4xl font-bold outline-none placeholder:text-line"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
          />
          <span className="text-xl font-semibold text-muted">kg</span>
        </div>
        {error?.field('kg') && <p className="-mt-2 text-center text-sm text-danger">{error.field('kg')}</p>}
        <Field label="Data" name="weight_date" type="date" max={isoDate()} value={date} onChange={(e) => setDate(e.target.value)} error={error?.field('date')} />
        <Button type="submit" loading={busy === 'save'} disabled={!(num(value) > 0)}>
          Salvar
        </Button>
        {existing && (
          <Button type="button" variant="danger" onClick={remove} loading={busy === 'delete'}>
            Excluir registro
          </Button>
        )}
      </form>
    </Sheet>
  )
}

/* ───────────────────────── Página ───────────────────────── */

const TABS = [
  ['resumo', 'Resumo', null],
  ['semana', 'Dieta', 'food'],
  ['treinos', 'Treinos', 'workouts'],
  ['alimentos', 'Alimentos', 'food'],
  ['peso', 'Peso', 'weight'],
] as const

/** Progresso: resumo da semana (alimentação), treinos e peso. */
export function ProgressPage() {
  const [params, setParams] = useSearchParams()
  const { has, onlyWeight } = useModules()
  // Só as abas dos módulos ligados; um link direto (ex.: registrar o peso para estimar o gasto) ainda abre a dele
  // Resumo: quando há o que juntar (Alimentação, ou Treinos com Peso)
  const summary = has('food') || (has('workouts') && has('weight'))
  const tabs = TABS.filter((t) => (t[2] ? has(t[2]) : summary) || t[0] === params.get('aba'))
  const tab = tabs.find((t) => t[0] === params.get('aba'))?.[0] ?? tabs[0][0]

  // Só Peso: o Progresso é a tela inicial (links antigos e lembretes vão para lá)
  if (onlyWeight) return <Navigate to={params.get('registrar') ? '/?registrar=1' : '/'} replace />

  return (
    <div className="safe-top space-y-4 px-5 pt-6 pb-6">
      <h1 className="text-2xl font-extrabold">Progresso</h1>
      {tabs.length > 1 && <div className="flex gap-1 rounded-2xl bg-soft p-1" role="tablist" aria-label="Seções do progresso">
        {tabs.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setParams({ aba: k }, { replace: true })} className={`relative flex-auto rounded-xl py-2.5 font-bold ${tabs.length > 4 ? 'text-[13px]' : 'text-sm'}`}>
            {tab === k && <motion.span layoutId="progress-tab" className="absolute inset-0 rounded-xl bg-surface shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
            <span className={`relative ${tab === k ? 'text-link' : 'text-muted'}`}>{label}</span>
          </button>
        ))}
      </div>}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          {tab === 'resumo' ? <ReviewTab /> : tab === 'semana' ? <WeekTab /> : tab === 'treinos' ? <WorkoutsTab /> : tab === 'alimentos' ? <FoodsTab /> : <WeightTab />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/* ───────────────────────── Semana (alimentação) ───────────────────────── */

interface WeekDay {
  date: string
  logged: boolean
  kcal: number
  carbs: number
  protein: number
  fat: number
  sodium: number
  fiber: number
  water: number
  burned: number
  get: number | null // gasto estimado do dia (se o perfil estiver completo)
  goal: { kcal: number; kcal_mode?: Goal['kcal_mode']; carbs_g: number; protein_g: number; fat_g: number; sodium_mg: number; fiber_g: number; water_ml: number } | null
}

const WD = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function WeekTab() {
  const [start, setStart] = useState(() => {
    const t = isoDate()
    return addDays(t, -parseIso(t).getDay())
  })
  const [days, setDays] = useState<WeekDay[] | null>(null)
  const [energy, setEnergy] = useState<Energy | null>(null)
  const [objective, setObjective] = useState<Objective | null>(null)
  const [picked, setPicked] = useState<string | null>(null) // barra tocada no gráfico de calorias

  useEffect(() => {
    setDays(null)
    api<{ days: WeekDay[]; energy: Energy; objective: Objective | null }>(`/stats/week?start=${start}`)
      .then((r) => {
        setDays(r.days)
        setEnergy(r.energy)
        setObjective(r.objective)
      })
      .catch(() => setDays([]))
  }, [start])

  const thisWeek = start === addDays(isoDate(), -parseIso(isoDate()).getDay())
  const end = addDays(start, 6)
  const title = thisWeek ? 'Esta semana' : `${shortDate(start)} – ${shortDate(end)}`

  const logged = days?.filter((d) => d.logged) ?? []
  const avg = (k: keyof Pick<WeekDay, 'kcal' | 'carbs' | 'protein' | 'fat' | 'sodium' | 'fiber' | 'water'>) =>
    logged.length ? logged.reduce((a, d) => a + d[k], 0) / logged.length : 0
  const goal = days?.find((d) => d.goal)?.goal ?? null
  // Só dias encerrados: hoje ainda está em andamento (ex.: de manhã sempre estaria "até a meta")
  const closed = logged.filter((d) => d.goal && d.date < isoDate())
  // O jeito de contar é o escolhido agora (vale para todos os dias); o número de kcal é o da meta de cada dia
  const currentGoal = days?.filter((d) => d.goal).at(-1)?.goal ?? null
  const withMode = (g: Goal) => ({ ...g, kcal_mode: currentGoal?.kcal_mode ?? g.kcal_mode })
  const goalDays = closed.filter((d) => inGoalDay(d.kcal, withMode(d.goal!))).length
  const outliers = closed.filter((d) => outlier(d.kcal, withMode(d.goal!))).length
  const burned = days?.reduce((a, d) => a + d.burned, 0) ?? 0
  const max = Math.max(goal?.kcal ?? 0, ...(days ?? []).map((d) => d.kcal), 1)
  const waterDays = days?.filter((d) => d.water > 0) ?? []
  // Só dias já encerrados: hoje ainda está em andamento e inflaria o déficit
  const withGet = logged.filter((d) => d.get != null && d.date < isoDate())
  const todayPending = logged.some((d) => d.get != null && d.date === isoDate())
  const deficitTotal = withGet.reduce((a, d) => a + (d.get! - d.kcal), 0)
  const waterAvg = waterDays.length ? waterDays.reduce((a, d) => a + d.water, 0) / waterDays.length : 0

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button aria-label="Semana anterior" onClick={() => setStart(addDays(start, -7))} className="flex size-9 items-center justify-center rounded-full bg-surface text-link shadow-sm active:scale-90">
          <ChevronLeft className="size-5" />
        </button>
        <p className="font-bold">{title}</p>
        <button aria-label="Próxima semana" disabled={thisWeek} onClick={() => setStart(addDays(start, 7))} className="flex size-9 items-center justify-center rounded-full bg-surface text-link shadow-sm active:scale-90 disabled:opacity-30">
          <ChevronRight className="size-5" />
        </button>
      </div>

      {!days && <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-soft" />}
      {days && logged.length === 0 && (
        <Card>
          <EmptyState title="Nada registrado nesta semana" text="Registre suas refeições para ver médias e quantos dias você ficou dentro da meta." />
        </Card>
      )}

      {days && logged.length > 0 && (
        <>
          {goal && closed.length > 0 && <GoalDaysCard inGoal={goalDays} logged={closed.length} outliers={outliers} goal={currentGoal!} />}

          <div className="grid grid-cols-2 gap-2 text-center">
            <MiniStat icon={<Flame className="size-4 text-orchid" />} value={`${fmtKcal(avg('kcal'))} kcal`} label="comidas por dia, em média" />
            <MiniStat icon={<Flame className="size-4 text-coral" />} value={`~${fmtKcal(burned)} kcal`} label="gastas nos treinos da semana" />
          </div>

          {/* Balanço da semana: soma de (gasto estimado − consumido) nos dias já encerrados */}
          {withGet.length > 0 ? (
            <WeekBalanceCard balance={deficitTotal} days={withGet.length} objective={objective} />
          ) : todayPending ? (
            <p className="rounded-2xl bg-soft p-3 text-sm text-muted">O balanço da semana usa só os dias que já terminaram. O de hoje você acompanha na tela inicial.</p>
          ) : (
            energy && !energy.available && (
              <Link to="/ajustes?abrir=dados" className="flex items-center gap-2 rounded-2xl bg-soft p-3 text-sm font-semibold text-link">
                <Activity className="size-4" /> Complete seus dados para ver se comeu mais ou menos do que gastou <ChevronRight className="ml-auto size-4 shrink-0" />
              </Link>
            )
          )}

          {/* Calorias por dia × meta */}
          <Card>
            <p className="mb-3 text-sm font-bold">Calorias por dia</p>
            <div className="relative flex h-40 items-end gap-2" aria-label={`Calorias por dia; meta ${goal ? fmtKcal(goal.kcal) : '-'} kcal. Toque numa barra para ver o dia.`}>
              {goal && (
                <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-muted/40" style={{ bottom: `${(goal.kcal / max) * 100}%` }}>
                  <span className="absolute -top-5 right-0 text-xs font-semibold text-muted">meta {fmtKcal(goal.kcal)}</span>
                </div>
              )}
              {days.map((d, i) => {
                const over = d.goal && d.kcal > d.goal.kcal * 1.1
                const h = Math.max((d.kcal / max) * 100, d.logged ? 3 : 2)
                const active = picked === d.date
                const diff = d.goal && d.logged ? d.kcal - d.goal.kcal : null
                // Tooltip alinhado para não sair do cartão nas pontas
                const align = i === 0 ? 'left-0' : i === days.length - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'
                return (
                  <button
                    key={d.date}
                    onClick={() => setPicked(active ? null : d.date)}
                    aria-pressed={active}
                    aria-label={`${parseIso(d.date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric' })}: ${d.logged ? `${fmtKcal(d.kcal)} kcal` : 'nada registrado'}`}
                    className="relative flex h-full flex-1 flex-col items-center justify-end"
                  >
                    <motion.div
                      className="w-full rounded-t-lg transition-opacity"
                      style={{ background: over ? 'var(--color-coral)' : 'var(--color-orchid)', opacity: d.logged ? (picked && !active ? 0.4 : 1) : 0.15 }}
                      initial={{ height: 0 }}
                      animate={{ height: `${h}%` }}
                      transition={{ duration: 0.6, delay: i * 0.04 }}
                    />
                    <AnimatePresence>
                      {active && (
                        <motion.span
                          initial={{ opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 4 }}
                          className={`pointer-events-none absolute z-10 rounded-xl bg-ink px-2.5 py-1.5 text-left whitespace-nowrap text-bg shadow-lg ${align}`}
                          style={{ bottom: `calc(${Math.min(h, 72)}% + 6px)` }}
                        >
                          <span className="block text-[11px] opacity-75 first-letter:uppercase">{parseIso(d.date).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')}</span>
                          <span className="block text-sm font-bold">{d.logged ? `${fmtKcal(d.kcal)} kcal` : 'Nada registrado'}</span>
                          {diff !== null && (
                            <span className="block text-[11px] opacity-75">
                              {Math.abs(diff) < 1 ? 'na meta' : diff > 0 ? `${fmtKcal(diff)} acima da meta` : `${fmtKcal(-diff)} abaixo da meta`}
                            </span>
                          )}
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </button>
                )
              })}
            </div>
            <div className="mt-1 flex gap-2">
              {days.map((d, i) => (
                <span key={d.date} className={`flex-1 text-center text-xs font-semibold ${d.date === isoDate() ? 'text-link' : 'text-muted'}`}>{WD[i]}</span>
              ))}
            </div>
          </Card>

          {/* Médias dos macros nos dias registrados */}
          {goal && (
            <AveragesCard>
              <Bar label="Carboidratos" value={Math.round(avg('carbs'))} max={goal.carbs_g} unit="g" color="var(--color-lavender)" />
              <Bar label="Proteínas" value={Math.round(avg('protein'))} max={goal.protein_g} unit="g" color="var(--color-pink)" />
              <Bar label="Gorduras" value={Math.round(avg('fat'))} max={goal.fat_g} unit="g" color="var(--color-violet)" />
              <Bar label="Sódio" value={Math.round(avg('sodium'))} max={goal.sodium_mg} unit="mg" color="var(--color-coral)" />
              <Bar label="Fibras" value={Math.round(avg('fiber') * 10) / 10} max={goal.fiber_g || 25} unit="g" color="var(--color-fiber)" atLeast />
              <div className="flex items-center gap-2 pt-1 text-sm text-muted">
                <Droplet className="size-4 text-water" /> Água: {fmt(Math.round(waterAvg))} ml/dia em média (meta {fmt(goal.water_ml)} ml)
              </div>
            </AveragesCard>
          )}
        </>
      )}
    </div>
  )
}

/** Médias de macros da semana: fechado por padrão (menos informação de uma vez). */
function AveragesCard({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <Card className="!p-0">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between px-5 py-4 text-left">
        <span className="text-sm font-bold">Média de macros e água por dia</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} className="text-muted">
          <ChevronDown className="size-5" />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-3 px-5 pb-5">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

/* ───────────────────────── Treinos ───────────────────────── */

interface WeekWorkouts {
  week_start: string
  days: number
  minutes: number
  kcal: number
}

function WorkoutsTab() {
  const [data, setData] = useState<{ weeks: WeekWorkouts[]; weekly_goal: number } | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)

  useEffect(() => {
    api<{ weeks: WeekWorkouts[]; weekly_goal: number }>('/stats/workouts?weeks=8').then(setData).catch(() => setData({ weeks: [], weekly_goal: 3 }))
  }, [])

  if (!data) return <div className="h-64 animate-pulse rounded-[var(--radius-card)] bg-soft" />
  const current = data.weeks[data.weeks.length - 1]
  const total = data.weeks.reduce((a, w) => ({ days: a.days + w.days, minutes: a.minutes + w.minutes, kcal: a.kcal + w.kcal }), { days: 0, minutes: 0, kcal: 0 })
  const max = Math.max(data.weekly_goal, ...data.weeks.map((w) => w.days), 1)
  const hit = data.weeks.filter((w) => w.days >= data.weekly_goal).length

  if (total.days === 0)
    return (
      <Card>
        <EmptyState title="Seus treinos aparecem aqui" text="Use “Treinar” na aba Treinos para registrar e acompanhar sua frequência.">
          <Link to="/treinos?treinar=1" className="flex h-11 items-center justify-center rounded-2xl bg-primary font-bold text-white">Treinar</Link>
          <button onClick={() => setGoalOpen(true)} className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-soft px-3 py-1 text-xs font-bold text-link">
            Meta: {data.weekly_goal} {data.weekly_goal === 1 ? 'treino' : 'treinos'} por semana <Pencil className="size-3" />
          </button>
        </EmptyState>
        <WeeklyGoalSheet open={goalOpen} onClose={() => setGoalOpen(false)} value={data.weekly_goal} onSaved={(n) => setData((d) => (d ? { ...d, weekly_goal: n } : d))} />
      </Card>
    )

  return (
    <div className="space-y-4">
      <Card className="relative flex items-center gap-4">
        <button
          onClick={() => setGoalOpen(true)}
          aria-label={`Editar meta da semana (${data.weekly_goal} ${data.weekly_goal === 1 ? 'treino' : 'treinos'})`}
          className="absolute top-3 right-3 flex size-9 items-center justify-center rounded-full bg-soft text-link active:scale-90"
        >
          <Pencil className="size-4" />
        </button>
        <Ring value={Math.min(current?.days ?? 0, data.weekly_goal)} max={data.weekly_goal} size={96} stroke={10} color="var(--color-orchid)">
          <span className="text-xl font-extrabold">{current?.days ?? 0}/{data.weekly_goal}</span>
          <span className="text-xs text-muted">treinos</span>
        </Ring>
        <div className="min-w-0 pr-8">
          <p className="font-bold">
            {(current?.days ?? 0) >= data.weekly_goal
              ? 'Meta da semana batida! 🎉'
              : `${data.weekly_goal - (current?.days ?? 0) === 1 ? 'Falta 1 treino' : `Faltam ${data.weekly_goal - (current?.days ?? 0)} treinos`} nesta semana`}
          </p>
          <p className="text-sm text-muted">
            Meta: {data.weekly_goal} {data.weekly_goal === 1 ? 'treino' : 'treinos'} por semana{hit > 0 ? ` · batida em ${hit} das últimas ${data.weeks.length}` : ''}
          </p>
        </div>
      </Card>
      <WeeklyGoalSheet open={goalOpen} onClose={() => setGoalOpen(false)} value={data.weekly_goal} onSaved={(n) => setData((d) => (d ? { ...d, weekly_goal: n } : d))} />

      <div className="grid grid-cols-3 gap-2 text-center">
        <MiniStat icon={<CalendarCheck className="size-4 text-link" />} value={String(total.days)} label="dias treinados em 8 semanas" />
        <MiniStat icon={<Timer className="size-4 text-link" />} value={total.minutes < 60 ? `${Math.round(total.minutes)} min` : `${(total.minutes / 60).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`} label="de treino" />
        <MiniStat icon={<Flame className="size-4 text-coral" />} value={`~${fmtKcal(total.kcal)}`} label="kcal gastas" />
      </div>

      <Card>
        <p className="mb-3 text-sm font-bold">Dias treinados por semana</p>
        <div className="relative flex h-36 items-end gap-2" role="img" aria-label={`Dias treinados por semana nas últimas ${data.weeks.length} semanas; meta ${data.weekly_goal}`}>
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-muted/40" style={{ bottom: `${(data.weekly_goal / max) * 100}%` }}>
            <span className="absolute -top-5 right-0 text-xs font-semibold text-muted">meta {data.weekly_goal}</span>
          </div>
          {data.weeks.map((w, i) => (
            <div key={w.week_start} className="flex h-full flex-1 flex-col items-center justify-end">
              <span className="mb-1 text-xs font-bold">{w.days || ''}</span>
              <motion.div
                className="w-full rounded-t-lg"
                style={{ background: w.days >= data.weekly_goal ? 'var(--color-orchid)' : 'var(--color-lavender)', opacity: w.days ? 1 : 0.15 }}
                initial={{ height: 0 }}
                animate={{ height: `${Math.max((w.days / max) * 100, 3)}%` }}
                transition={{ duration: 0.6, delay: i * 0.04 }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2">
          {data.weeks.map((w, i) => (
            <span key={w.week_start} className={`flex-1 text-center text-xs font-semibold ${i === data.weeks.length - 1 ? 'text-link' : 'text-muted'}`}>
              {i === data.weeks.length - 1 ? 'esta' : parseIso(w.week_start).toLocaleDateString('pt-BR', { day: 'numeric', month: 'numeric' })}
            </span>
          ))}
        </div>
      </Card>

      <Link to="/historico-treinos" className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-soft text-sm font-bold text-link active:scale-[0.98]">Ver histórico de treinos</Link>
    </div>
  )
}

function MiniStat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <Card className="!p-3">
      <p className="flex items-center justify-center gap-1 text-lg font-extrabold">{icon}{value}</p>
      <p className="text-xs leading-tight text-muted">{label}</p>
    </Card>
  )
}

/** Botão ⓘ que abre uma explicação em linguagem simples. */
function InfoButton({ title, children, label }: { title: string; children: ReactNode; label: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={label} className="-m-2 flex size-10 shrink-0 items-center justify-center rounded-full text-muted active:bg-soft">
        <Info className="size-5" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-3 text-sm text-muted [&_strong]:text-ink">{children}</div>
        <Button className="mt-5" onClick={() => setOpen(false)}>Entendi</Button>
      </Sheet>
    </>
  )
}

/** Quantos dias (já encerrados) ficaram na meta de calorias, do jeito que a meta conta o dia. */
function GoalDaysCard({ inGoal, logged, outliers, goal }: { inGoal: number; logged: number; outliers: number; goal: Goal }) {
  const mode = modeOf(goal)
  const k = goal.kcal
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-soft text-link">
          <Target className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xl font-extrabold">
            {inGoal} de {logged} {logged === 1 ? 'dia' : 'dias'}
          </p>
          <p className="text-sm text-muted">
            {mode === 'max' ? 'até a meta de calorias' : mode === 'min' ? 'com pelo menos a meta de calorias' : 'com calorias perto da meta'}
          </p>
        </div>
        <InfoButton title="Dias na meta de calorias" label="O que são dias na meta de calorias?">
          {mode === 'max' && (
            <>
              <p>Sua meta é para <strong>emagrecer</strong>: o dia conta quando você comeu <strong>até {fmtKcal(k)} kcal</strong>.</p>
              <p>Comer bem menos que isso não é melhor: abaixo de <strong>{fmtKcal(k * LOW_LIMIT)} kcal</strong> avisamos, porque atrapalha a energia, os treinos e a massa muscular.</p>
            </>
          )}
          {mode === 'min' && (
            <>
              <p>Sua meta é para <strong>ganhar massa</strong>: o dia conta quando você comeu <strong>pelo menos {fmtKcal(k)} kcal</strong>.</p>
              <p>Passar muito também não ajuda: acima de <strong>{fmtKcal(k * HIGH_LIMIT)} kcal</strong> avisamos, porque o excesso tende a virar gordura.</p>
            </>
          )}
          {mode === 'range' && (
            <p>
              Sua meta é para <strong>manter o peso</strong>: o dia conta quando você comeu perto dela, entre <strong>{fmtKcal(k * (1 - RANGE))}</strong> e{' '}
              <strong>{fmtKcal(k * (1 + RANGE))} kcal</strong>.
            </p>
          )}
          <p>Só entram os dias já encerrados em que você registrou alguma refeição. Dá para mudar o jeito de contar em Metas diárias.</p>
        </InfoButton>
      </div>
      {outliers > 0 && (
        <p className="rounded-2xl bg-coral/10 px-3 py-2 text-sm">
          {mode === 'max'
            ? `${outliers} ${outliers === 1 ? 'dia ficou' : 'dias ficaram'} bem abaixo da meta (menos de ${fmtKcal(k * LOW_LIMIT)} kcal). Comer pouco demais atrapalha o resultado.`
            : `${outliers} ${outliers === 1 ? 'dia passou' : 'dias passaram'} bem da meta (mais de ${fmtKcal(k * HIGH_LIMIT)} kcal).`}
        </p>
      )}
    </Card>
  )
}

/** Comeu mais ou menos do que gastou na semana, sem jargão. Positivo = comeu menos (déficit). */
function WeekBalanceCard({ balance, days, objective }: { balance: number; days: number; objective: Objective | null }) {
  const ateLess = balance >= 0
  // Cor pela direção do objetivo (para quem quer ganhar, comer a mais é o certo)
  const tone = balanceTone(objective, balance / days)
  const kg = (Math.abs(balance) / 7700).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
  return (
    <Card className="space-y-3">
      <div className="flex items-start gap-3">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-full ${TONE_BG[tone]}`}>
          {ateLess ? <TrendingDown className="size-5" /> : <TrendingUp className="size-5" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted">Balanço da semana</p>
          <p className="text-lg leading-snug font-extrabold">
            Você comeu {fmtKcal(Math.abs(balance))} kcal {ateLess ? 'a menos' : 'a mais'} do que gastou
          </p>
        </div>
        <InfoButton title="Balanço da semana" label="Como funciona o balanço da semana?">
          <p>
            Comparamos <strong>o que você comeu</strong> com <strong>o quanto seu corpo gastou</strong>. O gasto é estimado pelo seu peso, altura,
            idade e por quantas vezes você treina por semana.
          </p>
          <p>
            <strong>Comeu menos do que gastou</strong> (déficit calórico): o corpo usa reservas e a tendência é <strong>perder peso</strong>.
          </p>
          <p>
            <strong>Comeu mais do que gastou</strong> (superávit calórico): a tendência é <strong>ganhar peso</strong>, ou massa muscular se você
            treina força.
          </p>
          <p>
            Só entram os dias que já terminaram e têm refeições registradas. Cerca de 7.700 kcal equivalem a 1 kg de gordura.
          </p>
          <p className="text-xs">É uma estimativa e não substitui a orientação de um nutricionista.</p>
        </InfoButton>
      </div>
      <p className="rounded-xl bg-soft px-3 py-2 text-sm text-muted">
        {ateLess ? 'Isso ajuda a perder' : 'Isso tende a somar'} cerca de <strong className="text-ink">{kg} kg</strong> de gordura · média de{' '}
        {fmtKcal(Math.abs(balance) / days)} kcal por dia em {days} {days === 1 ? 'dia completo' : 'dias completos'}
      </p>
    </Card>
  )
}
