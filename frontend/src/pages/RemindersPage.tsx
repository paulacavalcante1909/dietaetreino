import { motion } from 'framer-motion'
import { Bell, BellOff, ChevronRight, Droplet, Dumbbell, Moon, Plus, Scale, Share, UtensilsCrossed, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Alert, BackButton, Button, Card, Spinner } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { disablePush, enablePush, pushState, type PushState } from '../lib/push'

interface Settings {
  meals: boolean
  meals_lead: number
  missed_meal: boolean
  water: boolean
  water_times: string[]
  workout: boolean
  workout_time: string | null
  workout_lead: number
  workout_risk: boolean
  weigh_in: boolean
  weigh_day: number
  weigh_time: string
  night_summary: boolean
  quiet_start: string
  quiet_end: string
  daily_limit: number
}

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const WEEKDAY_NAMES = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']

/** Ajustes → Lembretes: ativar neste aparelho e escolher o que lembrar (cada um só chega se ainda fizer sentido). */
export function RemindersPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [s, setS] = useState<Settings | null>(null)
  const [publicKey, setPublicKey] = useState<string | null>(null)
  const [available, setAvailable] = useState(true)
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const pending = useRef<Partial<Settings>>({})
  const timer = useRef<number>(undefined)

  useEffect(() => {
    api<{ settings: Settings; public_key: string | null; available: boolean }>('/notifications/settings').then((r) => {
      setS(r.settings)
      setPublicKey(r.public_key)
      setAvailable(r.available)
    })
    pushState().then(setState)
  }, [])

  // Salva sozinho (junta mudanças rápidas num envio só)
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => {
    setS((old) => (old ? { ...old, [k]: v } : old))
    pending.current = { ...pending.current, [k]: v }
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const body = pending.current
      pending.current = {}
      api('/notifications/settings', { method: 'PUT', body }).catch((e) => toast({ text: (e as ApiError).message }))
    }, 500)
  }

  const enable = async () => {
    if (!publicKey) return
    setBusy(true)
    try {
      const next = await enablePush(publicKey)
      setState(next)
      if (next === 'on') toast({ text: 'Lembretes ativados neste aparelho 🔔' })
    } catch {
      toast({ text: 'Não foi possível ativar. Tente de novo.' })
    } finally {
      setBusy(false)
    }
  }

  const disable = async () => {
    setBusy(true)
    await disablePush()
    setState('off')
    setBusy(false)
    toast({ text: 'Lembretes desligados neste aparelho' })
  }

  if (!s || !state) return <Spinner />
  const on = state === 'on'

  return (
    <div className="safe-top mx-auto max-w-lg space-y-5 px-5 pt-4 pb-10">
      <header className="flex items-center gap-3">
        <BackButton onClick={() => navigate(-1)} />
        <h1 className="text-xl font-bold">Lembretes</h1>
      </header>

      {!available && <Alert>Os lembretes ainda não estão disponíveis no servidor.</Alert>}

      {/* Este aparelho */}
      <Card className="!p-4">
        <div className="flex items-center gap-3">
          <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${on ? 'bg-primary text-white' : 'bg-soft text-muted'}`}>
            {on ? <Bell className="size-5" /> : <BellOff className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-bold">{on ? 'Ativados neste aparelho' : 'Desligados neste aparelho'}</p>
            <p className="text-xs text-muted">Cada lembrete só chega se ainda fizer sentido.</p>
          </div>
        </div>
        <div className="mt-4">
          {state === 'ios-install' ? (
            <p className="rounded-2xl bg-soft p-3 text-sm">
              No iPhone, os lembretes funcionam com o app instalado: toque em <Share className="inline size-4 align-text-bottom" /> <strong>Compartilhar</strong> → <strong>Adicionar à Tela de Início</strong> e abra o app por lá.
            </p>
          ) : state === 'unsupported' ? (
            <p className="rounded-2xl bg-soft p-3 text-sm">Este navegador não recebe lembretes. No Android, use o Chrome; no iPhone, instale o app na Tela de Início.</p>
          ) : state === 'denied' ? (
            <p className="rounded-2xl bg-soft p-3 text-sm">As notificações estão bloqueadas para o app. Libere nas configurações do celular (Notificações → Dieta & Treino) e volte aqui.</p>
          ) : on ? (
            <Button variant="ghost" onClick={disable} loading={busy}>
              <BellOff className="size-5" /> Desligar neste aparelho
            </Button>
          ) : (
            <Button onClick={enable} loading={busy} disabled={!available}>
              <Bell className="size-5" /> Ativar lembretes
            </Button>
          )}
        </div>
      </Card>

      <div className={`space-y-5 transition-opacity ${on ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!on}>
        <Section icon={<UtensilsCrossed className="size-4" />} title="Refeições">
          <ToggleRow label="Antes de cada refeição" hint="Usa os horários de Refeições do dia" value={s.meals} onChange={(v) => set('meals', v)}>
            <SubRow label="Avisar">
              <Segmented options={[5, 10, 15, 30]} value={s.meals_lead} onChange={(v) => set('meals_lead', v)} format={(n) => `${n} min`} />
            </SubRow>
            <Link to="/refeicoes" className="flex items-center justify-between rounded-xl bg-surface px-3 py-2.5 text-sm font-semibold text-link active:scale-[0.98]">
              Horários das refeições <ChevronRight className="size-4" />
            </Link>
          </ToggleRow>
          <ToggleRow label="Refeição esquecida" hint="1 h depois do horário, se nada foi registrado" value={s.missed_meal} onChange={(v) => set('missed_meal', v)} />
        </Section>

        <Section icon={<Droplet className="size-4" />} title="Água">
          <ToggleRow label="Lembrar de beber água" hint="Só se estiver atrás da meta naquele horário" value={s.water} onChange={(v) => set('water', v)}>
            <p className="text-xs font-semibold text-muted">Confiro sua água nestes horários</p>
            <TimesEditor times={s.water_times} onChange={(v) => set('water_times', v)} />
          </ToggleRow>
        </Section>

        <Section icon={<Dumbbell className="size-4" />} title="Treino">
          <ToggleRow label="Hora do treino" hint="Todos os dias, se ainda não treinou" value={s.workout} onChange={(v) => set('workout', v)}>
            <SubRow label="Horário do treino">
              <TimeInput value={s.workout_time ?? '18:30'} onChange={(v) => set('workout_time', v)} label="Horário do treino" big />
            </SubRow>
            <SubRow label="Avisar">
              <Segmented options={[0, 10, 30]} value={s.workout_lead} onChange={(v) => set('workout_lead', v)} format={(n) => (n === 0 ? 'Na hora' : `${n} min antes`)} />
            </SubRow>
          </ToggleRow>
          <ToggleRow label="Treino em risco" hint="Sábado, se faltam treinos para a meta · 20h, se a sequência vai quebrar" value={s.workout_risk} onChange={(v) => set('workout_risk', v)} />
        </Section>

        <Section icon={<Scale className="size-4" />} title="Peso e resumo">
          <ToggleRow label="Pesagem semanal" hint={`Toda ${WEEKDAY_NAMES[s.weigh_day]} às ${s.weigh_time}`} value={s.weigh_in} onChange={(v) => set('weigh_in', v)}>
            <SubRow label="Dia">
              <div className="grid grid-cols-7 gap-1 rounded-xl bg-surface p-1">
                {WEEKDAYS.map((d, i) => (
                  <button key={i} onClick={() => set('weigh_day', i)} aria-pressed={s.weigh_day === i} aria-label={WEEKDAY_NAMES[i]} className={`h-8 rounded-lg text-xs font-bold transition-colors ${s.weigh_day === i ? 'bg-primary text-white' : 'text-muted'}`}>
                    {d}
                  </button>
                ))}
              </div>
            </SubRow>
            <SubRow label="Horário">
              <TimeInput value={s.weigh_time} onChange={(v) => set('weigh_time', v)} label="Horário da pesagem" big />
            </SubRow>
          </ToggleRow>
          <ToggleRow label="Resumo da noite" hint="21h: calorias e proteína do dia" value={s.night_summary} onChange={(v) => set('night_summary', v)} />
        </Section>

        <Section icon={<Moon className="size-4" />} title="Sem exagero">
          <div className="space-y-2 px-4 py-3">
            <span className="block">
              <span className="block text-sm font-semibold">Não perturbe</span>
              <span className="block text-xs text-muted">Nada chega nesse intervalo</span>
            </span>
            <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm text-muted">
              <TimeInput value={s.quiet_start} onChange={(v) => set('quiet_start', v)} label="Início do não perturbe" big />
              até
              <TimeInput value={s.quiet_end} onChange={(v) => set('quiet_end', v)} label="Fim do não perturbe" big />
            </span>
          </div>
        </Section>
      </div>
    </div>
  )
}

function Section({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold tracking-wider text-muted uppercase">
        <span className="text-link">{icon}</span> {title}
      </h2>
      <div className="divide-y divide-line rounded-2xl bg-soft">{children}</div>
    </section>
  )
}

function ToggleRow({ label, hint, value, onChange, children }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <div className="px-4 py-3">
      <div className="flex items-center justify-between gap-4">
        <span className="min-w-0">
          <span className="block text-sm font-semibold">{label}</span>
          <span className="block text-xs text-muted">{hint}</span>
        </span>
        <button
          role="switch"
          aria-checked={value}
          aria-label={label}
          onClick={() => onChange(!value)}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${value ? 'bg-primary' : 'bg-line'}`}
        >
          <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 35 }} className={`absolute top-1 size-5 rounded-full bg-white shadow ${value ? 'right-1' : 'left-1'}`} />
        </button>
      </div>
      {value && children && <div className="mt-3 space-y-3 border-t border-line/60 pt-3">{children}</div>}
    </div>
  )
}

/** Subitem dentro de um lembrete ligado: rótulo pequeno em cima, controle embaixo */
function SubRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-1.5 text-xs font-semibold text-muted">{label}</p>
      {children}
    </div>
  )
}

/** Seletor de uma opção (largura toda, como abas) */
function Segmented({ options, value, onChange, format }: { options: number[]; value: number; onChange: (v: number) => void; format: (n: number) => string }) {
  return (
    <div className="flex gap-1 rounded-xl bg-surface p-1" role="radiogroup">
      {options.map((n) => (
        <button key={n} role="radio" aria-checked={value === n} onClick={() => onChange(n)} className={`h-9 flex-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${value === n ? 'bg-primary text-white' : 'text-muted'}`}>
          {format(n)}
        </button>
      ))}
    </div>
  )
}

function TimeInput({ value, onChange, label, big }: { value: string; onChange: (v: string) => void; label: string; big?: boolean }) {
  return (
    <input
      type="time"
      aria-label={label}
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      className={`rounded-xl bg-surface px-3 font-semibold text-ink outline-none focus:ring-2 focus:ring-orchid/40 ${big ? 'h-11 w-full text-base' : 'h-9 w-28 text-sm'}`}
    />
  )
}

/** Horários da água: tirar (×) ou "+ Horário" (abre um campo de hora com Adicionar/Cancelar) */
function TimesEditor({ times, onChange }: { times: string[]; onChange: (v: string[]) => void }) {
  const [adding, setAdding] = useState<string | null>(null)
  // Sugestão: 2 h depois do último horário (ou 10:00)
  const suggest = () => {
    const last = times[times.length - 1]
    if (!last) return '10:00'
    const h = Math.min(23, Number(last.slice(0, 2)) + 2)
    return `${String(h).padStart(2, '0')}:${last.slice(3, 5)}`
  }
  const confirm = () => {
    if (adding && !times.includes(adding)) onChange([...times, adding].sort())
    setAdding(null)
  }

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-4 gap-1.5">
        {times.map((t) => (
          <span key={t} className="flex h-9 items-center justify-between rounded-xl bg-surface pl-2.5 text-sm font-semibold">
            {t}
            <button onClick={() => onChange(times.filter((x) => x !== t))} aria-label={`Tirar ${t}`} disabled={times.length === 1} className="flex size-8 items-center justify-center text-muted disabled:opacity-30">
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        {times.length < 8 && adding === null && (
          <button onClick={() => setAdding(suggest())} className="flex h-9 items-center justify-center gap-1 rounded-xl border border-dashed border-primary/50 text-sm font-semibold text-link active:scale-95">
            <Plus className="size-4" /> Horário
          </button>
        )}
      </div>
      {adding !== null && (
        <div className="flex items-center gap-2 rounded-xl bg-surface p-1.5">
          <input type="time" aria-label="Novo horário" autoFocus value={adding} onChange={(e) => setAdding(e.target.value)} className="h-9 min-w-0 flex-1 rounded-lg bg-soft px-3 text-sm font-semibold text-ink outline-none" />
          <button onClick={confirm} disabled={!adding || times.includes(adding)} className="h-9 rounded-lg bg-primary px-3 text-sm font-semibold text-white disabled:opacity-40">Adicionar</button>
          <button onClick={() => setAdding(null)} aria-label="Cancelar" className="flex size-9 items-center justify-center rounded-lg text-muted"><X className="size-4" /></button>
        </div>
      )}
    </div>
  )
}
