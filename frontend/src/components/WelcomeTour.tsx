import { AnimatePresence, motion } from 'framer-motion'
import { Clock, Dumbbell, Sparkles, Target } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useModules, type Module } from '../lib/modules'
import type { Meal, User } from '../lib/types'
import { fmtKcal } from './Ring'
import { Sheet } from './Sheet'
import { Button } from './ui'

const seenKey = (userId: number) => `dt_welcome:${userId}`

/**
 * Boas-vindas (uma vez por conta, no primeiro acesso à tela inicial):
 * mostra como o app ficou montado — refeições e horários, meta de treinos por semana e metas do dia —
 * com atalho para ajustar cada um. Depois o "Comece por aqui" guia os primeiros registros.
 */
export function WelcomeTour() {
  const { user, goal, setUser } = useAuth()
  const navigate = useNavigate()
  const { has } = useModules()
  const isNew = user ? Date.now() - new Date(user.created_at).getTime() < 14 * 86_400_000 : false
  const [open, setOpen] = useState(() => !!user && isNew && !localStorage.getItem(seenKey(user.id)))
  const [step, setStep] = useState(0)
  const [meals, setMeals] = useState<Meal[] | null>(null)
  const [weekly, setWeekly] = useState(user?.weekly_workout_goal ?? 3)

  useEffect(() => {
    if (open && has('food')) api<{ meals: Meal[] }>('/meals').then((r) => setMeals(r.meals.filter((m) => m.active))).catch(() => setMeals([]))
  }, [open])

  // Sem passos para mostrar (ex.: só Peso), não há o que apresentar
  if (!user || (!has('food') && !has('workouts'))) return null

  const close = () => {
    localStorage.setItem(seenKey(user.id), '1')
    setOpen(false)
    // Meta de treinos ajustada aqui: salva ao sair
    if (weekly !== (user.weekly_workout_goal ?? 3)) {
      api<{ user: User }>('/me/preferences', { method: 'PUT', body: { weekly_workout_goal: weekly } }).then((r) => setUser(r.user)).catch(() => {})
    }
  }
  const goTo = (path: string) => {
    close()
    navigate(path)
  }

  const allSteps: { module?: Module; icon: ReactNode; title: string; body: ReactNode; action?: { label: string; run: () => void } }[] = [
    {
      icon: <Sparkles className="size-7" />,
      title: `Que bom ter você aqui, ${user.name.split(' ')[0]}!`,
      body: <p>Veja rapidinho como o app ficou montado para você. Tudo pode ser mudado depois em <strong>Ajustes</strong>.</p>,
    },
    {
      module: 'food',
      icon: <Clock className="size-7" />,
      title: 'Suas refeições do dia',
      body: (
        <>
          <p>Ao registrar, o app já abre na refeição do horário. Renomeie, mude os horários ou tire as que você não faz.</p>
          <ul className="mt-3 space-y-1.5 text-left">
            {(meals ?? []).map((m) => (
              <li key={m.id} className="flex items-center justify-between rounded-xl bg-soft px-3 py-2 text-sm">
                <span className="font-semibold">{m.name}</span>
                <span className="text-muted">{m.time ?? '—'}</span>
              </li>
            ))}
            {!meals && <li className="h-24 animate-pulse rounded-xl bg-soft" />}
          </ul>
        </>
      ),
      action: { label: 'Ajustar refeições', run: () => goTo('/refeicoes') },
    },
    {
      module: 'workouts',
      icon: <Dumbbell className="size-7" />,
      title: 'Treinos por semana',
      body: (
        <>
          <p>Quantos dias por semana você quer treinar? O anel de Treinos mostra seu avanço na semana.</p>
          <div className="mt-4 flex items-center justify-center gap-4">
            <button onClick={() => setWeekly((n) => Math.max(1, n - 1))} aria-label="Menos um treino" className="flex size-12 items-center justify-center rounded-full bg-soft text-2xl text-link active:scale-90">−</button>
            <span className="w-36">
              <span className="block font-display text-4xl font-semibold">{weekly}</span>
              <span className="text-sm text-muted">{weekly === 1 ? 'treino' : 'treinos'} por semana</span>
            </span>
            <button onClick={() => setWeekly((n) => Math.min(7, n + 1))} aria-label="Mais um treino" className="flex size-12 items-center justify-center rounded-full bg-soft text-2xl text-link active:scale-90">+</button>
          </div>
          <p className="mt-4 text-sm text-muted">Na aba <strong>Treinos</strong> você monta sua ficha (Treino A, B, C…).</p>
        </>
      ),
    },
    {
      module: 'food',
      icon: <Target className="size-7" />,
      title: 'Suas metas do dia',
      body: (
        <>
          <p>Calorias, macros e água que o app acompanha todo dia.</p>
          {goal && (
            <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
              <span className="rounded-xl bg-soft py-2"><strong className="block text-base">{fmtKcal(goal.kcal)}</strong>kcal</span>
              <span className="rounded-xl bg-soft py-2"><strong className="block text-base">{fmtKcal(goal.protein_g)} g</strong>proteína</span>
              <span className="rounded-xl bg-soft py-2"><strong className="block text-base">{(goal.water_ml / 1000).toLocaleString('pt-BR')} L</strong>água</span>
            </div>
          )}
        </>
      ),
      action: { label: 'Ajustar metas', run: () => goTo('/metas') },
    },
  ]
  const steps = allSteps.filter((x) => !x.module || has(x.module))

  const s = steps[step]
  const last = step === steps.length - 1

  return (
    <Sheet open={open} onClose={close}>
      <div className="text-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }}>
            <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-link">{s.icon}</span>
            <h2 className="mb-2 text-xl font-bold">{s.title}</h2>
            <div className="text-muted [&_p]:leading-relaxed [&_strong]:text-ink">{s.body}</div>
          </motion.div>
        </AnimatePresence>

        {/* Bolinhas de progresso */}
        <div className="my-5 flex justify-center gap-1.5" aria-label={`Passo ${step + 1} de ${steps.length}`}>
          {steps.map((_, i) => (
            <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-primary' : 'w-1.5 bg-line'}`} />
          ))}
        </div>

        <Button onClick={() => (last ? close() : setStep(step + 1))}>{last ? 'Começar' : step === 0 ? 'Vamos lá' : 'Próximo'}</Button>
        <div className="mt-2 flex justify-center gap-6 text-sm font-semibold">
          {s.action ? (
            <button onClick={s.action.run} className="py-2 text-link">{s.action.label}</button>
          ) : null}
          {!last && <button onClick={close} className="py-2 text-muted">Pular</button>}
        </div>
      </div>
    </Sheet>
  )
}
