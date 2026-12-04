import { AnimatePresence, motion } from 'framer-motion'
import { Check, Pause, Play, Plus, SlidersHorizontal, Undo2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { clock, restDoneAlert, unlockAudio, type RunItem } from '../lib/run'
import { useVisibleArea } from '../lib/viewport'
import { hasDistance, minutesOf, secondsOf } from '../lib/workout'
import { ExerciseImage } from './ExerciseImage'
import { Ring } from './Ring'
import { Sheet } from './Sheet'
import { BackButton, Button } from './ui'

const toText = (n: number | null | undefined) => (n == null ? '' : String(n).replace('.', ','))
const toKg = (s: string) => (s.trim() ? Math.max(0, Number(s.replace(',', '.'))) || null : null)

/** Tela cheia da execução. Com o teclado aberto, o conteúdo cabe na parte visível (o iPhone também a desloca) */
function RunnerShell({ area, children }: { area: ReturnType<typeof useVisibleArea>; children: ReactNode }) {
  return (
    <motion.div className="fixed inset-0 z-40 bg-bg" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
      <div className="absolute inset-x-0" style={area.keyboard ? { top: area.top, height: area.height } : { top: 0, bottom: 0 }}>
        <div className={`mx-auto flex h-full max-w-lg flex-col px-5 ${area.keyboard ? 'pt-3 pb-3' : 'safe-top'}`}>{children}</div>
      </div>
    </motion.div>
  )
}

const footer = (keyboard: boolean) => `shrink-0 pt-3 ${keyboard ? '' : 'pb-[calc(env(safe-area-inset-bottom)+1.25rem)]'}`

function RunnerHeader({ name, position, onClose, onAdjust }: { name: string; position: string; onClose: () => void; onAdjust: () => void }) {
  return (
    <header className="flex shrink-0 items-center gap-3 py-3">
      <BackButton onClick={onClose} label="Ver a lista do treino" icon="down" />
      <div className="min-w-0 flex-1">
        <h2 className="line-clamp-2 text-lg leading-tight font-bold">{name}</h2>
        <p className="text-xs text-muted">{position}</p>
      </div>
      <button onClick={onAdjust} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-soft px-4 text-sm font-semibold text-link active:scale-95">
        <SlidersHorizontal className="size-4" /> Ajustar
      </button>
    </header>
  )
}

/** Carga em kg: −2,5 / digitar / +2,5 */
function KgStepper({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const bump = (d: number) => onChange(toText(Math.max(0, Math.round(((toKg(value) ?? 0) + d) * 10) / 10)))
  const button = 'flex size-14 shrink-0 items-center justify-center rounded-2xl bg-surface text-lg font-bold text-link active:scale-90'
  return (
    <div className="flex items-center justify-between gap-2">
      <button type="button" onClick={() => bump(-2.5)} aria-label="Menos 2,5 kg" className={button}>−2,5</button>
      <label className="flex h-14 min-w-0 flex-1 cursor-text items-center justify-center gap-1">
        <input
          aria-label="Carga em kg"
          inputMode="decimal"
          placeholder="0"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))}
          onFocus={(e) => e.target.select()}
          style={{ width: `${Math.max(value.length, 1) + 0.6}ch` }}
          className="min-w-10 bg-transparent text-right text-4xl font-extrabold outline-none placeholder:text-muted/40"
        />
        <span className="font-semibold text-muted">kg</span>
      </label>
      <button type="button" onClick={() => bump(2.5)} aria-label="Mais 2,5 kg" className={button}>+2,5</button>
    </div>
  )
}

/**
 * Um exercício em séries: a série atual, a carga e um botão grande. O descanso acontece na mesma tela
 * (dá para acertar a carga da próxima enquanto descansa). Tocar numa série feita corrige ou desfaz.
 */
export function ExerciseRunner(props: {
  item: RunItem
  now: number
  position: string
  /** Só enquanto descansa */
  restEndsAt: number | null
  restSeconds: number
  notice: { text: string; undoKey?: string } | null
  onUndoNotice: () => void
  onCompleteSet: (kg: number | null) => void
  onEditSet: (index: number, kg: number | null) => void
  onUndoSet: (index: number) => void
  onAddSet: () => void
  onAdjustRest: (deltaSeconds: number) => void
  onSkipRest: () => void
  onNext: () => void
  onAdjust: () => void
  onClose: () => void
}) {
  const { item, now, restEndsAt, restSeconds, notice } = props
  const area = useVisibleArea()
  const small = area.height < 700
  const resting = restEndsAt !== null
  const remaining = resting ? restEndsAt - now : 0
  const complete = item.setsDone >= item.sets
  const setNumber = Math.min(item.setsDone + 1, item.sets)

  // Carga sugerida: a da série anterior hoje, senão a mesma série da última vez. O que a pessoa digitar vale mais
  const suggested = item.loads?.[item.setsDone - 1] ?? item.lastLoads?.[item.setsDone] ?? item.lastLoads?.[item.lastLoads.length - 1] ?? null
  const setId = `${item.key}:${item.setsDone}`
  const [typed, setTyped] = useState<{ id: string; kg: string } | null>(null)
  const kg = typed?.id === setId ? typed.kg : toText(suggested)

  // Série por tempo (prancha): cronômetro da série; no fim, avisa e conclui a série
  const holdSeconds = secondsOf(item.reps)
  const [hold, setHold] = useState<{ id: string; endsAt: number } | null>(null)
  const holdEndsAt = hold?.id === setId ? hold.endsAt : null
  const holdLeft = holdEndsAt ? Math.max(0, holdEndsAt - now) : holdSeconds * 1000
  const finishSet = () => {
    setHold(null)
    props.onCompleteSet(holdSeconds > 0 ? null : toKg(kg))
  }
  useEffect(() => {
    if (holdEndsAt && holdEndsAt <= now) {
      restDoneAlert()
      finishSet()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, holdEndsAt])

  const [editing, setEditing] = useState<number | null>(null)
  const [editKg, setEditKg] = useState('')
  const size = small ? 150 : 220

  return (
    <RunnerShell area={area}>
        <RunnerHeader name={item.exercise.name} position={props.position} onClose={props.onClose} onAdjust={props.onAdjust} />

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {/* Séries: feitas (tocar corrige), a atual e as que faltam */}
          <div className={`flex-wrap justify-center gap-2 p-1 ${area.keyboard ? 'hidden' : 'flex'}`} aria-label={`${item.setsDone} de ${item.sets} séries feitas`}>
            {Array.from({ length: item.sets }).map((_, i) =>
              i < item.setsDone ? (
                <button
                  key={i}
                  onClick={() => {
                    setEditKg(toText(item.loads?.[i]))
                    setEditing(i)
                  }}
                  aria-label={`Corrigir série ${i + 1}`}
                  className="flex h-11 min-w-12 items-center justify-center gap-1 rounded-xl bg-primary px-2.5 text-sm font-bold text-white active:scale-95"
                >
                  <Check className="size-4" strokeWidth={3} />{item.loads?.[i] ? toText(item.loads[i]) : ''}
                </button>
              ) : (
                <span key={i} className={`flex h-11 min-w-12 items-center justify-center rounded-xl bg-soft text-sm font-bold ${i === item.setsDone ? 'text-link ring-2 ring-primary' : 'text-muted'}`}>{i + 1}</span>
              ),
            )}
            {item.sets < 10 && (
              <button onClick={props.onAddSet} aria-label="Mais uma série" className="flex h-11 min-w-12 items-center justify-center rounded-xl border-2 border-dashed border-line text-link active:scale-95">
                <Plus className="size-4" strokeWidth={3} />
              </button>
            )}
          </div>

          {resting && notice && !area.keyboard && (
            <p className="mt-3 flex items-center justify-center gap-3 text-sm font-semibold" role="status">
              <span className="truncate">{notice.text}</span>
              {notice.undoKey && <button onClick={props.onUndoNotice} className="shrink-0 py-1 text-link">Desfazer</button>}
            </p>
          )}

          <div className={`min-h-0 flex-1 flex-col items-center justify-center gap-4 py-3 text-center ${area.keyboard ? 'hidden' : 'flex'}`}>
            <AnimatePresence mode="wait" initial={false}>
              {resting ? (
                <motion.div key="rest" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="flex w-full flex-col items-center gap-4">
                  <div className="flex w-full items-center justify-between">
                    <button onClick={() => props.onAdjustRest(-15)} aria-label="Menos 15 segundos de descanso" className="size-14 rounded-2xl bg-soft font-bold text-link active:scale-90">−15</button>
                    <Ring value={remaining} max={Math.max(restSeconds * 1000, remaining)} size={size - 20} stroke={12} color="var(--color-lavender)">
                      <span className={`font-mono font-bold tabular-nums ${small ? 'text-3xl' : 'text-5xl'}`} role="timer" aria-live="off">{clock(remaining + 999)}</span>
                      <span className="text-sm text-muted">descanso</span>
                    </Ring>
                    <button onClick={() => props.onAdjustRest(15)} aria-label="Mais 15 segundos de descanso" className="size-14 rounded-2xl bg-soft font-bold text-link active:scale-90">+15</button>
                  </div>
                  <div className="flex items-center gap-3 text-left">
                    <ExerciseImage image={item.exercise.image} name={item.exercise.name} size={64} />
                    <div>
                      <p className="text-xs font-semibold text-muted">A seguir</p>
                      <p className="font-bold">Série {setNumber} · {item.reps}{/^\d[\d-]*$/.test(item.reps) ? ' repetições' : ''}</p>
                    </div>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="set" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="flex flex-col items-center gap-4">
                  <ExerciseImage image={item.exercise.image} name={item.exercise.name} size={size} />
                  {complete ? (
                    <p className="text-2xl font-bold text-link">Feito ✓</p>
                  ) : (
                    <div>
                      <p className="text-sm font-semibold text-muted">Série {setNumber} de {item.sets}</p>
                      {holdSeconds > 0 ? (
                        <p className="font-mono text-5xl font-bold text-link tabular-nums" role="timer" aria-live="off">{clock(holdLeft + (holdEndsAt ? 999 : 0))}</p>
                      ) : (
                        <p className="text-5xl leading-tight font-bold text-link">{item.reps}</p>
                      )}
                      {holdSeconds === 0 && /^\d/.test(item.reps) && <p className="text-sm text-muted">repetições</p>}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
            {item.notes && <p className="rounded-2xl bg-soft px-3 py-2 text-sm">{item.notes}</p>}
          </div>

          {/* Carga da série (não vale para séries por tempo, como a prancha) */}
          {holdSeconds === 0 && !complete && (
            <div className="mt-auto shrink-0 rounded-[var(--radius-card)] bg-soft p-3">
              <KgStepper value={kg} onChange={(v) => setTyped({ id: setId, kg: v })} />
              {!!item.lastLoads?.length && <p className="mt-2 text-center text-xs text-muted">Última vez: {item.lastLoads.map((v) => v.toLocaleString('pt-BR')).join(' · ')} kg</p>}
            </div>
          )}
        </div>

        <div className={footer(area.keyboard)}>
          {complete ? (
            <Button onClick={props.onNext} className="!h-16 text-lg">Continuar</Button>
          ) : resting ? (
            <Button onClick={props.onSkipRest} className="!h-16 text-lg"><Play className="size-6 fill-current" /> Começar série {setNumber}</Button>
          ) : holdSeconds > 0 && !holdEndsAt ? (
            <div className="grid grid-cols-[1fr_auto] gap-2">
              <Button onClick={() => { unlockAudio(); setHold({ id: setId, endsAt: Date.now() + holdSeconds * 1000 }) }} className="!h-16 text-lg"><Play className="size-6 fill-current" /> Iniciar {holdSeconds} s</Button>
              <Button variant="ghost" onClick={finishSet} aria-label={`Concluir série ${setNumber}`} className="!h-16 !w-16 !px-0"><Check className="size-6" strokeWidth={3} /></Button>
            </div>
          ) : (
            <Button onClick={finishSet} className="!h-16 text-lg"><Check className="size-6" strokeWidth={3} /> Concluir série {setNumber}</Button>
          )}
        </div>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={`Série ${(editing ?? 0) + 1}`}>
        <div className="space-y-4">
          {holdSeconds === 0 && <div className="rounded-[var(--radius-card)] bg-soft p-3"><KgStepper value={editKg} onChange={setEditKg} /></div>}
          <div className={holdSeconds === 0 ? 'grid grid-cols-2 gap-2' : ''}>
            <Button variant="ghost" onClick={() => { props.onUndoSet(editing!); setEditing(null) }}><Undo2 className="size-5" /> Desfazer</Button>
            {holdSeconds === 0 && <Button onClick={() => { props.onEditSet(editing!, toKg(editKg)); setEditing(null) }}>Salvar</Button>}
          </div>
        </div>
      </Sheet>
    </RunnerShell>
  )
}

/** Cardio por tempo: contagem regressiva com pausar/continuar. */
export function TimedRunner(props: {
  item: RunItem
  now: number
  position: string
  endsAt: number | null
  leftMs: number | null
  onStart: () => void
  onPause: () => void
  onResume: () => void
  onFinish: () => void
  onDistance: (km: number | null) => void
  onAdjust: () => void
  onClose: () => void
}) {
  const { item, now, endsAt, leftMs } = props
  const area = useVisibleArea()
  const small = area.height < 700
  const [km, setKm] = useState(item.distanceKm ? String(item.distanceKm).replace('.', ',') : '')
  useEffect(() => setKm(item.distanceKm ? String(item.distanceKm).replace('.', ',') : ''), [item.key]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = minutesOf(item.reps) * 60_000
  const running = endsAt !== null
  const paused = !running && leftMs !== null
  const remaining = running ? Math.max(0, endsAt - now) : paused ? leftMs : total

  return (
    <RunnerShell area={area}>
        <RunnerHeader name={item.exercise.name} position={props.position} onClose={props.onClose} onAdjust={props.onAdjust} />

        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-y-auto text-center">
          <div className={`flex-col items-center gap-5 ${area.keyboard ? 'hidden' : 'flex'}`}>
          <ExerciseImage image={item.exercise.image} name={item.exercise.name} size={small ? 80 : 120} animate={running} />
          <Ring value={remaining} max={total} size={small ? 190 : 230} stroke={14} color="var(--color-orchid)">
            <span className="font-mono text-5xl font-bold tabular-nums" role="timer" aria-live="off">{clock(remaining + (running ? 999 : 0))}</span>
            <span className="text-sm text-muted">{paused ? 'pausado' : ''}</span>
          </Ring>
          </div>
          {item.notes && <p className="rounded-2xl bg-soft px-3 py-2 text-sm">{item.notes}</p>}
          {hasDistance(item.exercise) && (
            <label className="flex items-center gap-3 rounded-2xl bg-soft/70 px-4 py-2.5">
              <span className="text-sm font-medium">Distância</span>
              <input
                aria-label="Distância em km"
                inputMode="decimal"
                placeholder="opcional"
                value={km}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^\d.,]/g, '').slice(0, 6)
                  setKm(v)
                  const n = Number(v.replace(',', '.'))
                  props.onDistance(n > 0 ? Math.min(n, 500) : null)
                }}
                className="w-20 rounded-xl border border-line bg-surface py-1.5 text-center font-semibold outline-none focus:border-orchid"
              />
              <span className="text-sm text-muted">km</span>
            </label>
          )}
        </div>

        <div className={`${footer(area.keyboard)} space-y-2`}>
          {running ? (
            <Button variant="ghost" onClick={props.onPause} className="!h-16 text-lg"><Pause className="size-5 fill-current" /> Pausar</Button>
          ) : paused ? (
            <Button onClick={props.onResume} className="!h-16 text-lg"><Play className="size-5 fill-current" /> Continuar</Button>
          ) : (
            <Button onClick={props.onStart} className="!h-16 text-lg"><Play className="size-5 fill-current" /> Iniciar {minutesOf(item.reps)} min</Button>
          )}
          <button onClick={props.onFinish} className="w-full py-2 text-sm font-medium text-muted">
            {running || paused ? 'Concluir agora' : 'Marcar como feito'}
          </button>
        </div>
    </RunnerShell>
  )
}

