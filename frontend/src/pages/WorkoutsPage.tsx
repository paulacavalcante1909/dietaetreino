import { Reorder } from 'framer-motion'
import { HoldToDragItem } from '../components/HoldToDrag'
import { Calendar, CheckCircle2, ChevronRight, CloudUpload, Flame, Images, Pencil, Play, Plus, Trophy, Zap } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Ring } from '../components/Ring'
import { openNewWorkout, openTrain } from '../components/Layout'
import { WorkoutOptions } from '../components/NewWorkoutSheet'
import { WeeklyGoalSheet } from '../components/WeeklyGoalSheet'
import { Card, EmptyState } from '../components/ui'
import { api } from '../lib/api'
import { isoDate } from '../lib/date'
import { useOutboxCount } from '../lib/outbox'
import { loadRun, runPath } from '../lib/run'
import type { Checkin, CheckinStats, Workout, WorkoutSessionData } from '../lib/types'
import { letter } from '../lib/workout'

/** Aba Treinos: "Treinar" (ficha ou avulso), meta da semana, sequência e ficha. */
export function WorkoutsPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [workouts, setWorkouts] = useState<Workout[] | null>(null)
  const [stats, setStats] = useState<CheckinStats | null>(null)
  const [todayCheckin, setTodayCheckin] = useState<Checkin | null>(null)
  const [photos, setPhotos] = useState<string[]>([]) // fotos dos últimos treinos
  const [goalOpen, setGoalOpen] = useState(false)
  const pending = useOutboxCount()
  const [running] = useState(() => {
    const r = loadRun()
    return r && r.phase !== 'prep' ? r : null
  })

  const loadStats = () =>
    api<{ checkins: Checkin[]; sessions: WorkoutSessionData[]; stats: CheckinStats }>('/checkins').then((r) => {
      setStats(r.stats)
      // Treino de hoje: com foto (check-in) ou só registrado no app
      const today = isoDate()
      const withPhoto = r.checkins.find((c) => c.date === today)
      const session = r.sessions.find((s) => s.date === today)
      setTodayCheckin(withPhoto ?? (session ? { id: 0, workout_id: session.workout_id, workout_name: session.workout_name, date: today, note: null, photo_url: null, created_at: session.finished_at, session } : null))
    })

  useEffect(() => {
    api<{ workouts: Workout[] }>('/workouts').then((r) => setWorkouts(r.workouts))
    loadStats()
    api<{ recent: { photo_url: string | null }[] }>('/stats/training').then((r) => setPhotos(r.recent.flatMap((x) => x.photo_url ?? []).slice(0, 3))).catch(() => {})
  }, [])

  // Links antigos (?treinar=1) abrem a folha "Treinar"
  useEffect(() => {
    if (params.get('treinar')) {
      setParams({}, { replace: true })
      openTrain()
    }
  }, [params, setParams])

  const saveOrder = () => workouts && api('/workouts/order', { method: 'PUT', body: { ids: workouts.map((w) => w.id) } }).catch(() => {})
  const weekDone = stats ? Math.min(stats.week_days, stats.weekly_goal) : 0

  return (
    <div className="safe-top space-y-4 px-5 pt-6 pb-6">
      <h1 className="text-2xl font-extrabold">Treinos</h1>

      {/* Treino em andamento (salvo no aparelho) */}
      {running && (
        <Link to={runPath(running)} className="flex items-center gap-3 rounded-[var(--radius-card)] bg-scrim p-4 text-white shadow-lg active:scale-[0.98]">
          <span className="relative flex size-3">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-orchid opacity-75" />
            <span className="relative inline-flex size-3 rounded-full bg-orchid" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-white/70">{running.phase === 'finished' ? 'Treino finalizado' : 'Treino em andamento'}</span>
            <span className="block truncate font-bold">{running.workoutName}</span>
          </span>
          <span className="flex items-center font-bold text-orchid">Abrir <ChevronRight className="size-4" /></span>
        </Link>
      )}

      {pending > 0 && (
        <p className="flex items-center gap-2 rounded-2xl bg-soft px-4 py-3 text-sm">
          <CloudUpload className="size-4 shrink-0 text-link" />
          {pending === 1 ? '1 envio pendente' : `${pending} envios pendentes`}
        </p>
      )}

      {/* Semana + Treinar */}
      <Card className="overflow-hidden !p-0">
        {/* Cor sólida e suave: superfície do cartão, destaque só no anel e nos ícones */}
        <div className="px-5 pt-4 pb-4">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs font-bold tracking-wider text-muted uppercase">Esta semana</p>
            {stats && (
              <button
                onClick={() => setGoalOpen(true)}
                aria-label={`Editar meta da semana (${stats.weekly_goal} ${stats.weekly_goal === 1 ? 'treino' : 'treinos'})`}
                title="Editar meta da semana"
                className="-mr-1 flex size-8 items-center justify-center rounded-full bg-soft text-link active:scale-90"
              >
                <Pencil className="size-3.5" />
              </button>
            )}
          </div>

          {/* Tudo aqui (anel, fotos e números) leva aos treinos feitos: a foto é o que o dedo procura */}
          <Link to="/historico-treinos" aria-label="Ver meus treinos feitos" className="block active:opacity-70">
            <div className="flex items-center gap-4">
              {stats && (
                <Ring value={weekDone} max={stats.weekly_goal} size={92} stroke={7} color="var(--color-primary)" track="var(--color-soft)">
                  <span className="font-display text-3xl leading-none font-semibold">{stats.week_days}</span>
                  <span className="mt-0.5 text-xs text-muted">de {stats.weekly_goal}</span>
                </Ring>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-lg leading-snug font-bold">
                  {todayCheckin ? 'Treinou hoje 💪' : stats && stats.week_days >= stats.weekly_goal ? 'Meta batida! 🎉' : 'Bora treinar?'}
                </p>
                <p className="truncate text-sm text-muted">
                  {todayCheckin
                    ? todayCheckin.workout_name
                    : stats && stats.week_days < stats.weekly_goal
                      ? `${stats.weekly_goal - stats.week_days === 1 ? 'Falta 1 treino' : `Faltam ${stats.weekly_goal - stats.week_days} treinos`}`
                      : ''}
                </p>
              </div>
              <PhotoPile photos={photos} />
            </div>

            {stats && (
              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <Stat icon={<Flame className="size-4 text-coral" />} value={stats.streak} label={stats.streak === 1 ? 'dia seguido' : 'dias seguidos'} />
                <Stat icon={<Calendar className="size-4 text-link" />} value={stats.month_count} label="no mês" />
                <Stat icon={<Trophy className="size-4 text-link" />} value={stats.total_count} label="no total" />
              </div>
            )}
          </Link>
        </div>
        <div className="px-3 pb-3">
          <button onClick={openTrain} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary font-bold text-white active:scale-[0.98]">
            <Zap className="size-5" /> Treinar
          </button>
        </div>
      </Card>

      <div className="flex items-center justify-between px-1 pt-2">
        <h2 className="text-xs font-bold tracking-wider text-muted uppercase">Minha ficha</h2>
      </div>

      {!workouts && <div className="h-32 animate-pulse rounded-2xl bg-soft" />}
      {workouts?.length === 0 && (
        <Card>
          <EmptyState title="Monte sua ficha">
            <WorkoutOptions />
          </EmptyState>
        </Card>
      )}

      {workouts && workouts.length > 0 && (
        <Reorder.Group axis="y" values={workouts} onReorder={setWorkouts} className="space-y-2">
          {workouts.map((w) => (
            <HoldToDragItem key={w.id} value={w} onDragEnd={saveOrder}>
              <div className="flex items-center rounded-[var(--radius-card)] bg-surface pr-3 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
                <button onClick={() => navigate(`/treinos/${w.id}`)} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left active:opacity-70">
                  <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orchid to-primary text-lg font-extrabold text-white">{letter(w.name)}</div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 leading-snug font-bold">{w.name}</p>
                    {w.last_done_on === isoDate() ? (
                      <p className="flex items-center gap-1 text-sm font-semibold text-link"><CheckCircle2 className="size-4" /> Feito hoje</p>
                    ) : (
                      <p className="text-sm text-muted">{w.items.length} {w.items.length === 1 ? 'exercício' : 'exercícios'}</p>
                    )}
                  </div>
                </button>
                {w.items.length > 0 && (
                  <Link to={`/treinos/${w.id}/iniciar`} aria-label={`${running?.workoutId === w.id ? 'Continuar' : 'Iniciar'} ${w.name}`} className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 text-link active:scale-90">
                    <Play className="size-5 fill-current" />
                  </Link>
                )}
              </div>
            </HoldToDragItem>
          ))}
        </Reorder.Group>
      )}

      {workouts && workouts.length > 0 && (
        <button onClick={() => openNewWorkout('Adicionar treino')} className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line py-4 text-sm font-semibold text-link active:bg-soft">
          <Plus className="size-5" /> Adicionar treino
        </button>
      )}

      {/* Meta da semana */}
      <WeeklyGoalSheet open={goalOpen} onClose={() => setGoalOpen(false)} value={stats?.weekly_goal ?? 3} onSaved={(n) => setStats((s) => (s ? { ...s, weekly_goal: n } : s))} />
    </div>
  )
}

function Stat({ icon, value, label }: { icon: ReactNode; value: number; label: string }) {
  return (
    <div className="rounded-2xl bg-soft py-2.5">
      <p className="flex items-center justify-center gap-1 font-display text-lg leading-none font-semibold">{icon}{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  )
}

const TILT = ['rotate-0', 'rotate-8 translate-x-1.5', '-rotate-8 -translate-x-1.5']

/** Pilha com as fotos dos últimos treinos (a mais nova na frente): parece um álbum e abre o histórico */
function PhotoPile({ photos }: { photos: string[] }) {
  return (
    <span className="relative mx-1.5 block size-16 shrink-0" aria-hidden>
      {photos.length === 0 && <span className="flex size-full items-center justify-center rounded-2xl bg-soft text-link"><Images className="size-7" /></span>}
      {photos.map((src, i) => (
        <img key={src} src={src} alt="" style={{ zIndex: photos.length - i }} className={`absolute inset-0 size-full rounded-2xl object-cover ring-2 ring-surface ${TILT[i]}`} />
      ))}
    </span>
  )
}
