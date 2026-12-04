import { ChevronRight, Copy, Replace } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ask } from '../components/Dialog'
import { ExerciseImage } from '../components/ExerciseImage'
import { ImportWorkoutButton } from '../components/ImportWorkoutButton'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { BackButton, Button, Spinner } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { User, Workout } from '../lib/types'
import { prescription } from '../lib/workout'

interface Template {
  slug: string
  name: string
  level: string
  days: number
  description: string
  workouts: { title: string; items: { sets: number; reps: string; exercise: { id: number; name: string; image: string | null } }[] }[]
}

const LETTERS = 'ABCDEFGHIJ'

/** Fichas prontas: escolher, ver os exercícios e copiar (adicionar ou substituir a minha ficha). */
export function TemplatesPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { user, setUser } = useAuth()
  const [templates, setTemplates] = useState<Template[] | null>(null)
  const [mine, setMine] = useState(0)
  const [open, setOpen] = useState<Template | null>(null)
  const [busy, setBusy] = useState<'add' | 'replace' | null>(null)

  useEffect(() => {
    api<{ templates: Template[] }>('/workout-templates').then((r) => setTemplates(r.templates))
    api<{ workouts: Workout[] }>('/workouts').then((r) => setMine(r.workouts.length)).catch(() => {})
  }, [])

  const copy = async (t: Template, mode: 'add' | 'replace') => {
    if (mode === 'replace' && !(await ask({ title: 'Substituir sua ficha?', text: `Seus ${mine} ${mine === 1 ? 'treino sai' : 'treinos saem'} da ficha (os treinos já feitos continuam no histórico).`, confirmLabel: 'Substituir', danger: true }))) return
    setBusy(mode)
    try {
      const r = await api<{ workouts: Workout[]; days: number }>(`/workout-templates/${t.slug}/copy`, { method: 'POST', body: { mode } })
      const goal = user?.weekly_workout_goal ?? 3
      toast({
        text: `${t.name} na sua ficha ✓ Ajuste à vontade.`,
        ...(r.days !== goal
          ? {
              action: {
                label: `Meta: ${r.days}/semana`,
                run: () =>
                  api<{ user: User }>('/me/preferences', { method: 'PUT', body: { weekly_workout_goal: r.days } })
                    .then((x) => {
                      setUser(x.user)
                      toast({ text: `Meta: ${r.days} treinos por semana ✓` })
                    })
                    .catch(() => {}),
              },
            }
          : {}),
      })
      navigate('/treinos', { replace: true })
    } catch (e) {
      toast({ text: (e as ApiError).message })
      setBusy(null)
    }
  }

  if (!templates) return <Spinner />

  return (
    <div className="safe-top mx-auto max-w-lg px-5 pt-4 pb-10">
      <header className="mb-1 flex items-center gap-3">
        <BackButton onClick={() => navigate(-1)} />
        <h1 className="text-xl font-bold">Fichas prontas</h1>
      </header>
      <p className="mb-5 pl-[52px] text-sm text-muted">Copie para a sua ficha e ajuste do seu jeito.</p>

      <div className="mb-4 empty:hidden"><ImportWorkoutButton /></div>

      <ul className="space-y-3">
        {templates.map((t) => (
          <li key={t.slug}>
            <button onClick={() => setOpen(t)} className="w-full rounded-[var(--radius-card)] bg-surface p-4 text-left shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold">{t.name}</p>
                  <p className="mt-0.5 text-xs text-muted">{t.level} · {t.days}x por semana</p>
                </div>
                <ChevronRight className="mt-0.5 size-5 shrink-0 text-muted" />
              </div>
              <p className="mt-2 text-sm text-muted">{t.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {t.workouts.map((w, i) => (
                  <span key={i} className="flex items-center gap-1.5 rounded-full bg-soft py-1 pr-3 pl-1 text-xs font-semibold">
                    <span className="flex size-5 items-center justify-center rounded-full bg-gradient-to-br from-orchid to-primary text-[10px] font-extrabold text-white">{LETTERS[i]}</span>
                    {w.title}
                  </span>
                ))}
              </div>
            </button>
          </li>
        ))}
      </ul>

      <Sheet open={!!open} onClose={() => (busy ? null : setOpen(null))} title={open?.name}>
        {open && (
          <div className="space-y-4">
            <p className="-mt-1 text-sm text-muted">{open.level} · {open.days}x por semana · {open.workouts.length} {open.workouts.length === 1 ? 'treino' : 'treinos'}</p>
            {open.workouts.map((w, i) => (
              <section key={i}>
                <p className="mb-2 flex items-center gap-2 font-bold">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-orchid to-primary text-sm font-extrabold text-white">{LETTERS[i]}</span>
                  {w.title}
                </p>
                <ul className="divide-y divide-line rounded-2xl bg-soft">
                  {w.items.map((it, j) => (
                    <li key={j} className="flex items-center gap-3 px-2 py-1.5">
                      <ExerciseImage image={it.exercise.image} name={it.exercise.name} size={40} animate={false} />
                      <span className="min-w-0 flex-1 truncate text-sm">{it.exercise.name}</span>
                      <span className="shrink-0 pr-1 text-sm font-semibold text-link">{prescription(it)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}

            {/* Copiar: sem ficha = um botão; com ficha = adicionar (principal) ou substituir */}
            <div className="space-y-2 pt-1">
              <Button onClick={() => copy(open, 'add')} loading={busy === 'add'} disabled={!!busy}>
                <Copy className="size-5" /> {mine > 0 ? 'Adicionar à minha ficha' : 'Copiar para minha ficha'}
              </Button>
              {mine > 0 && (
                <Button variant="ghost" onClick={() => copy(open, 'replace')} loading={busy === 'replace'} disabled={!!busy}>
                  <Replace className="size-5" /> Substituir minha ficha
                </Button>
              )}
              <p className="text-center text-xs text-muted">Depois é só tocar no treino e em Editar para trocar exercícios, séries e repetições.</p>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  )
}
