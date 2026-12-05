import { km, loadTrack } from '../lib/track'
import { motion } from 'framer-motion'
import { Check, ChevronRight, Dumbbell, Flame, LayoutList, Play, Plus, TrendingDown, TrendingUp, Trophy, Users } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { CARDIO, loadCardio, type CardioSlug } from '../lib/cardio'
import { addDays, isoDate, parseIso } from '../lib/date'
import type { GroupSummary } from '../lib/groups'
import { useModules } from '../lib/modules'
import { durationLabel, loadRun, runPath } from '../lib/run'
import type { DayData, Workout } from '../lib/types'
import { letter, suggestedMinutes } from '../lib/workout'
import { GroupList } from '../pages/GroupsPage'
import { ExerciseImage } from './ExerciseImage'
import { WorkoutOptions } from './NewWorkoutSheet'
import { openNewWorkout, openTrain } from './Layout'
import { RemindersPrompt } from './RemindersPrompt'
import { StoriesRow } from './StoriesRow'
import { TrendCard } from './TrendCard'
import { WelcomeTour } from './WelcomeTour'
import { Button, Card } from './ui'

interface Training {
  week_start: string
  trained: string[]
  weekly_goal: number
  streak: number
  total: number
  minutes: number
  minutes_before: number
  recent: { id: number; name: string; date: string; duration_seconds: number; kcal: number; photo_url: string | null }[]
  records: { name: string; kg: number; before: number; date: string }[]
}

const WD = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const kg = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const mins = (n: number) => (n < 60 ? `${n} min` : `${Math.floor(n / 60)}h${n % 60 ? String(n % 60).padStart(2, '0') : ''}`)
const day = (iso: string) => (iso === isoDate() ? 'Hoje' : iso === addDays(isoDate(), -1) ? 'Ontem' : parseIso(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '').replace(/^./, (c) => c.toUpperCase()))

/**
 * Tela inicial de quem usa Treinos sem Alimentação: o que treinar hoje, como está a semana e se está evoluindo.
 * Com Grupos, entram os stories no topo e os placares.
 */
export function TrainingHome({ header }: { header: ReactNode }) {
  const { has } = useModules()
  const [t, setT] = useState<Training | null>(null)
  const [workouts, setWorkouts] = useState<Workout[] | null>(null)
  const [groups, setGroups] = useState<GroupSummary[] | null>(null)
  const withGroups = has('groups')
  const navigate = useNavigate()

  useEffect(() => {
    const load = () => {
      api<Training>('/stats/training').then(setT).catch(() => {})
      api<{ workouts: Workout[] }>('/workouts').then((r) => setWorkouts(r.workouts.filter((w) => w.items.length > 0))).catch(() => setWorkouts([]))
      if (withGroups) api<{ groups: GroupSummary[] }>('/groups').then((r) => setGroups(r.groups)).catch(() => setGroups([]))
    }
    load()
    window.addEventListener('dt:changed', load)
    return () => window.removeEventListener('dt:changed', load)
  }, [withGroups])

  const active = groups?.filter((g) => g.status === 'active') ?? []

  return (
    <div className="safe-top space-y-4 px-5 pt-5 pb-6">
      <div className="mb-1">{header}</div>
      <WelcomeTour />

      {withGroups && groups && groups.length > 0 && <StoriesRow />}

      {t && workouts ? (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          <NextWorkout workouts={workouts} trainedToday={t.trained.includes(isoDate())} isNew={t.total === 0} />
          <WeekCard t={t} />
        </motion.div>
      ) : (
        <div className="space-y-4">
          <div className="h-44 animate-pulse rounded-[var(--radius-card)] bg-surface" />
          <div className="h-40 animate-pulse rounded-[var(--radius-card)] bg-surface" />
        </div>
      )}

      {/* O convite dos lembretes só aparece depois do primeiro treino do dia */}
      {t && <RemindersPrompt day={{ meals: [], trainings: t.trained.includes(isoDate()) ? [{}] : [] } as unknown as DayData} />}

      {active.length > 0 && <GroupList title={active.length === 1 ? 'Seu desafio' : 'Seus desafios'} groups={active} onOpen={(id) => navigate(`/grupos/${id}`)} />}
      {withGroups && groups && active.length === 0 && (
        <Link to="/grupos" className="flex items-center gap-3 rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-link"><Users className="size-6" /></span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold">{groups.length > 0 ? 'Nenhum desafio rolando agora' : 'Treine com amigos'}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" />
        </Link>
      )}

      {has('weight') && <TrendCard />}

      {t && t.records.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Você está mais forte</h2>
          <ul className="divide-y divide-line rounded-[var(--radius-card)] bg-surface px-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
            {t.records.map((r) => (
              <li key={r.name} className="flex items-center gap-3 py-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-amber-400/15 text-amber-500"><Trophy className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.name}</span>
                  <span className="block text-xs text-muted">{day(r.date)} · antes {kg(r.before)} kg</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-bold">{kg(r.kg)} kg</span>
                  <span className="block text-xs font-semibold text-fiber">+{kg(r.kg - r.before)} kg</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {t && t.recent.length > 0 && (
        <section>
          <div className="mb-2 flex items-center justify-between px-1">
            <h2 className="text-xs font-bold tracking-wider text-muted uppercase">Últimos treinos</h2>
            {t.total > t.recent.length && <Link to="/historico-treinos" className="text-sm font-semibold text-link">Ver os {t.total}</Link>}
          </div>
          <ul className="space-y-2">
            {t.recent.map((s) => (
              <li key={s.id}>
                <Link to={`/treino/${s.id}`} className="flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
                  {s.photo_url ? (
                    <img src={s.photo_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-soft text-link"><Dumbbell className="size-6" /></span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{s.name}</span>
                    <span className="block text-xs text-muted">{day(s.date)} · {durationLabel(s.duration_seconds)}{s.kcal > 0 ? ` · ~${s.kcal} kcal` : ''}</span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/** O que treinar: continuar o que está em andamento, o próximo da ficha (A → B → C) ou montar a ficha. */
function NextWorkout({ workouts, trainedToday, isNew }: { workouts: Workout[]; trainedToday: boolean; isNew: boolean }) {
  const run = loadRun()
  if (run && run.phase !== 'prep')
    return (
      <Hero label={run.phase === 'finished' ? 'Falta a foto' : 'Treino em andamento'} title={run.workoutName} badge={<Play className="size-6 fill-current" />}>
        <Link to={runPath(run)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-white active:scale-[0.98]">
          <Play className="size-5 fill-current" /> Continuar
        </Link>
      </Hero>
    )

  const gps = loadTrack()
  if (gps)
    return (
      <Hero label={gps.paused ? 'Pausado' : 'Gravando'} title={`${CARDIO[gps.slug].label} · ${km(gps.distanceM)} km`} badge={<span className="text-3xl">{CARDIO[gps.slug].emoji}</span>}>
        <Link to={`/cardio/${gps.slug}`} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-white active:scale-[0.98]">
          <Play className="size-5 fill-current" /> Continuar
        </Link>
      </Hero>
    )

  const cardio = loadCardio()
  if (cardio)
    return (
      <Hero label="Cronômetro em andamento" title={CARDIO[cardio.slug].label} badge={<span className="text-3xl">{CARDIO[cardio.slug].emoji}</span>}>
        <Link to={`/cardio/${cardio.slug}`} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary font-bold text-white active:scale-[0.98]">
          <Play className="size-5 fill-current" /> Voltar para o cronômetro
        </Link>
      </Hero>
    )

  if (workouts.length === 0)
    return (
      <>
        {isNew ? (
          <Hero label="Para começar" title="Monte sua ficha" badge={<LayoutList className="size-6" />}>
            <WorkoutOptions />
            <Button variant="ghost" onClick={openTrain}>Treinar sem ficha</Button>
          </Hero>
        ) : (
          <Hero label={trainedToday ? 'Treino de hoje feito ✓' : 'Hoje'} title={trainedToday ? 'Mandou bem!' : 'Qual é o treino de hoje?'} badge={<Dumbbell className="size-6" />}>
            <Button variant={trainedToday ? 'ghost' : undefined} onClick={openTrain}>{trainedToday ? 'Registrar mais um' : 'Treinar ou registrar'}</Button>
            <button onClick={() => openNewWorkout()} className="w-full py-1 text-center text-sm font-semibold text-link">Montar minha ficha</button>
          </Hero>
        )}
        {/* Sem ficha: cardio cronometrado a um toque */}
        <section>
          <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Ou saia para se mexer</h2>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(CARDIO) as CardioSlug[]).map((slug) => (
              <Link key={slug} to={`/cardio/${slug}`} className="flex flex-col items-center gap-1 rounded-2xl bg-surface py-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-95">
                <span className="text-3xl">{CARDIO[slug].emoji}</span>
                <span className="text-sm font-bold">{CARDIO[slug].label}</span>
              </Link>
            ))}
          </div>
        </section>
      </>
    )

  // Próximo = o seguinte ao último feito, na ordem da ficha (empate no mesmo dia: o de depois)
  const last = workouts.reduce((best, w, i) => (w.last_done_on && (best < 0 || w.last_done_on >= (workouts[best].last_done_on ?? '')) ? i : best), -1)
  const next = workouts[(last + 1) % workouts.length]
  const names = next.items.map((i) => i.exercise.name)

  return (
    <Hero
      label={trainedToday ? 'Treino de hoje feito ✓ · o próximo é' : 'Seu próximo treino'}
      title={next.name}
      text={`${next.items.length} ${next.items.length === 1 ? 'exercício' : 'exercícios'} · ~${suggestedMinutes(next.items)} min`}
      badge={<span className="text-xl font-extrabold">{letter(next.name)}</span>}
    >
      <Link to={`/treinos/${next.id}`} className="flex items-center gap-3" aria-label={`Ver exercícios de ${next.name}`}>
        <span className="flex shrink-0 -space-x-3">
          {next.items.slice(0, 4).map((i) => (
            <span key={i.id} className="rounded-2xl ring-2 ring-surface"><ExerciseImage image={i.exercise.image} name={i.exercise.name} size={44} animate={false} /></span>
          ))}
        </span>
        <span className="line-clamp-2 min-w-0 flex-1 text-xs text-muted">{names.slice(0, 3).join(', ')}{names.length > 3 ? ` e mais ${names.length - 3}` : ''}</span>
      </Link>
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <Link to={`/treinos/${next.id}/iniciar`} className={`flex h-12 items-center justify-center gap-2 rounded-2xl font-bold active:scale-[0.98] ${trainedToday ? 'bg-soft text-link' : 'bg-primary text-white'}`}>
          <Play className="size-5 fill-current" /> {trainedToday ? 'Fazer agora' : 'Iniciar treino'}
        </Link>
        <button onClick={openTrain} className="flex h-12 items-center gap-1.5 rounded-2xl bg-soft px-4 font-bold text-link active:scale-[0.98]">
          <Plus className="size-5" /> Outro
        </button>
      </div>
    </Hero>
  )
}

function Hero({ label, title, text, badge, children }: { label: string; title: string; text?: string; badge: ReactNode; children: ReactNode }) {
  return (
    <Card className="space-y-4">
      <div className="flex items-center gap-4">
        <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orchid to-primary text-white">{badge}</span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-semibold text-muted">{label}</span>
          <span className="block truncate text-xl font-extrabold">{title}</span>
          {text && <span className="block text-sm text-muted">{text}</span>}
        </span>
      </div>
      {children}
    </Card>
  )
}

/** A semana: dias treinados, quanto falta para a meta e o tempo contra a semana passada (até o mesmo dia). */
function WeekCard({ t }: { t: Training }) {
  const done = t.trained.length
  const left = t.weekly_goal - done
  const diff = t.minutes - t.minutes_before
  const today = isoDate()
  return (
    <Card className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-lg font-extrabold">{left <= 0 ? 'Meta da semana batida! 🎉' : `${left === 1 ? 'Falta 1 treino' : `Faltam ${left} treinos`} na semana`}</p>
        <p className="shrink-0 text-sm font-semibold text-muted">{done} de {t.weekly_goal}</p>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WD.map((d, i) => {
          const date = addDays(t.week_start, i)
          const ok = t.trained.includes(date)
          return (
            <div key={i} aria-label={`${parseIso(date).toLocaleDateString('pt-BR', { weekday: 'long' })}: ${ok ? 'treinou' : date > today ? 'ainda não chegou' : 'sem treino'}`}>
              <p className={`mb-1 text-xs font-semibold ${date === today ? 'text-link' : 'text-muted'}`}>{d}</p>
              <span className={`mx-auto flex size-9 items-center justify-center rounded-full text-sm font-semibold ${ok ? 'bg-primary text-white' : date === today ? 'border-2 border-primary text-link' : date > today ? 'border border-dashed border-line text-muted' : 'bg-soft text-muted'}`}>
                {ok ? <Check className="size-5" strokeWidth={3} /> : parseIso(date).getDate()}
              </span>
            </div>
          )
        })}
      </div>
      {t.total > 0 && (
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-2xl bg-soft p-3">
            <p className="flex items-center gap-1.5 font-bold"><Flame className="size-4 text-coral" /> {t.streak} {t.streak === 1 ? 'dia' : 'dias'}</p>
            <p className="text-xs text-muted">em sequência</p>
          </div>
          <Link to="/progresso?aba=treinos" className="rounded-2xl bg-soft p-3 active:scale-[0.98]">
            <p className="font-bold">{mins(t.minutes)}</p>
            <p className="flex items-center gap-1 text-xs text-muted">
              {Math.abs(diff) < 5 || (t.minutes_before === 0 && t.minutes === 0) ? (
                'nesta semana'
              ) : diff > 0 ? (
                <><TrendingUp className="size-3.5 text-fiber" /> {mins(diff)} a mais que na passada</>
              ) : (
                <><TrendingDown className="size-3.5" /> {mins(-diff)} a menos que na passada</>
              )}
            </p>
          </Link>
        </div>
      )}
    </Card>
  )
}
