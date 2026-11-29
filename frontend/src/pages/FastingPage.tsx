import { AlertTriangle, Bell, ChevronDown, Coffee, Droplet, Hourglass, Lightbulb, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ask } from '../components/Dialog'
import { notifyChanged } from '../components/Layout'
import { Ring } from '../components/Ring'
import { useToast } from '../components/Toast'
import { Alert, BackButton, Button, Card, Spinner } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { clockOf, duration, PLAN_INFO, windowEnd, type FastingData } from '../lib/fasting'

const WD = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

/** Quem não deve fazer sem orientação (mostrado antes de ativar e sempre acessível depois) */
function SafetyList() {
  return (
    <ul className="space-y-1.5 text-sm">
      {[
        'Gestantes e lactantes',
        'Menores de 18 anos',
        'Diabetes, principalmente com remédio que baixa a glicose',
        'Histórico de transtorno alimentar',
        'Uso de remédios para pressão, diuréticos ou anticoagulantes',
        'Uso de canetas para emagrecer (Ozempic, Mounjaro…)',
      ].map((t) => (
        <li key={t} className="flex gap-2">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-coral" /> {t}
        </li>
      ))}
    </ul>
  )
}

/** Jejum intermitente: ativar (com aviso), situação agora, ajustes de horário, histórico e dicas. */
export function FastingPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [data, setData] = useState<FastingData | null>(null)
  const [plan, setPlan] = useState('16:8')
  const [start, setStart] = useState('12:00')
  const [accepted, setAccepted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const [adjust, setAdjust] = useState<'start' | 'break' | null>(null)
  const [adjustAt, setAdjustAt] = useState('')
  const [safety, setSafety] = useState(false)

  const apply = (d: FastingData) => {
    setData(d)
    setPlan(d.settings.plan)
    setStart(d.settings.window_start)
  }

  useEffect(() => {
    api<FastingData>('/fasting').then(apply)
  }, [])

  const save = async (body: Record<string, unknown>) => {
    setError(null)
    try {
      apply(await api<FastingData>('/fasting', { method: 'PUT', body }))
      notifyChanged()
      return true
    } catch (e) {
      setError(e as ApiError)
      return false
    }
  }

  const enable = async () => {
    setBusy(true)
    if (await save({ enabled: true, accept: accepted || undefined, plan, window_start: start })) toast({ text: 'Jejum ativado ✓ Ele começa sozinho no seu último registro.' })
    setBusy(false)
  }

  const disable = async () => {
    if (!(await ask({ title: 'Desativar o jejum?', text: 'O cartão, os avisos e os lembretes somem. O histórico fica guardado.', confirmLabel: 'Desativar' }))) return
    await save({ enabled: false })
  }

  // "Parei de comer" / "Quebrei o jejum" agora ou num horário escolhido
  const mark = async (kind: 'start' | 'break', at: Date) => {
    try {
      apply(await api<FastingData>('/fasting/markers', { method: 'POST', body: { kind, at: at.toISOString() } }))
      notifyChanged()
      setAdjust(null)
      toast({ text: kind === 'start' ? 'Jejum iniciado ✓' : 'Jejum encerrado ✓' })
    } catch (e) {
      toast({ text: (e as ApiError).message })
    }
  }
  const markAt = (kind: 'start' | 'break') => {
    // Horário escolhido: hoje, ou ontem se ficar no futuro
    const [h, m] = adjustAt.split(':').map(Number)
    const d = new Date()
    d.setHours(h, m, 0, 0)
    if (d.getTime() > Date.now() + 60_000) d.setDate(d.getDate() - 1)
    mark(kind, d)
  }
  const unmark = async (id: number) => {
    apply(await api<FastingData>(`/fasting/markers/${id}`, { method: 'DELETE' }))
    notifyChanged()
  }

  if (!data) return <Spinner />
  const { settings, status, history } = data

  // ---------- Ainda não ativou: explicar, escolher plano e aceitar o aviso ----------
  if (!settings.enabled) {
    return (
      <Page title="Jejum intermitente" onBack={() => navigate(-1)}>
        <Card className="!p-4">
          <div className="flex gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-link"><Hourglass className="size-5" /></span>
            <div>
              <p className="font-bold">Começa e termina sozinho</p>
              <p className="text-sm text-muted">O jejum começa no seu último registro do dia e termina no primeiro do dia seguinte. Esqueceu de registrar? Dá para ajustar o horário.</p>
            </div>
          </div>
        </Card>

        <PlanPicker plans={data.plans} plan={plan} setPlan={setPlan} start={start} setStart={setStart} />

        <div className="rounded-2xl border border-coral/40 bg-coral/5 p-4">
          <p className="mb-2 flex items-center gap-2 font-bold"><AlertTriangle className="size-5 text-coral" /> Antes de começar</p>
          <p className="mb-3 text-sm text-muted">O jejum não é indicado sem orientação de um médico ou nutricionista para:</p>
          <SafetyList />
          <label className="mt-4 flex items-start gap-3 rounded-xl bg-surface p-3">
            <input type="checkbox" checked={accepted || settings.accepted} onChange={(e) => setAccepted(e.target.checked)} className="mt-0.5 size-5 accent-[var(--color-primary)]" />
            <span className="text-sm">Li e entendi. Não estou em nenhum desses casos ou tenho acompanhamento profissional.</span>
          </label>
        </div>

        {error && <Alert>{error.field('accept') ?? error.message}</Alert>}
        <Button onClick={enable} loading={busy} disabled={!accepted && !settings.accepted}>
          <Hourglass className="size-5" /> Ativar jejum
        </Button>
      </Page>
    )
  }

  // ---------- Ativo ----------
  const fasting = status?.state === 'fasting'
  const target = fasting ? status.target_hours * 60 : 0
  const logged = history.filter((h) => h.hours !== null)
  const avg = logged.length ? logged.reduce((a, h) => a + (h.hours ?? 0), 0) / logged.length : 0
  const week = history.slice(-7)
  const maxH = Math.max(Number(settings.plan.split(':')[0]) + 2, ...week.map((h) => h.hours ?? 0))

  return (
    <Page title="Jejum intermitente" onBack={() => navigate(-1)}>
      {/* Agora */}
      <Card className="!p-5 text-center">
        {status && fasting ? (
          <>
            <div className="flex justify-center">
              <Ring value={Math.min(status.elapsed_minutes, target)} max={target} size={150} stroke={10} color="var(--color-primary)">
                <span className="font-display text-2xl font-semibold">{duration(status.elapsed_minutes)}</span>
                <span className="text-xs text-muted">de {status.target_hours} h</span>
              </Ring>
            </div>
            <p className="mt-3 font-bold">{status.elapsed_minutes >= target ? 'Meta batida! 🎉' : 'Em jejum'}</p>
            <p className="text-sm text-muted">
              desde {clockOf(status.since)} · meta {clockOf(status.goal_at)}
              <br />
              {status.window_open ? 'Janela aberta: pode comer quando quiser' : status.next_window ? `Janela abre ${clockOf(status.next_window)}` : ''}
            </p>
          </>
        ) : status ? (
          <>
            <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-soft text-link"><Coffee className="size-7" /></span>
            <p className="mt-3 font-bold">Janela de alimentação aberta</p>
            <p className="text-sm text-muted">até {clockOf(status.window_end)} · o jejum começa sozinho no seu último registro</p>
          </>
        ) : null}

        {/* Ações manuais */}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {fasting ? (
            <Button variant="ghost" onClick={() => mark('break', new Date())}>Quebrei agora</Button>
          ) : (
            <Button variant="ghost" onClick={() => mark('start', new Date())}>Parei de comer</Button>
          )}
          <Button
            variant="ghost"
            onClick={() => {
              setAdjust('start')
              setAdjustAt(new Date().toTimeString().slice(0, 5))
            }}
          >
            {fasting ? 'Ajustar início' : 'Parei antes'}
          </Button>
        </div>
        {adjust && (
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-soft p-2 text-left">
            <span className="flex-1 pl-1 text-sm">{fasting ? 'Meu jejum começou às' : 'Parei de comer às'}</span>
            <input type="time" value={adjustAt} onChange={(e) => setAdjustAt(e.target.value)} className="h-9 w-28 rounded-lg bg-surface px-2 text-sm font-semibold outline-none" />
            <button onClick={() => markAt(adjust)} disabled={!adjustAt} className="h-9 rounded-lg bg-primary px-3 text-sm font-semibold text-white">OK</button>
            <button onClick={() => setAdjust(null)} aria-label="Cancelar" className="flex size-9 items-center justify-center text-muted"><X className="size-4" /></button>
          </div>
        )}
        {data.markers.length > 0 && (
          <ul className="mt-3 space-y-1 text-left text-xs text-muted">
            {data.markers.map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-lg bg-soft px-3 py-1.5">
                <span>{m.kind === 'start' ? 'Início do jejum' : 'Quebrei o jejum'} · {clockOf(m.at)} · ajustado</span>
                <button onClick={() => unmark(m.id)} aria-label="Remover" className="flex size-6 items-center justify-center"><X className="size-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* Semana */}
      <Card className="!p-4">
        <div className="mb-3 flex items-baseline justify-between">
          <p className="text-sm font-bold">Últimos 7 dias</p>
          {logged.length > 0 && <p className="text-xs text-muted">média {avg.toFixed(1).replace('.', ',')} h · {history.filter((h) => h.met).length} de {logged.length} na meta</p>}
        </div>
        <div className="relative flex h-28 items-end gap-2">
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-muted/40" style={{ bottom: `${(Number(settings.plan.split(':')[0]) / maxH) * 100}%` }} />
          {week.map((h) => (
            <div key={h.date} className="flex h-full flex-1 flex-col items-center justify-end">
              {h.hours !== null && <span className="mb-0.5 text-[10px] font-semibold text-muted">{Math.round(h.hours)}h</span>}
              <div className="w-full rounded-t-md" style={{ height: `${Math.max(((h.hours ?? 0) / maxH) * 100, 3)}%`, background: h.met ? 'var(--color-primary)' : 'var(--color-line)' }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2">
          {week.map((h) => (
            <span key={h.date} className="flex-1 text-center text-xs font-semibold text-muted">{WD[new Date(`${h.date}T12:00`).getDay()]}</span>
          ))}
        </div>
      </Card>

      <PlanPicker
        plans={data.plans}
        plan={plan}
        setPlan={(p) => {
          setPlan(p)
          save({ plan: p })
        }}
        start={start}
        setStart={(s) => {
          setStart(s)
          save({ window_start: s })
        }}
      />

      {/* Dicas gerais (sem "fases" com horário: a base científica para isso é fraca) */}
      <section className="space-y-2">
        <h2 className="flex items-center gap-1.5 px-1 text-xs font-bold tracking-wider text-muted uppercase"><Lightbulb className="size-4 text-link" /> Dicas</h2>
        <div className="space-y-2 rounded-2xl bg-soft p-4 text-sm">
          <p className="flex gap-2"><Droplet className="mt-0.5 size-4 shrink-0 text-water" /> Água, café e chá sem açúcar não quebram o jejum.</p>
          <p>A fome costuma vir em ondas e passar. Um copo d'água ajuda.</p>
          <p>Na janela, capriche: proteína, verduras e fibras seguram a fome por mais tempo.</p>
          <p>Comece mais curto (12 h ou 14 h) e aumente aos poucos.</p>
          <p>Se sentir tontura, fraqueza ou mal-estar, coma algo e converse com um profissional.</p>
        </div>
      </section>

      <Link to="/lembretes" className="flex items-center gap-3 rounded-2xl bg-soft p-4 text-sm font-semibold text-link active:scale-[0.98]">
        <Bell className="size-5" /> Lembretes do jejum
      </Link>

      <div className="rounded-2xl bg-soft">
        <button onClick={() => setSafety((v) => !v)} className="flex w-full items-center justify-between p-4 text-left text-sm font-semibold">
          <span className="flex items-center gap-2"><AlertTriangle className="size-4 text-coral" /> Quem não deve fazer sem orientação</span>
          <ChevronDown className={`size-4 transition-transform ${safety ? 'rotate-180' : ''}`} />
        </button>
        {safety && <div className="px-4 pb-4"><SafetyList /></div>}
      </div>

      <button onClick={disable} className="w-full py-2 text-sm font-semibold text-muted">Desativar jejum</button>
    </Page>
  )
}

function Page({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className="safe-top mx-auto max-w-lg space-y-4 px-5 pt-4 pb-10">
      <header className="flex items-center gap-3">
        <BackButton onClick={onBack} />
        <h1 className="text-xl font-bold">{title}</h1>
      </header>
      {children}
    </div>
  )
}

function PlanPicker({ plans, plan, setPlan, start, setStart }: { plans: string[]; plan: string; setPlan: (p: string) => void; start: string; setStart: (s: string) => void }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Plano</h2>
      <div className="space-y-3 rounded-2xl bg-soft p-4">
        <div className="grid grid-cols-5 gap-1 rounded-xl bg-surface p-1" role="radiogroup" aria-label="Plano de jejum">
          {plans.map((p) => (
            <button key={p} role="radio" aria-checked={plan === p} onClick={() => setPlan(p)} className={`h-10 rounded-lg text-sm font-bold transition-colors ${plan === p ? 'bg-primary text-white' : 'text-muted'}`}>
              {p}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">
          <strong className="text-ink">{plan.split(':')[0]} h de jejum</strong> e {plan.split(':')[1]} h para comer · {PLAN_INFO[plan]}
        </p>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold">Janela de alimentação</span>
          <span className="flex items-center gap-2 text-sm text-muted">
            <input type="time" aria-label="Início da janela" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className="h-10 w-28 rounded-xl bg-surface px-2 font-semibold text-ink outline-none" />
            até <strong className="text-ink">{windowEnd(start, plan)}</strong>
          </span>
        </div>
      </div>
    </section>
  )
}
