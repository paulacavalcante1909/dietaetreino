import { CalendarClock, Flame, Pencil, Target, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useModules } from '../lib/modules'
import { api, ApiError } from '../lib/api'
import { dateBr, kg, signedKg, verdictLine, type GoalPlan, type WeightGoalData } from '../lib/weightGoal'
import { ask } from './Dialog'
import { notifyChanged } from './Layout'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { Alert, Button, Card, Field } from './ui'

/** Progresso → Peso: definir a meta (com simulação ao vivo) e acompanhar "devo continuar assim?". */
export function WeightGoalCard({ data, onChanged }: { data: WeightGoalData; onChanged: () => void }) {
  const toast = useToast()
  const { has } = useModules()
  const [editing, setEditing] = useState(false)
  const { goal, status } = data

  if (!goal || !status) {
    return (
      <>
        <button onClick={() => setEditing(true)} className="flex w-full items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-primary/40 p-4 text-left active:scale-[0.99]">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-link"><Target className="size-5" /></span>
          <span>
            <span className="block font-bold">Definir meta de peso</span>
            <span className="block text-sm text-muted">Ex.: 60 kg até janeiro. Eu digo se você está no caminho.</span>
          </span>
        </button>
        <GoalSheet open={editing} current={data.current_kg} onClose={() => setEditing(false)} onSaved={onChanged} />
      </>
    )
  }

  const v = verdictLine(status, goal)
  const pct = Math.round(status.progress * 100)
  const lose = goal.target_kg < goal.start_kg

  const applyKcal = async () => {
    if (!status.suggested_kcal) return
    try {
      const r = await api<{ previous: Record<string, unknown> }>('/weight-goal/apply-calories', { method: 'POST', body: { kcal: status.suggested_kcal } })
      notifyChanged()
      onChanged()
      toast({
        text: `Meta de calorias: ${status.suggested_kcal} kcal ✓`,
        action: { label: 'Desfazer', run: () => api('/goals', { method: 'POST', body: r.previous }).then(() => { notifyChanged(); onChanged() }).catch(() => {}) },
      })
    } catch (e) {
      toast({ text: (e as ApiError).message })
    }
  }

  const remove = async () => {
    if (!(await ask({ title: 'Remover a meta de peso?', confirmLabel: 'Remover', danger: true }))) return
    await api('/weight-goal', { method: 'DELETE' })
    onChanged()
  }

  return (
    <Card className="!p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold tracking-wider text-muted uppercase">Meta de peso</p>
          <p className="font-display text-xl font-semibold">{kg(goal.target_kg)} kg <span className="text-sm font-normal text-muted">até {dateBr(goal.target_date)}</span></p>
        </div>
        <div className="flex gap-1">
          <button onClick={() => setEditing(true)} aria-label="Mudar meta" className="flex size-9 items-center justify-center rounded-full bg-soft text-link"><Pencil className="size-4" /></button>
          <button onClick={remove} aria-label="Remover meta" className="flex size-9 items-center justify-center rounded-full bg-soft text-muted"><Trash2 className="size-4" /></button>
        </div>
      </div>

      {/* Progresso: quanto já foi do total */}
      <div className="mb-1 flex items-baseline justify-between text-sm">
        <span><strong>{signedKg(status.done_kg)}</strong> <span className="text-muted">de {signedKg(status.total_kg)} kg</span></span>
        <span className="text-muted">{status.days_left > 0 ? `faltam ${status.weeks_left >= 2 ? `${Math.round(status.weeks_left)} semanas` : `${status.days_left} dias`}` : ''}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-gradient-to-r from-orchid to-primary transition-all" style={{ width: `${Math.max(pct, 2)}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">de {kg(goal.start_kg)} kg ({dateBr(goal.start_date)}) · hoje {kg(status.current_kg)} kg (tendência)</p>

      {/* Veredito */}
      <div className={`mt-4 rounded-2xl p-3 ${status.verdict === 'on_track' || status.verdict === 'reached' ? 'bg-primary/10' : 'bg-soft'}`}>
        <p className="font-bold">{v.emoji} {v.title}</p>
        <p className="text-sm text-muted">{v.text}</p>
        {status.verdict === 'slow' && status.kcal_day !== undefined && (
          <ul className="mt-2 space-y-1 text-sm">
            <li className="flex items-center gap-2"><Flame className="size-4 shrink-0 text-coral" /> Para chegar: <strong>{Math.abs(status.kcal_day)} kcal {status.kcal_day < 0 ? 'a menos' : 'a mais'} por dia</strong></li>
            {lose && status.extra_workouts ? <li className="flex items-center gap-2"><CalendarClock className="size-4 shrink-0 text-link" /> ou <strong>+{status.extra_workouts} {status.extra_workouts === 1 ? 'treino' : 'treinos'} por semana</strong></li> : null}
          </ul>
        )}
        {status.verdict === 'too_fast' && status.kcal_day !== undefined && (
          <p className="mt-2 text-sm">Pode comer <strong>~{Math.abs(status.kcal_day)} kcal {status.kcal_day > 0 ? 'a mais' : 'a menos'} por dia</strong> e ainda chegar na meta.</p>
        )}
        {status.verdict === 'few_data' && (
          <p className="mt-2 text-xs text-muted">Esta semana: {status.weigh_ins} {status.weigh_ins === 1 ? 'pesagem' : 'pesagens'} em 2 semanas{has('food') ? ` · refeições registradas em ${status.logged_days} de 7 dias` : ''}.</p>
        )}
        {status.suggested_kcal && has('food') && (
          <Button variant="ghost" className="mt-3" onClick={applyKcal}>Ajustar minha meta de calorias para {status.suggested_kcal} kcal</Button>
        )}
      </div>

      <GoalSheet open={editing} current={data.current_kg} initial={{ target: goal.target_kg, date: goal.target_date }} onClose={() => setEditing(false)} onSaved={onChanged} />
    </Card>
  )
}

/** Definir/mudar a meta: peso alvo + data, com a simulação ao vivo do que isso pede */
function GoalSheet({ open, current, initial, onClose, onSaved }: { open: boolean; current: number | null; initial?: { target: number; date: string }; onClose: () => void; onSaved: () => void }) {
  const toast = useToast()
  const defDate = new Date(Date.now() + 56 * 864e5).toLocaleDateString('sv-SE')
  const [target, setTarget] = useState(initial ? String(initial.target).replace('.', ',') : '')
  const [date, setDate] = useState(initial?.date ?? defDate)
  const [plan, setPlan] = useState<GoalPlan | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [saving, setSaving] = useState(false)
  const t = Number(target.replace(',', '.'))

  // Simulação ao vivo (com uma pequena pausa enquanto digita)
  useEffect(() => {
    if (!open || !(t >= 30) || !date) {
      setPlan(null)
      return
    }
    const id = setTimeout(() => {
      api<{ plan: GoalPlan }>('/weight-goal/preview', { method: 'POST', body: { target_kg: t, target_date: date } })
        .then((r) => {
          setPlan(r.plan)
          setError(null)
        })
        .catch((e) => {
          setPlan(null)
          setError(e as ApiError)
        })
    }, 350)
    return () => clearTimeout(id)
  }, [open, t, date])

  const save = async () => {
    setSaving(true)
    try {
      await api('/weight-goal', { method: 'POST', body: { target_kg: t, target_date: date } })
      toast({ text: 'Meta de peso definida ✓' })
      onClose()
      onSaved()
      notifyChanged()
    } catch (e) {
      setError(e as ApiError)
    } finally {
      setSaving(false)
    }
  }

  const levelInfo = plan ? { ok: ['✅', 'Ritmo saudável'], hard: ['⚠️', 'Puxado, mas possível'], no: ['⛔', 'Rápido demais, não recomendado'] }[plan.level] : null

  return (
    <Sheet open={open} onClose={onClose} title="Meta de peso">
      <div className="space-y-4">
        {current === null ? (
          <Alert>Registre seu peso de hoje primeiro, para eu calcular o caminho.</Alert>
        ) : (
          <p className="text-sm text-muted">Hoje: <strong className="text-ink">{kg(current)} kg</strong> (tendência)</p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quero chegar a" name="target_kg" inputMode="decimal" suffix="kg" placeholder="ex.: 60" value={target} onChange={(e) => setTarget(e.target.value.replace(/[^\d.,]/g, ''))} />
          <Field label="Até" name="target_date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>

        {error && <Alert>{error.field('target_kg') ?? error.field('target_date') ?? error.message}</Alert>}

        {plan && levelInfo && (
          <div className="space-y-2 rounded-2xl bg-soft p-4 text-sm">
            <p><strong>{signedKg(plan.delta_kg)} kg</strong> em {plan.weeks >= 2 ? `${Math.round(plan.weeks)} semanas` : `${Math.round(plan.weeks * 7)} dias`} · ~{kg(Math.abs(plan.rate_kg_week))} kg por semana</p>
            <p>Isso pede <strong>~{Math.abs(plan.kcal_day)} kcal {plan.kcal_day < 0 ? 'a menos' : 'a mais'} por dia</strong> do que você gasta.</p>
            <p className="font-semibold">{levelInfo[0]} {levelInfo[1]}</p>
            {plan.level === 'no' && plan.suggested_date && (
              <button onClick={() => setDate(plan.suggested_date!)} className="font-semibold text-link">Usar uma data realista: {dateBr(plan.suggested_date)}</button>
            )}
            {plan.below_healthy && <p className="text-coral">Abaixo do peso saudável para a sua altura (mínimo {kg(plan.min_healthy_kg!)} kg).</p>}
          </div>
        )}

        <p className="text-xs text-muted">Gestantes, menores de 18 anos e quem usa caneta para emagrecer: converse com seu médico antes.</p>
        <Button onClick={save} loading={saving} disabled={!plan || plan.below_healthy || current === null}>Salvar meta</Button>
      </div>
    </Sheet>
  )
}
