import { AnimatePresence, motion } from 'framer-motion'
import { Camera, ChartLine, Check, Droplet, Dumbbell, House, Plus, Scale, Settings, Users, Utensils, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom'
import { NewWorkoutSheet } from './NewWorkoutSheet'
import { Sheet } from './Sheet'
import { TrainSheet } from './TrainSheet'
import { useToast } from './Toast'
import { useAiStatus } from '../lib/ai'
import { api, ApiError } from '../lib/api'
import { isoDate } from '../lib/date'
import { mealForNow } from '../lib/meals'
import { useModules, type Module } from '../lib/modules'
import type { Meal } from '../lib/types'

type Tab = { to: string; label: string; icon: LucideIcon }
const HOME: Tab = { to: '/', label: 'Hoje', icon: House }
const WORKOUTS: Tab = { to: '/treinos', label: 'Treinos', icon: Dumbbell }
const GROUPS: Tab = { to: '/grupos', label: 'Grupos', icon: Users }
const PROGRESS: Tab = { to: '/progresso', label: 'Progresso', icon: ChartLine }
const SETTINGS: Tab = { to: '/ajustes', label: 'Ajustes', icon: Settings }

/** Abas dos dois lados do "+", conforme os módulos. Progresso ocupa o lugar de quem está desligado. */
function tabsFor(has: (m: Module) => boolean, onlyWeight: boolean): [Tab[], Tab[]] {
  if (onlyWeight) return [[HOME], [SETTINGS]] // o Progresso já é a tela inicial
  if (!has('workouts')) return [[HOME, PROGRESS], [SETTINGS]]
  return [[HOME, WORKOUTS], [has('groups') ? GROUPS : PROGRESS, SETTINGS]]
}

/** Avisa as telas abertas que algo mudou (ex.: água adicionada pelo "+"). */
export const notifyChanged = () => window.dispatchEvent(new Event('dt:changed'))

/** Abre a folha "Treinar" de qualquer tela. */
export const openTrain = () => window.dispatchEvent(new Event('dt:train'))

/** Abre as opções de montar a ficha (foto, ficha pronta ou do zero) de qualquer tela. */
export const openNewWorkout = (title = 'Montar minha ficha') => window.dispatchEvent(new CustomEvent('dt:new-workout', { detail: title }))

/** Volta para a folha "Treinar" depois de sair dela (ex.: editar um treino): reabre ao montar o Layout. */
const REOPEN_TRAIN = 'dt_reopen_train'
export const reopenTrainOnReturn = () => sessionStorage.setItem(REOPEN_TRAIN, '1')

/** Shell com navegação inferior, botão central de ações rápidas e transição entre abas. */
export function Layout() {
  const location = useLocation()
  const outlet = useOutlet()
  const mainRef = useRef<HTMLElement>(null)
  const [quick, setQuick] = useState(false)
  const [train, setTrain] = useState(false)
  const [newWorkout, setNewWorkout] = useState({ open: false, title: '' })

  const { has, onlyWeight } = useModules()
  const [left, right] = tabsFor(has, onlyWeight)

  const navigate = useNavigate()
  // Com uma ação só, o "+" vai direto nela
  const plus = () => {
    if (!has('food') && has('workouts') && !has('weight')) setTrain(true)
    else if (onlyWeight) navigate('/?registrar=1')
    else setQuick(true)
  }
  useEffect(() => {
    const invite = localStorage.getItem('dt_invite')
    if (invite) navigate(`/g/${invite}`)
  }, [navigate])

  useEffect(() => {
    if (sessionStorage.getItem(REOPEN_TRAIN)) {
      sessionStorage.removeItem(REOPEN_TRAIN)
      setTrain(true)
    }
    const onTrain = () => setTrain(true)
    const onNew = (e: Event) => setNewWorkout({ open: true, title: (e as CustomEvent<string>).detail })
    window.addEventListener('dt:train', onTrain)
    window.addEventListener('dt:new-workout', onNew)
    return () => {
      window.removeEventListener('dt:train', onTrain)
      window.removeEventListener('dt:new-workout', onNew)
    }
  }, [])

  // Cada aba abre no topo
  useEffect(() => {
    window.scrollTo(0, 0)
    mainRef.current?.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <div className="mx-auto flex h-full max-w-lg flex-col">
      <main ref={mainRef} className="relative flex-1 overflow-y-auto overflow-x-hidden pb-36">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 backdrop-blur-lg">
        <div className="relative mx-auto flex max-w-lg">
          <TabGroup tabs={left} />
          <div className="flex w-1/5 shrink-0 justify-center">
            <motion.button
              onClick={plus}
              aria-label="Registrar"
              whileTap={{ scale: 0.9 }}
              animate={{ rotate: quick ? 45 : 0 }}
              className="-mt-6 flex size-14 items-center justify-center rounded-full bg-primary text-white shadow-lg ring-4 ring-bg"
            >
              <Plus className="size-7" strokeWidth={2.75} />
            </motion.button>
          </div>
          <TabGroup tabs={right} />
        </div>
      </nav>

      <QuickActions open={quick} onClose={() => setQuick(false)} />
      <TrainSheet open={train} onClose={() => setTrain(false)} />
      <NewWorkoutSheet {...newWorkout} onClose={() => setNewWorkout((w) => ({ ...w, open: false }))} />
    </div>
  )
}

/** Abas de um lado do "+" (os lados têm a mesma largura: o botão fica sempre no centro) */
function TabGroup({ tabs }: { tabs: Tab[] }) {
  return (
    <div className="flex min-w-0 flex-1">
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.to === '/'} className="relative flex flex-1 flex-col items-center gap-0.5 py-2.5 text-xs font-semibold">
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span layoutId="tab-pill" className="absolute top-1.5 h-8 w-14 rounded-full bg-orchid/15" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />
              )}
              <tab.icon className={`relative size-6 transition-colors ${isActive ? 'text-link' : 'text-muted'}`} strokeWidth={isActive ? 2.4 : 2} />
              <span className={isActive ? 'text-link' : 'text-muted'}>{tab.label}</span>
            </>
          )}
        </NavLink>
      ))}
    </div>
  )
}

function QuickActions({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [meals, setMeals] = useState<Meal[] | null>(null)
  const [busy, setBusy] = useState(false)
  const { has } = useModules()
  const food = has('food')
  const ai = useAiStatus()

  useEffect(() => {
    if (open && food && !meals) api<{ meals: Meal[] }>('/meals').then((r) => setMeals(r.meals)).catch(() => {})
  }, [open, food, meals])

  const go = (to: string) => {
    onClose()
    navigate(to)
  }

  const water = async (ml: number) => {
    setBusy(true)
    try {
      const r = await api<{ water: { id: number } }>('/water', { method: 'POST', body: { date: isoDate(), ml } })
      notifyChanged()
      toast({
        text: `+${ml} ml de água 💧`,
        action: { label: 'Desfazer', run: () => api(`/water/${r.water.id}`, { method: 'DELETE' }).then(notifyChanged).catch(() => {}) },
      })
      onClose()
    } catch (e) {
      toast({ text: (e as ApiError).message })
    } finally {
      setBusy(false)
    }
  }

  const suggested = meals ? mealForNow(meals) : undefined

  return (
    <Sheet open={open} onClose={onClose} title="Registrar">
      <div className="space-y-3">
        {food && ai?.available && (
          <button onClick={() => go(`/adicionar?foto=1${suggested ? `&refeicao=${suggested.id}` : ''}`)} className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-primary font-bold text-white active:scale-[0.98]">
            <Camera className="size-5" /> Fotografar o prato
          </button>
        )}
        {/* Uma ação por módulo ligado; o resto (outra refeição, outra quantidade) se ajusta na própria tela */}
        <div className="grid auto-cols-fr grid-flow-col gap-2">
          {food && <QuickTile icon={Utensils} label="Refeição" onClick={() => go(suggested ? `/adicionar?refeicao=${suggested.id}` : '/adicionar')} />}
          {has('workouts') && <QuickTile icon={Dumbbell} label="Treino" onClick={() => { onClose(); openTrain() }} />}
          {food && <QuickTile icon={Droplet} label="+250 ml" tone="water" disabled={busy} onClick={() => water(250)} />}
          {has('weight') && <QuickTile icon={Scale} label="Peso" onClick={() => go('/progresso?aba=peso&registrar=1')} />}
        </div>
      </div>
    </Sheet>
  )
}

/** Atalho grande (ícone + nome). */
export function QuickTile({ icon: Icon, label, onClick, tone = 'primary', disabled, done }: {
  icon: LucideIcon
  label: string
  onClick: () => void
  tone?: 'primary' | 'water'
  disabled?: boolean
  done?: boolean
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.95 }}
      onClick={onClick}
      disabled={disabled}
      className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl bg-surface px-2 py-3 text-center shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] disabled:opacity-60"
    >
      <span className={`relative flex size-11 items-center justify-center rounded-full ${tone === 'water' ? 'bg-water/15 text-water-ink' : 'bg-orchid/15 text-link'}`}>
        <Icon className="size-6" />
        {done && <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-primary text-white ring-2 ring-surface"><Check className="size-3" strokeWidth={3.5} /></span>}
      </span>
      <span className="w-full truncate text-sm font-bold">{label}</span>
    </motion.button>
  )
}
