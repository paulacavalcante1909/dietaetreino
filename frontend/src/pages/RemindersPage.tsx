import { motion } from 'framer-motion'
import { Bell, BellOff, Droplet, Dumbbell, Moon, Scale, Share, UtensilsCrossed, X } from 'lucide-react'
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

  const test = async () => {
    try {
      await api('/notifications/test', { method: 'POST' })
      toast({ text: 'Enviada! Deve chegar em alguns segundos.' })
    } catch (e) {
      toast({ text: (e as ApiError).message })
    }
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
            <div className="grid grid-cols-2 gap-2">
              <Button variant="ghost" onClick={test}>Testar</Button>
              <Button variant="ghost" onClick={disable} loading={busy}>Desligar</Button>
            </div>
          ) : (
            <Button onClick={enable} loading={busy} disabled={!available}>
              <Bell className="size-5" /> Ativar lembretes
            </Button>
          )}
        </div>
      </Card>

      <div className={`space-y-5 transition-opacity ${on ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!on}>
        <Section icon={<UtensilsCrossed className="size-4" />} title="Refeições">
          <ToggleRow label="Antes de cada refeição" hint={`Usa os horários de Refeições do dia · ${s.meals_lead} min antes`} value={s.meals} onChange={(v) => set('meals', v)}>
            <Chips options={[5, 10, 15, 30]} value={s.meals_lead} onChange={(v) => set('meals_lead', v)} suffix=" min antes" />
            <Link to="/refeicoes" className="block pt-1 text-xs font-semibold text-link">Ver horários das refeições</Link>
          </ToggleRow>
          <ToggleRow label="Refeição esquecida" hint="1 h depois do horário, se nada foi registrado" value={s.missed_meal} onChange={(v) => set('missed_meal', v)} />
        </Section>

        <Section icon={<Droplet className="size-4" />} title="Água">
          <ToggleRow label="Lembrar de beber água" hint="Só se estiver atrás da meta naquele horário" value={s.water} onChange={(v) => set('water', v)}>
            <TimesEditor times={s.water_times} onChange={(v) => set('water_times', v)} />
          </ToggleRow>
        </Section>

        <Section icon={<Dumbbell className="size-4" />} title="Treino">
          <ToggleRow label="Hora do treino" hint="Todos os dias, se ainda não treinou" value={s.workout} onChange={(v) => set('workout', v)}>
            <div className="flex items-center gap-2">
              <TimeInput value={s.workout_time ?? '18:30'} onChange={(v) => set('workout_time', v)} label="Horário do treino" />
              <Chips options={[0, 10, 30]} value={s.workout_lead} onChange={(v) => set('workout_lead', v)} format={(n) => (n === 0 ? 'na hora' : `${n} min antes`)} />
            </div>
          </ToggleRow>
          <ToggleRow label="Treino em risco" hint="Sábado, se faltam treinos para a meta · 20h, se a sequência vai quebrar" value={s.workout_risk} onChange={(v) => set('workout_risk', v)} />
        </Section>

        <Section icon={<Scale className="size-4" />} title="Peso e resumo">
          <ToggleRow label="Pesagem semanal" hint={`Toda ${WEEKDAY_NAMES[s.weigh_day]} às ${s.weigh_time}`} value={s.weigh_in} onChange={(v) => set('weigh_in', v)}>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1">
                {WEEKDAYS.map((d, i) => (
                  <button key={i} onClick={() => set('weigh_day', i)} aria-pressed={s.weigh_day === i} aria-label={WEEKDAY_NAMES[i]} className={`size-8 rounded-full text-xs font-bold ${s.weigh_day === i ? 'bg-primary text-white' : 'bg-surface text-muted'}`}>
                    {d}
                  </button>
                ))}
              </div>
              <TimeInput value={s.weigh_time} onChange={(v) => set('weigh_time', v)} label="Horário da pesagem" />
            </div>
          </ToggleRow>
          <ToggleRow label="Resumo da noite" hint="21h: calorias e proteína do dia" value={s.night_summary} onChange={(v) => set('night_summary', v)} />
        </Section>

        <Section icon={<Moon className="size-4" />} title="Sem exagero">
          <div className="space-y-2 px-4 py-3">
            <span className="block">
              <span className="block text-sm font-semibold">Não perturbe</span>
              <span className="block text-xs text-muted">Nada chega nesse intervalo</span>
            </span>
            <span className="flex items-center gap-1.5 text-sm text-muted">
              <TimeInput value={s.quiet_start} onChange={(v) => set('quiet_start', v)} label="Início do não perturbe" /> às
              <TimeInput value={s.quiet_end} onChange={(v) => set('quiet_end', v)} label="Fim do não perturbe" />
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <span>
              <span className="block text-sm font-semibold">Máximo por dia</span>
              <span className="block text-xs text-muted">Treino e refeições têm prioridade</span>
            </span>
            <span className="flex items-center gap-2">
              <button onClick={() => set('daily_limit', Math.max(1, s.daily_limit - 1))} aria-label="Menos um" className="flex size-9 items-center justify-center rounded-full bg-surface text-lg text-link">−</button>
              <span className="w-6 text-center font-bold">{s.daily_limit}</span>
              <button onClick={() => set('daily_limit', Math.min(12, s.daily_limit + 1))} aria-label="Mais um" className="flex size-9 items-center justify-center rounded-full bg-surface text-lg text-link">+</button>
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
      {value && children && <div className="mt-3 space-y-2">{children}</div>}
    </div>
  )
}

function Chips({ options, value, onChange, suffix = '', format }: { options: number[]; value: number; onChange: (v: number) => void; suffix?: string; format?: (n: number) => string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((n) => (
        <button key={n} onClick={() => onChange(n)} aria-pressed={value === n} className={`h-8 rounded-full px-3 text-xs font-semibold ${value === n ? 'bg-primary text-white' : 'bg-surface text-muted'}`}>
          {format ? format(n) : `${n}${suffix}`}
        </button>
      ))}
    </div>
  )
}

function TimeInput({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <input
      type="time"
      aria-label={label}
      value={value}
      onChange={(e) => e.target.value && onChange(e.target.value)}
      className="h-9 w-28 rounded-xl bg-surface px-2 text-sm font-semibold text-ink outline-none focus:ring-2 focus:ring-orchid/40"
    />
  )
}

/** Horários da água: tirar (×) ou adicionar */
function TimesEditor({ times, onChange }: { times: string[]; onChange: (v: string[]) => void }) {
  const [adding, setAdding] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {times.map((t) => (
        <span key={t} className="flex h-8 items-center gap-1 rounded-full bg-surface pr-1 pl-3 text-xs font-semibold">
          {t}
          <button onClick={() => onChange(times.filter((x) => x !== t))} aria-label={`Tirar ${t}`} disabled={times.length === 1} className="flex size-6 items-center justify-center rounded-full text-muted disabled:opacity-30">
            <X className="size-3.5" />
          </button>
        </span>
      ))}
      {times.length < 8 && (
        <input
          type="time"
          aria-label="Adicionar horário"
          value={adding}
          onChange={(e) => setAdding(e.target.value)}
          onBlur={() => {
            if (adding && !times.includes(adding)) onChange([...times, adding].sort())
            setAdding('')
          }}
          className="h-8 w-24 rounded-full border border-dashed border-line bg-transparent px-2 text-xs font-semibold text-link outline-none"
        />
      )}
    </div>
  )
}
