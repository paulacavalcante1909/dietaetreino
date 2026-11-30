import { motion } from 'framer-motion'
import { Camera, Check, ChevronLeft, ChevronRight, Dumbbell, History, Pencil, Play, Plus, Star, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, ApiError, apiUpload } from '../lib/api'
import { compressImage } from '../lib/image'
import { enqueue, flush, isOffline } from '../lib/outbox'
import { isoDate, parseIso } from '../lib/date'
import { shareToGroups } from '../lib/groups'
import { CARDIO, clock, elapsedMs, loadCardio, takeTrainPrefill, type CardioSlug } from '../lib/cardio'
import { loadRun, runPath, useNow } from '../lib/run'
import type { Exercise, Workout, WorkoutSessionData } from '../lib/types'
import { clearAdjusted, defaultPrescription, hasDistance, loadAdjusted, isTimed, letter, minutesOf, prescription, suggestedMinutes } from '../lib/workout'
import { ExerciseImage } from './ExerciseImage'
import { notifyChanged } from './Layout'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { Button } from './ui'

type Tab = 'now' | 'done'
const TAB_KEY = 'dt_train_tab'

/** Cardio ao ar livre: os atalhos mais comuns para registrar depois */
const OUTDOOR: { name: string; label: string; emoji: string }[] = [
  { name: 'Corrida', label: 'Corrida', emoji: '🏃' },
  { name: 'Caminhada', label: 'Caminhada', emoji: '🚶' },
  { name: 'Pedal (bicicleta)', label: 'Pedal', emoji: '🚴' },
]

/** Registro rápido para reabrir quando a folha volta da edição de um treino */
const RETURN_FORM = 'dt_train_return_form'

/** "hoje", "ontem", "há 3 dias" */
function daysAgo(date: string) {
  const days = Math.round((parseIso(isoDate()).getTime() - parseIso(date.slice(0, 10)).getTime()) / 864e5)
  return days <= 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`
}

/** Algo que dá para registrar como "já feito" */
type Activity =
  | { key: string; kind: 'workout'; label: string; workout: Workout }
  | { key: string; kind: 'exercise'; label: string; exercise: Exercise; emoji?: string; favorite?: boolean }

interface Recent extends WorkoutSessionData {
  key: string
}

/**
 * "Treinar": duas abas com o mesmo peso.
 * - Treinar agora: ficha ou avulso, com cronômetro.
 * - Registrar treino: lista única de atividades (as mais feitas primeiro); o registro vem preenchido com a última vez.
 * Abre na aba usada por último. Todo registro tem "Desfazer".
 */
export function TrainSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [tab, setTab] = useState<Tab>(() => (localStorage.getItem(TAB_KEY) === 'done' ? 'done' : 'now'))
  const [workouts, setWorkouts] = useState<Workout[] | null>(null)
  const [recent, setRecent] = useState<Recent[] | null>(null)
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [cardio, setCardio] = useState<Exercise[]>([])
  const [favorites, setFavorites] = useState<Exercise[]>([])
  const [running, setRunning] = useState(loadRun)
  const [cardioRun, setCardioRun] = useState(loadCardio) // corrida/pedal/caminhada cronometrando
  const now = useNow(open && !!cardioRun?.runningSince)
  const [form, setForm] = useState<Activity | null>(null)

  useEffect(() => {
    if (!open) return
    setRunning(loadRun())
    setCardioRun(loadCardio())
    setForm(null)
    api<{ workouts: Workout[] }>('/workouts').then((r) => setWorkouts(r.workouts)).catch(() => setWorkouts([]))
    api<{ recent: Recent[]; counts: Record<string, number> }>('/workout-sessions/recent')
      .then((r) => {
        setRecent(r.recent)
        setCounts(r.counts)
      })
      .catch(() => setRecent([]))
    api<{ exercises: Exercise[] }>('/exercises?group=cardio').then((r) => setCardio(r.exercises)).catch(() => {})
    api<{ exercises: Exercise[] }>('/exercises?group=favoritos').then((r) => setFavorites(r.exercises)).catch(() => {})
  }, [open])

  const switchTab = (t: Tab) => {
    setTab(t)
    setForm(null)
    localStorage.setItem(TAB_KEY, t)
  }

  // Editar o treino da ficha a partir do registro rápido: ao voltar, a folha reabre nesse mesmo registro
  const editWorkout = (a: Activity) => {
    if (a.kind !== 'workout') return
    sessionStorage.setItem(RETURN_FORM, a.key)
    go(`/treinos/${a.workout.id}?editar=1&registro=1`)
  }

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  /** Depois de registrar: fecha, atualiza as telas e oferece desfazer ou ajustar. */
  const registered = (s: WorkoutSessionData) => {
    onClose()
    window.setTimeout(() => shareToGroups(s.id), 450) // depois que a folha fecha
    notifyChanged()
    navigator.vibrate?.([40, 60, 40])
    toast({
      text: `Registrado: ${s.workout_name} 🔥`,
      actions: [
        { label: 'Desfazer', run: () => api(`/workout-sessions/${s.id}`, { method: 'DELETE' }).then(() => { notifyChanged(); toast({ text: 'Registro desfeito' }) }).catch(() => {}) },
        { label: 'Ajustar', run: () => navigate(`/treino/${s.id}?editar=1`) },
      ],
    })
  }

  // Atividades: cardio ao ar livre, favoritos e a ficha; as mais feitas primeiro
  const activities: Activity[] = []
  for (const o of OUTDOOR) {
    const ex = cardio.find((e) => e.name === o.name)
    if (ex) activities.push({ key: `x:${ex.name}`, kind: 'exercise', label: o.label, exercise: ex, emoji: o.emoji, favorite: ex.favorite })
  }
  for (const ex of favorites) if (!activities.some((a) => a.key === `x:${ex.name}`)) activities.push({ key: `x:${ex.name}`, kind: 'exercise', label: ex.name, exercise: ex, favorite: true })
  for (const w of workouts ?? []) if (w.items.length) activities.push({ key: `w:${w.id}`, kind: 'workout', label: w.name, workout: w })
  activities.sort((a, b) => (counts[b.key] ?? 0) - (counts[a.key] ?? 0))

  // Voltando da edição: reabre o registro rápido do treino (com os dados novos)
  useEffect(() => {
    const key = open && workouts ? sessionStorage.getItem(RETURN_FORM) : null
    // Corrida/Pedal/Caminhada dependem da lista de cardio carregar
    if (!key || (key.startsWith('x:') && cardio.length === 0)) return
    sessionStorage.removeItem(RETURN_FORM)
    const a = activities.find((x) => x.key === key)
    if (a) {
      setTab('done')
      setForm(a)
    }
  }, [open, workouts, cardio]) // eslint-disable-line react-hooks/exhaustive-deps

  const ready = workouts?.filter((w) => w.items.length > 0) ?? []
  const inProgress = running && running.phase !== 'prep' ? running : null

  return (
    <Sheet open={open} onClose={onClose} title="Treinar">
      <div className="space-y-5">
        {inProgress && (
          <button onClick={() => go(runPath(inProgress))} className="flex w-full items-center gap-3 rounded-2xl bg-scrim p-3.5 text-left text-white active:scale-[0.98]">
            <span className="relative flex size-3 shrink-0">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-orchid opacity-75" />
              <span className="relative inline-flex size-3 rounded-full bg-orchid" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-white/70">{inProgress.phase === 'finished' ? 'Treino finalizado' : 'Em andamento'}</span>
              <span className="block truncate font-bold">{inProgress.workoutName}</span>
            </span>
            <span className="flex items-center font-bold text-orchid">Continuar <ChevronRight className="size-4" /></span>
          </button>
        )}

        {cardioRun && (
          <button onClick={() => go(`/cardio/${cardioRun.slug}`)} className="flex w-full items-center gap-3 rounded-2xl bg-scrim p-3.5 text-left text-white active:scale-[0.98]">
            <span className="text-2xl" aria-hidden>{CARDIO[cardioRun.slug].emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-white/70">{cardioRun.runningSince ? 'Cronometrando' : 'Pausado'}</span>
              <span className="block truncate font-bold">{CARDIO[cardioRun.slug].label} · {clock(elapsedMs(cardioRun, now))}</span>
            </span>
            <span className="flex items-center font-bold text-orchid">Continuar <ChevronRight className="size-4" /></span>
          </button>
        )}

        {/* Duas abas com o mesmo peso (somem no formulário: foco em registrar) */}
        {!form && <div className="grid grid-cols-2 gap-1 rounded-2xl bg-soft p-1" role="tablist" aria-label="O que você quer fazer">
          {([['now', 'Treinar agora', Play], ['done', 'Registrar treino', Plus]] as const).map(([k, l, Icon]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => switchTab(k)} className="relative flex h-12 items-center justify-center gap-2 rounded-xl font-bold">
              {tab === k && <motion.span layoutId="train-tab" className="absolute inset-0 rounded-xl bg-primary shadow-md" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
              <Icon className={`relative size-4 ${tab === k ? 'text-white' : 'text-muted'} ${k === 'now' && tab === k ? 'fill-current' : ''}`} strokeWidth={k === 'done' ? 3 : 2} />
              <span className={`relative ${tab === k ? 'text-white' : 'text-muted'}`}>{l}</span>
            </button>
          ))}
        </div>}

        {tab === 'now' && (
          <section>
            {/* Ajuda a escolher o próximo da ficha (A, B, C…) */}
            {recent?.[0] ? (
              <div className="mb-3 flex items-center gap-2.5 rounded-2xl bg-soft px-3.5 py-2.5 text-sm">
                <History className="size-4 shrink-0 text-link" />
                <p className="min-w-0 truncate">
                  O último treino foi <span className="font-bold">{recent[0].workout_name}</span>, {daysAgo(recent[0].date)}
                </p>
              </div>
            ) : (
              <p className="mb-2 text-xs text-muted">Com cronômetro, séries e descanso.</p>
            )}
            {!workouts && <div className="h-28 animate-pulse rounded-2xl bg-soft" />}
            {workouts && (
              <div className="space-y-4">
                {/* 1. Minha ficha: cartões cheios, o destaque principal */}
                <div>
                  <p className="mb-2 text-xs font-bold tracking-wider text-muted uppercase">Minha ficha</p>
                  <div className="grid grid-cols-2 gap-2">
                    {ready.map((w) => (
                      <BigTile
                        key={w.id}
                        badge={<span className="font-extrabold">{letter(w.name)}</span>}
                        title={w.name}
                        hint={`${w.items.length} ${w.items.length === 1 ? 'exercício' : 'exercícios'}${w.last_done_on === isoDate() ? ' · feito hoje' : ''}`}
                        action={<Play className="size-3.5 fill-current" />}
                        onClick={() => go(`/treinos/${w.id}/iniciar`)}
                      />
                    ))}
                    {ready.length === 0 && (
                      <button onClick={() => go('/treinos')} className="col-span-2 flex items-center gap-3 rounded-2xl border-2 border-dashed border-line p-3 text-left active:scale-[0.98]">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-soft text-link"><Plus className="size-5" /></span>
                        <span>
                          <span className="block leading-tight font-bold">Montar minha ficha</span>
                          <span className="block text-xs text-muted">Treino A, B, C…</span>
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. Ao ar livre: fileira compacta com contorno, só cronômetro */}
                <div>
                  <p className="mb-2 text-xs font-bold tracking-wider text-muted uppercase">Ao ar livre · cronômetro</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(CARDIO) as CardioSlug[]).map((k) => (
                      <button key={k} onClick={() => go(`/cardio/${k}`)} className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-surface py-3 active:scale-[0.96]">
                        <span className="text-3xl" aria-hidden>{CARDIO[k].emoji}</span>
                        <span className="text-sm font-bold">{CARDIO[k].label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Montar na hora: ação secundária, linha tracejada */}
                <button onClick={() => go('/treinos/avulso/iniciar')} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-line p-3 text-left active:scale-[0.98]">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-soft text-link"><Dumbbell className="size-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">Montar treino agora</span>
                    <span className="block text-xs text-muted">Escolha os exercícios na hora</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted" />
                </button>
              </div>
            )}
          </section>
        )}

        {tab === 'done' && !form && (
          <>
            {/* Lista única: as atividades mais feitas primeiro; tocar abre o registro já preenchido com a última vez */}
            <section>
              <div className="space-y-2">
                {activities.map((a) => (
                  <ActivityRow
                    key={a.key}
                    badge={<ActivityBadge activity={a} />}
                    title={a.label}
                    hint={a.kind === 'workout' ? `Treino da ficha · ${a.workout.items.length} ${a.workout.items.length === 1 ? 'exercício' : 'exercícios'}` : a.exercise.muscle_group === 'cardio' ? 'Cardio · tempo e distância' : prescription(defaultPrescription(a.exercise))}
                    favorite={a.kind === 'exercise' && !!a.favorite}
                    chevron
                    onClick={() => setForm(a)}
                  />
                ))}
                <button onClick={() => go('/registrar-treino?avulso=1')} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-line p-3 text-left active:scale-[0.98]">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl text-link"><Plus className="size-6" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-bold">Outro exercício</span>
                    <span className="block text-xs text-muted">Procurar na lista completa</span>
                  </span>
                </button>
              </div>
            </section>
          </>
        )}

        {tab === 'done' && form && <QuickLog activity={form} last={recent?.find((r) => r.key === form.key) ?? null} onBack={() => setForm(null)} onDone={registered} onEdit={form.kind === 'workout' ? () => editWorkout(form) : undefined} />}

        {!form && (
          <button onClick={() => go('/historico-treinos')} className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-soft text-sm font-bold text-link active:scale-[0.98]">
            <History className="size-4" /> Ver treinos feitos
          </button>
        )}
      </div>
    </Sheet>
  )
}

function ActivityRow({ badge, title, hint, favorite, chevron, loading, disabled, onClick }: {
  badge: ReactNode
  title: string
  hint: string
  favorite?: boolean
  chevron?: boolean
  loading?: boolean
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button onClick={onClick} disabled={disabled} className="flex w-full items-center gap-3 rounded-2xl bg-soft p-3 text-left active:scale-[0.98] disabled:opacity-60">
      {badge}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-bold">{title}</span>
          {favorite && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" aria-label="Favorito" />}
        </span>
        <span className="block truncate text-xs text-muted">{hint}</span>
      </span>
      {loading && <span className="size-5 shrink-0 animate-spin rounded-full border-2 border-line border-t-primary" aria-label="Registrando" />}
      {chevron && !loading && <ChevronRight className="size-5 shrink-0 text-muted" />}
    </button>
  )
}

function BigTile({ badge, title, hint, action, onClick }: { badge: ReactNode; title: string; hint: string; action: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex min-h-28 flex-col items-start gap-2 rounded-2xl bg-soft p-3 text-left active:scale-[0.97]">
      <span className="flex w-full items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-xl bg-gradient-to-br from-orchid to-primary text-white">{badge}</span>
        <span className="flex size-8 items-center justify-center rounded-full bg-primary text-white">{action}</span>
      </span>
      <span className="w-full">
        <span className="line-clamp-2 block leading-tight font-bold">{title}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </button>
  )
}

function ActivityBadge({ activity, fallback }: { activity?: Activity; fallback?: string }) {
  if (activity?.kind === 'workout')
    return <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orchid to-primary font-extrabold text-white">{letter(activity.workout.name)}</span>
  if (activity?.kind === 'exercise' && activity.emoji) return <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-2xl" aria-hidden>{activity.emoji}</span>
  if (activity?.kind === 'exercise') return <ExerciseImage image={activity.exercise.image} name={activity.exercise.name} size={40} animate={false} />
  return <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orchid to-primary font-extrabold text-white">{letter(fallback ?? '?')}</span>
}

/**
 * Registro rápido de uma atividade já feita: duração, km (se fizer sentido) e quando.
 * Vem preenchido com a última vez.
 */
function QuickLog({ activity, last, onBack, onDone, onEdit }: { activity: Activity; last: WorkoutSessionData | null; onBack: () => void; onDone: (s: WorkoutSessionData) => void; onEdit?: () => void }) {
  const toast = useToast()
  const isWorkout = activity.kind === 'workout'
  const exercise = activity.kind === 'exercise' ? activity.exercise : null
  const plan = exercise ? defaultPrescription(exercise) : null
  const cardio = !!plan && isTimed(plan)
  const withKm = !!exercise && hasDistance(exercise)
  // Exercícios ajustados só para este registro (pelo lápis); a ficha continua igual
  const [adjusted, setAdjusted] = useState(() => (isWorkout ? loadAdjusted(activity.workout.id) : null))
  const workoutItems = isWorkout ? (adjusted ?? activity.workout.items) : []

  // Vindo do cronômetro: a duração é o tempo cronometrado (e a distância fica para preencher)
  const [timed] = useState(() => takeTrainPrefill(activity.key))
  const lastMinutes = last ? Math.max(1, Math.round(last.duration_seconds / 60)) : null
  const lastKm = timed ? null : (last?.exercises.find((e) => e.distance_km)?.distance_km ?? null)
  const initialMinutes = timed ?? lastMinutes ?? (isWorkout ? suggestedMinutes(activity.workout.items) : cardio ? minutesOf(plan!.reps) : 20)

  const [minutes, setMinutes] = useState(String(initialMinutes))
  const [km, setKm] = useState(lastKm ? String(lastKm).replace('.', ',') : '')
  const [yesterday, setYesterday] = useState(false)
  const [saving, setSaving] = useState(false)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const pickPhoto = async (file: File) => {
    const blob = await compressImage(file)
    setPhoto(blob)
    setPreview(URL.createObjectURL(blob))
    if (photoInput.current) photoInput.current.value = ''
  }

  // Foto junto do registro: vira o check-in do treino (sem internet, vai para a fila)
  const sendPhoto = async (sessionId: number) => {
    if (!photo) return
    try {
      const form = new FormData()
      form.append('session_id', String(sessionId))
      form.append('photo', photo, 'treino.jpg')
      await apiUpload('/checkins', form)
    } catch (e) {
      if (isOffline(e)) {
        await enqueue({ kind: 'checkin', fields: { session_id: String(sessionId) }, photo })
        flush()
      } else toast({ text: `Treino salvo, mas a foto não foi enviada: ${(e as ApiError).message}` })
    }
  }

  const min = Math.max(1, Math.min(360, Number(minutes) || 1))
  const kmNum = Number(km.replace(',', '.')) || 0

  const save = async () => {
    setSaving(true)
    const end = Date.now() - (yesterday ? 24 * 3600_000 : 0)
    const exercises = isWorkout
      ? workoutItems.map((i) => ({ name: i.exercise.name, muscle_group: i.exercise.muscle_group, image: i.exercise.image, sets: i.sets, reps: i.reps, sets_done: i.sets, done: true }))
      : [{
          name: exercise!.name, muscle_group: exercise!.muscle_group, image: exercise!.image,
          sets: cardio ? 1 : plan!.sets, reps: cardio ? `${min} min` : plan!.reps, sets_done: cardio ? 1 : plan!.sets, done: true,
          distance_km: withKm && kmNum > 0 ? Math.min(kmNum, 500) : null,
        }]
    try {
      const r = await api<{ session: WorkoutSessionData }>('/workout-sessions', {
        method: 'POST',
        body: {
          workout_id: isWorkout ? activity.workout.id : null,
          workout_name: isWorkout ? activity.workout.name : exercise!.name,
          started_at: new Date(end - min * 60_000).toISOString(),
          finished_at: new Date(end).toISOString(),
          exercises,
        },
      })
      if (isWorkout) clearAdjusted(activity.workout.id)
      await sendPhoto(r.session.id)
      onDone(r.session)
    } catch (e) {
      toast({ text: (e as ApiError).message })
      setSaving(false)
    }
  }

  const bump = (d: number) => setMinutes(String(Math.max(1, Math.min(360, min + d))))
  const name = isWorkout ? activity.workout.name : activity.label
  const detail = isWorkout ? workoutItems.map((i) => i.exercise.name).join(' · ') : !cardio ? prescription(plan!) : timed ? 'Tempo do cronômetro' : last ? 'Preenchido com a última vez' : 'Cardio'
  const quick = (active: boolean) => `h-9 flex-1 rounded-xl text-sm font-semibold transition-colors ${active ? 'bg-primary text-white' : 'bg-surface text-ink active:bg-line'}`

  return (
    <section className="space-y-4">
      {/* Cabeçalho: o que está sendo registrado */}
      <div className="flex items-center gap-3">
        <button onClick={() => { if (isWorkout) clearAdjusted(activity.workout.id); onBack() }} aria-label="Voltar" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-soft text-link active:scale-90">
          <ChevronLeft className="size-5" strokeWidth={2.5} />
        </button>
        <ActivityBadge activity={activity} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg leading-tight font-bold">{name}</p>
          <p className="truncate text-xs text-muted">{detail}</p>
        </div>
        {/* Treino da ficha: ajustar os exercícios só deste registro */}
        {onEdit && (
          <button onClick={onEdit} aria-label={`Editar ${name}`} title="Editar treino" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-soft text-link active:scale-90">
            <Pencil className="size-4" />
          </button>
        )}
      </div>

      {adjusted && (
        <div className="-mt-1 flex items-center justify-between gap-3 rounded-xl bg-primary/10 px-3 py-2 text-xs">
          <span className="font-semibold text-link">Exercícios ajustados só para este registro</span>
          <button
            onClick={() => {
              if (activity.kind === 'workout') clearAdjusted(activity.workout.id)
              setAdjusted(null)
            }}
            className="shrink-0 font-semibold text-muted underline-offset-2 hover:underline"
          >
            Desfazer
          </button>
        </div>
      )}

      {/* Tudo num cartão só: duração (o principal), distância e quando */}
      <div className="divide-y divide-line rounded-2xl bg-soft">
        <div className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold">Duração</span>
            <div className="flex items-center gap-1">
              <button onClick={() => bump(-5)} aria-label="Menos 5 minutos" className="flex size-10 items-center justify-center rounded-full bg-surface text-xl text-link active:scale-90">−</button>
              <label className="flex w-20 items-baseline justify-center gap-1">
                <input
                  aria-label="Duração em minutos"
                  inputMode="numeric"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))}
                  onFocus={(e) => e.target.select()}
                  onBlur={() => setMinutes(String(min))}
                  className="w-10 bg-transparent text-right font-display text-2xl font-semibold outline-none"
                />
                <span className="text-sm text-muted">min</span>
              </label>
              <button onClick={() => bump(5)} aria-label="Mais 5 minutos" className="flex size-10 items-center justify-center rounded-full bg-surface text-xl text-link active:scale-90">+</button>
            </div>
          </div>
          <div className="flex gap-2" role="group" aria-label="Durações comuns">
            {[20, 30, 45, 60].map((m) => (
              <button key={m} onClick={() => setMinutes(String(m))} aria-pressed={min === m} className={quick(min === m)}>{m}</button>
            ))}
          </div>
        </div>

        {withKm && (
          <label className="flex items-center justify-between gap-3 p-4">
            <span>
              <span className="block font-semibold">Distância</span>
              <span className="block text-xs text-muted">opcional · deixa o gasto mais preciso</span>
            </span>
            <span className="flex items-baseline gap-1 rounded-xl bg-surface px-3 py-2">
              <input
                aria-label="Distância em km"
                name="quick_km"
                inputMode="decimal"
                placeholder="0"
                value={km}
                onChange={(e) => setKm(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
                onFocus={(e) => e.target.select()}
                className="w-12 bg-transparent text-right font-semibold outline-none placeholder:text-muted/50"
              />
              <span className="text-sm text-muted">km</span>
            </span>
          </label>
        )}

        <div className="flex items-center justify-between gap-3 p-4">
          <span className="font-semibold">Quando</span>
          <div className="flex w-44 gap-1 rounded-xl bg-surface p-1" role="radiogroup" aria-label="Quando">
            {([[false, 'Hoje'], [true, 'Ontem']] as const).map(([v, l]) => (
              <button key={l} role="radio" aria-checked={yesterday === v} onClick={() => setYesterday(v)} className={`h-9 flex-1 rounded-lg text-sm font-semibold transition-colors ${yesterday === v ? 'bg-primary text-white' : 'text-muted'}`}>{l}</button>
            ))}
          </div>
        </div>
      </div>

      {/* Foto (opcional): abre a câmera e vai junto com o registro */}
      <input ref={photoInput} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])} />
      {preview ? (
        <div className="flex items-center gap-3 rounded-2xl bg-soft p-2 pr-3">
          <img src={preview} alt="Foto do treino" className="size-12 shrink-0 rounded-xl object-cover" />
          <span className="min-w-0 flex-1 text-sm font-semibold">Foto adicionada</span>
          <button onClick={() => photoInput.current?.click()} className="text-sm font-semibold text-link">Trocar</button>
          <button
            onClick={() => {
              setPhoto(null)
              setPreview(null)
            }}
            aria-label="Remover foto"
            className="flex size-9 items-center justify-center rounded-full text-muted active:bg-surface"
          >
            <X className="size-5" />
          </button>
        </div>
      ) : (
        <button onClick={() => photoInput.current?.click()} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line text-sm font-semibold text-link active:bg-soft">
          <Camera className="size-5" /> Adicionar foto <span className="font-normal text-muted">(opcional)</span>
        </button>
      )}

      {/* O botão resume o que vai ser salvo */}
      <Button onClick={save} loading={saving}>
        <Check className="size-5" strokeWidth={3} /> Registrar {min} min{yesterday ? ' de ontem' : ''}
      </Button>
    </section>
  )
}
