import { ask } from '../components/Dialog'
import { Check, CloudUpload, Dumbbell, Flame, MoreHorizontal, Play, Plus, Timer, Undo2, X } from 'lucide-react'
import { HoldToDragItem } from '../components/HoldToDrag'
import { enqueue, flush, isOffline, newRef } from '../lib/outbox'
import { ExerciseRow, exerciseLine } from '../components/SessionSummary'
import { AnimatePresence, motion, Reorder } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ExerciseImage } from '../components/ExerciseImage'
import { ExercisePicker } from '../components/ExercisePicker'
import { ExerciseMenu } from '../components/ExerciseMenu'
import { ExerciseRunner, TimedRunner } from '../components/ExerciseRunner'
import { SetsSheet, type SetsValue } from '../components/SetsSheet'
import { AddExercise } from '../components/AddExercise'
import { defaultPrescription, isTimed, minutesOf, prescription, secondsOf } from '../lib/workout'
import { useToast } from '../components/Toast'
import { Alert, BackButton, Button, Mascot, Spinner } from '../components/ui'
import { GroupPostChips, useGroupPost, WorkoutPhotoField } from '../components/GroupPost'
import { api, ApiError, apiUpload } from '../lib/api'
import {
  clearRun, clock, durationLabel, loadRun, looseName, newRun, nextIndex, runPath, restDoneAlert, unlockAudio, useNow, useRun, useWakeLock,
  type RunItem, type RunState,
} from '../lib/run'
import type { Exercise, Workout, WorkoutSessionData } from '../lib/types'

/**
 * Executar um treino da ficha ou avulso (`/treinos/avulso/iniciar`):
 * prep (a lista, antes de começar) → active (mesma lista + execução que segue sozinha) → finished (resumo e foto).
 */
export function WorkoutSessionPage() {
  const { id } = useParams()
  const workoutId = id === 'avulso' ? 0 : Number(id)
  const navigate = useNavigate()
  const { run, setRun, start } = useRun(() => {
    const saved = loadRun()
    // Ainda não começou: carrega a ficha de novo (pode ter mudado)
    return saved && saved.workoutId === workoutId && saved.phase !== 'prep' ? saved : null
  })
  const [other, setOther] = useState<RunState | null>(() => {
    const saved = loadRun()
    return saved && saved.workoutId !== workoutId && saved.phase === 'active' ? saved : null
  })
  const [error, setError] = useState<string | null>(null)

  // Sem treino salvo: carrega a ficha (ou começa um avulso vazio) e cria a cópia de hoje
  useEffect(() => {
    if (run || other) return
    if (workoutId === 0) {
      start(newRun({ id: 0, name: 'Treino avulso', items: [] } as unknown as Workout))
      return
    }
    api<{ workout: Workout }>(`/workouts/${workoutId}`)
      .then((r) => start(newRun(r.workout)))
      .catch((e: ApiError) => setError(e.message))
  }, [run, other, workoutId, start])

  if (other) {
    return (
      <div className="safe-top mx-auto flex min-h-full max-w-lg flex-col justify-center gap-4 px-6 text-center">
        <p className="text-4xl">⏱️</p>
        <p className="text-lg font-semibold">Você tem um treino em andamento</p>
        <p className="text-muted">“{other.workoutName}” ainda não foi finalizado.</p>
        <Button onClick={() => navigate(runPath(other), { replace: true })}>Continuar “{other.workoutName}”</Button>
        <Button
          variant="danger"
          onClick={async () => {
            if (!(await ask({ title: 'Descartar o treino em andamento?', text: 'O progresso dele será perdido.', confirmLabel: 'Descartar', danger: true }))) return
            clearRun()
            setOther(null)
          }}
        >
          Descartar e iniciar este
        </Button>
      </div>
    )
  }

  if (error) return <div className="p-6"><Alert>{error}</Alert></div>
  if (!run) return <Spinner />

  if (run.phase !== 'finished') return <LiveView run={run} setRun={setRun} />
  return <FinishedView run={run} setRun={setRun} />
}

type SetRun = (fn: (r: RunState) => RunState) => void

/** Exercício incluído no treino de hoje */
const runItemFrom = (exercise: Exercise, v: SetsValue): RunItem => ({ key: `n-${Date.now()}`, exercise, sets: v.sets, reps: v.reps, notes: v.notes, distanceKm: v.distance_km ?? null, setsDone: 0, done: false })

const kindOf = (i: { sets: number; reps: string }) => (isTimed(i) ? 'min' : secondsOf(i.reps) > 0 ? 's' : 'reps')

/* ───────────────────────── Treino (antes de começar e em andamento) ───────────────────────── */

/**
 * Uma lista só, antes e durante: tocar faz o exercício, segurar muda a ordem, "⋯" ajusta.
 * Ao terminar um exercício, o descanso já leva para o próximo; a lista fica a um toque.
 * Tudo vale só para hoje: a ficha não muda.
 */
function LiveView({ run, setRun }: { run: RunState; setRun: SetRun }) {
  const navigate = useNavigate()
  const toast = useToast()
  const loose = run.workoutId === 0
  const active = run.phase === 'active'
  const now = useNow(active)
  useWakeLock(active)
  const [menuKey, setMenuKey] = useState<string | null>(null)
  const [setsKey, setSetsKey] = useState<string | null>(null)
  const [swapKey, setSwapKey] = useState<string | null>(null)
  const [adding, setAdding] = useState(loose && run.items.length === 0)

  const item = (key: string | null) => run.items.find((i) => i.key === key) ?? null
  const doneCount = run.items.filter((i) => i.done).length
  const resting = run.restEndsAt !== null && run.restEndsAt > now
  const cur = run.current !== null ? (run.items[run.current] ?? null) : null
  // O que está pela metade vem antes; senão, o primeiro que falta
  const started = run.items.findIndex((i) => i.setsDone > 0 && !i.done)
  const next = started >= 0 ? started : nextIndex(run.items)

  /** Muda a lista mantendo o resto do treino de pé (nome do treino livre, cronômetro de quem saiu) */
  const withItems = (r: RunState, items: RunItem[]): RunState => ({
    ...r,
    items,
    ...(r.timerKey && !items.some((x) => x.key === r.timerKey) ? { timerKey: null, timerEndsAt: null, timerLeftMs: null } : {}),
    ...(r.workoutId === 0 ? { workoutName: looseName(items) } : {}),
  })
  const patchItem = (key: string, patch: (i: RunItem) => Partial<RunItem>) => setRun((r) => ({ ...r, items: r.items.map((i) => (i.key === key ? { ...i, ...patch(i) } : i)) }))

  // Última carga de cada exercício (já vem preenchida na série)
  const missing = run.items.filter((i) => i.lastLoads === undefined && !isTimed(i)).map((i) => `names[]=${encodeURIComponent(i.exercise.name)}`).join('&')
  useEffect(() => {
    if (!missing) return
    api<{ last: Record<string, { loads: number[] }> }>(`/stats/loads?${missing}`)
      .then((res) => setRun((r) => ({ ...r, items: r.items.map((i) => (i.lastLoads === undefined && missing.includes(encodeURIComponent(i.exercise.name)) ? { ...i, lastLoads: res.last[i.exercise.name]?.loads ?? [] } : i)) })))
      .catch(() => {})
  }, [missing, setRun])

  /* ── Começar, seguir e terminar ── */
  const openExercise = (index: number) => {
    unlockAudio()
    setRun((r) => ({ ...r, phase: 'active', startedAt: r.startedAt ?? Date.now(), current: index }))
  }
  const finished = { phase: 'finished' as const, current: null, restEndsAt: null, notice: null, timerKey: null, timerEndsAt: null, timerLeftMs: null }

  /** Depois de terminar `index`: descansa já no próximo, ou encerra o treino se era o último */
  const advance = (r: RunState, items: RunItem[], index: number, rest: boolean): RunState => {
    const n = nextIndex(items, index)
    if (n === null) return { ...r, ...finished, items, finishedAt: Date.now() }
    return { ...r, items, current: n, restEndsAt: rest && !isTimed(items[n]) ? Date.now() + r.restSeconds * 1000 : null }
  }

  const completeSet = (index: number, kg: number | null) => {
    unlockAudio()
    navigator.vibrate?.(40)
    setRun((r) => {
      const it = r.items[index]
      const setsDone = it.setsDone + 1
      const done = setsDone >= it.sets
      const loads = [...(it.loads ?? [])]
      loads[it.setsDone] = kg
      const best = Math.max(0, ...(it.lastLoads ?? []))
      const record = !!kg && best > 0 && kg > best && !(it.loads ?? []).some((v) => v != null && v > best)
      const items = r.items.map((x, j) => (j === index ? { ...x, setsDone, done, loads } : x))
      const notice = record ? { text: `🏆 Recorde: ${kg!.toLocaleString('pt-BR')} kg` } : null
      if (!done) return { ...r, items, notice, restEndsAt: Date.now() + r.restSeconds * 1000 }
      return { ...advance({ ...r, notice: { text: `${record ? '🏆 Recorde!' : '✓'} ${it.exercise.name}`, undoKey: it.key } }, items, index, true) }
    })
  }

  /** Desfaz uma série (a última, por padrão) e volta para ela */
  const undoSet = (key: string, at?: number) =>
    setRun((r) => {
      const items = r.items.map((x) => {
        if (x.key !== key || x.setsDone === 0) return x
        const loads = [...(x.loads ?? [])]
        loads.splice(at ?? x.setsDone - 1, 1)
        return { ...x, setsDone: x.setsDone - 1, done: false, loads }
      })
      return { ...r, items, notice: null, restEndsAt: null, current: items.findIndex((x) => x.key === key) }
    })

  const askFinish = async () => {
    if (!run.items.some((i) => i.setsDone > 0)) return discard()
    const pending = run.items.length - doneCount
    if (pending > 0 && !(await ask({ title: 'Finalizar o treino?', text: pending === 1 ? 'Falta 1 exercício.' : `Faltam ${pending} exercícios.`, confirmLabel: 'Finalizar', cancelLabel: 'Continuar treinando' }))) return
    setRun((r) => ({ ...r, ...finished, finishedAt: Date.now() }))
  }

  const exit = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1)
    else navigate('/treinos', { replace: true })
  }
  // Sair não para o treino: ele continua de onde estava ("Continuar" em Hoje e em Treinos)
  const leave = () => {
    if (!active) clearRun()
    exit()
  }
  const discard = async () => {
    if (!(await ask({ title: 'Descartar o treino?', text: 'Nada será registrado.', confirmLabel: 'Descartar', cancelLabel: 'Continuar treinando', danger: true }))) return
    clearRun()
    exit()
  }

  /* ── Ajustes de um exercício (só hoje) ── */
  /** Com o exercício aberto, ele sai da frente e entra o próximo a fazer; na lista, nada abre */
  const moveOn = (r: RunState, items: RunItem[], from: number): RunState => {
    const open = r.current !== null
    return { ...withItems(r, items), current: open && items.length ? nextIndex(items, from - 1) : null, notice: null, restEndsAt: open ? null : r.restEndsAt }
  }
  const doLater = (key: string) =>
    setRun((r) => {
      const i = r.items.findIndex((x) => x.key === key)
      return moveOn(r, [...r.items.filter((x) => x.key !== key), r.items[i]], i)
    })
  const endExercise = (key: string) =>
    setRun((r) => {
      const i = r.items.findIndex((x) => x.key === key)
      const items = r.items.map((x) => (x.key === key ? { ...x, done: true } : x))
      return r.current === null ? { ...r, items } : advance({ ...r, notice: null }, items, i, false)
    })
  const removeItem = (key: string) => {
    const before = run
    setRun((r) => moveOn(r, r.items.filter((x) => x.key !== key), r.items.findIndex((x) => x.key === key)))
    toast({ text: `${item(key)?.exercise.name} saiu do treino`, action: { label: 'Desfazer', run: () => setRun(() => before) } })
  }
  /** Trocar: o novo entra no lugar, com as mesmas séries. O que já foi feito do antigo fica registrado */
  const swap = (key: string, e: Exercise) =>
    setRun((r) => {
      const i = r.items.findIndex((x) => x.key === key)
      const old = r.items[i]
      const base = defaultPrescription(e)
      const same = kindOf(base) === kindOf(old)
      const fresh: RunItem = { ...runItemFrom(e, { sets: same ? Math.max(1, old.sets - old.setsDone) : base.sets, reps: same ? old.reps : base.reps, notes: null }) }
      const items = [...r.items.slice(0, i), ...(old.setsDone > 0 ? [{ ...old, done: true }] : []), fresh, ...r.items.slice(i + 1)]
      return { ...withItems(r, items), notice: null, current: r.current === null ? null : items.indexOf(fresh) }
    })
  const changeSets = (key: string, v: SetsValue) =>
    patchItem(key, (old) => {
      const timed = isTimed(v)
      const setsDone = timed ? old.setsDone : Math.min(old.setsDone, v.sets)
      // Mais séries num exercício já feito: ele volta a ficar pendente
      return { sets: v.sets, reps: v.reps, distanceKm: v.distance_km ?? null, setsDone, done: timed ? old.done : setsDone > 0 && setsDone >= v.sets }
    })

  /* ── Fim do descanso: avisa uma vez e limpa ── */
  const alerted = useRef<number | null>(null)
  useEffect(() => {
    if (run.restEndsAt !== null && run.restEndsAt <= now && alerted.current !== run.restEndsAt) {
      alerted.current = run.restEndsAt
      restDoneAlert()
      setRun((r) => ({ ...r, restEndsAt: null, notice: null }))
    }
  }, [now, run.restEndsAt, setRun])

  /* ── Cardio por tempo ── */
  const finishTimed = (key: string) =>
    setRun((r) => {
      const i = r.items.findIndex((x) => x.key === key)
      const items = r.items.map((x) => (x.key === key ? { ...x, setsDone: 1, done: true } : x))
      const base = { ...r, timerKey: null, timerEndsAt: null, timerLeftMs: null }
      // Fazendo outra coisa enquanto o tempo corria: não tira a pessoa de onde ela está
      return r.current === i || nextIndex(items) === null ? advance(base, items, i, false) : { ...base, items }
    })
  const startTimer = (it: RunItem) => {
    unlockAudio()
    setRun((r) => ({ ...r, timerKey: it.key, timerEndsAt: Date.now() + minutesOf(it.reps) * 60_000, timerLeftMs: null }))
  }
  const pauseTimer = () => setRun((r) => (r.timerEndsAt ? { ...r, timerLeftMs: Math.max(0, r.timerEndsAt - Date.now()), timerEndsAt: null } : r))
  const resumeTimer = () => {
    unlockAudio()
    setRun((r) => (r.timerLeftMs != null ? { ...r, timerEndsAt: Date.now() + r.timerLeftMs, timerLeftMs: null } : r))
  }
  const timerAlerted = useRef<number | null>(null)
  useEffect(() => {
    if (run.timerKey && run.timerEndsAt && run.timerEndsAt <= now && timerAlerted.current !== run.timerEndsAt) {
      timerAlerted.current = run.timerEndsAt
      restDoneAlert()
      toast({ text: `✓ ${item(run.timerKey)?.exercise.name ?? 'Cardio'}: tempo concluído!` })
      finishTimed(run.timerKey)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, run.timerEndsAt, run.timerKey])

  const closeRunner = () => setRun((r) => ({ ...r, current: null }))
  const menuItem = item(menuKey)
  const setsItem = item(setsKey)
  const swapItem = item(swapKey)

  return (
    <div className="safe-top mx-auto max-w-lg px-5 pt-4 pb-32">
      <header className="mb-4 flex items-center gap-3">
        <BackButton onClick={leave} label={active ? 'Sair (o treino continua)' : 'Voltar'} />
        <h1 className="min-w-0 flex-1 truncate text-xl font-bold">{loose && !active ? 'Treino livre' : run.workoutName}</h1>
        {active && <span className="shrink-0 text-sm font-semibold text-muted">{doneCount} de {run.items.length}</span>}
      </header>
      {active && (
        <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuemin={0} aria-valuemax={run.items.length} aria-valuenow={doneCount} aria-label="Exercícios feitos">
          <motion.div className="h-full rounded-full bg-primary" initial={false} animate={{ width: `${(doneCount / Math.max(run.items.length, 1)) * 100}%` }} />
        </div>
      )}

      <Reorder.Group axis="y" values={run.items} onReorder={(items) => setRun((r) => withItems(r, items))} className="space-y-2">
        {run.items.map((it, idx) => (
          <HoldToDragItem key={it.key} value={it}>
            <div className={`flex items-center rounded-[var(--radius-card)] pr-1 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] ${it.done ? 'bg-soft/60' : 'bg-surface'} ${active && idx === next ? 'ring-2 ring-primary/60' : ''}`}>
              <button onClick={() => (it.done && isTimed(it) ? setMenuKey(it.key) : openExercise(idx))} className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left active:opacity-70">
                <span className="relative shrink-0">
                  <ExerciseImage image={it.exercise.image} name={it.exercise.name} size={56} animate={false} />
                  {it.done && <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-primary/80 text-white" aria-label="Feito"><Check className="size-7" strokeWidth={3} /></span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`line-clamp-2 leading-snug font-semibold ${it.done ? 'text-muted' : ''}`}>{it.exercise.name}</span>
                  <span className="block text-sm text-muted">
                    {run.timerKey === it.key && !it.done ? (
                      <span className="font-semibold text-link">{clock(run.timerEndsAt ? run.timerEndsAt - now + 999 : (run.timerLeftMs ?? 0))}{run.timerEndsAt ? '' : ' · pausado'}</span>
                    ) : it.setsDone > 0 && !isTimed(it) ? (
                      <span className={it.done ? '' : 'font-semibold text-link'}>{it.setsDone} de {it.sets} séries</span>
                    ) : (
                      prescription(it)
                    )}
                  </span>
                </span>
              </button>
              <button onClick={() => setMenuKey(it.key)} aria-label={`Ajustar ${it.exercise.name}`} className="flex size-12 shrink-0 items-center justify-center rounded-full text-muted active:bg-soft">
                <MoreHorizontal className="size-5" />
              </button>
            </div>
          </HoldToDragItem>
        ))}
      </Reorder.Group>

      <button onClick={() => setAdding(true)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line py-4 text-sm font-semibold text-link active:bg-soft">
        <Plus className="size-5" /> Adicionar exercício
      </button>
      {active && <button onClick={discard} className="mt-4 w-full py-2 text-sm font-semibold text-muted">Descartar treino</button>}

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 backdrop-blur-lg">
        <div className="mx-auto flex max-w-lg gap-2 px-5 py-3">
          {next === null && run.items.length > 0 ? (
            <Button onClick={askFinish}><Check className="size-5" strokeWidth={3} /> Finalizar treino</Button>
          ) : (
            <>
              {active && <Button variant="ghost" onClick={askFinish} className="!w-auto shrink-0">Finalizar</Button>}
              <Button onClick={() => next !== null && openExercise(next)} disabled={next === null}>
                <Play className="size-5 fill-current" /> {!active ? 'Começar treino' : resting ? `Descanso · ${clock(run.restEndsAt! - now + 999)}` : 'Continuar'}
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Execução do exercício */}
      <AnimatePresence>
        {active && cur && isTimed(cur) && (
          <TimedRunner
            key="timed"
            item={cur}
            now={now}
            position={`${run.current! + 1} de ${run.items.length}`}
            endsAt={run.timerKey === cur.key ? (run.timerEndsAt ?? null) : null}
            leftMs={run.timerKey === cur.key ? (run.timerLeftMs ?? null) : null}
            onStart={() => startTimer(cur)}
            onPause={pauseTimer}
            onResume={resumeTimer}
            onFinish={() => finishTimed(cur.key)}
            onDistance={(km) => patchItem(cur.key, () => ({ distanceKm: km }))}
            onAdjust={() => setMenuKey(cur.key)}
            onClose={closeRunner}
          />
        )}
        {active && cur && !isTimed(cur) && (
          <ExerciseRunner
            key="sets"
            item={cur}
            now={now}
            position={`${run.current! + 1} de ${run.items.length}`}
            restEndsAt={resting ? run.restEndsAt : null}
            restSeconds={run.restSeconds}
            notice={run.notice ?? null}
            onUndoNotice={() => run.notice?.undoKey && undoSet(run.notice.undoKey)}
            onCompleteSet={(kg) => completeSet(run.current!, kg)}
            onEditSet={(i, kg) => patchItem(cur.key, (x) => ({ loads: Array.from({ length: x.setsDone }, (_, n) => (n === i ? kg : (x.loads?.[n] ?? null))) }))}
            onUndoSet={(i) => undoSet(cur.key, i)}
            onAddSet={() => patchItem(cur.key, (x) => ({ sets: Math.min(10, x.sets + 1), done: false }))}
            onAdjustRest={(delta) => setRun((r) => ({ ...r, restEndsAt: r.restEndsAt ? Math.max(Date.now(), r.restEndsAt + delta * 1000) : r.restEndsAt }))}
            onSkipRest={() => setRun((r) => ({ ...r, restEndsAt: null, notice: null }))}
            onNext={() => setRun((r) => ({ ...r, current: nextIndex(r.items, r.current!) }))}
            onAdjust={() => setMenuKey(cur.key)}
            onClose={closeRunner}
          />
        )}
      </AnimatePresence>

      {/* Ajustes (por cima da lista e da execução) */}
      <ExerciseMenu
        item={menuItem}
        canPostpone={!!menuItem && !menuItem.done && run.items.some((i) => i.key !== menuItem.key && !i.done)}
        restSeconds={run.restSeconds}
        onRest={(s) => setRun((r) => ({ ...r, restSeconds: s, restEndsAt: r.restEndsAt && r.restEndsAt > Date.now() ? Date.now() + s * 1000 : r.restEndsAt }))}
        onSwap={() => setSwapKey(menuKey)}
        onSets={() => setSetsKey(menuKey)}
        onLater={() => doLater(menuKey!)}
        onEnd={() => endExercise(menuKey!)}
        onRemove={() => removeItem(menuKey!)}
        onClose={() => setMenuKey(null)}
      />
      <SetsSheet
        item={setsItem ? { ...setsItem, distance_km: setsItem.distanceKm ?? null } : null}
        isNew={false}
        withDistance
        onClose={() => setSetsKey(null)}
        onSave={(v) => {
          changeSets(setsKey!, v)
          setSetsKey(null)
        }}
      />
      <ExercisePicker
        open={!!swapItem}
        title="Trocar por"
        initialGroup={swapItem?.exercise.muscle_group ?? ''}
        onClose={() => setSwapKey(null)}
        onPick={(e) => {
          swap(swapKey!, e)
          setSwapKey(null)
        }}
      />
      <AddExercise
        open={adding}
        onClose={() => {
          setAdding(false)
          if (loose && !active && run.items.length === 0) leave()
        }}
        onAdd={(e, v) => {
          setAdding(false)
          setRun((r) => withItems(r, [...r.items, runItemFrom(e, v)]))
        }}
      />
    </div>
  )
}

/* ───────────────────────── Finalizado ───────────────────────── */

function FinishedView({ run, setRun }: { run: RunState; setRun: SetRun }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Depois de salvo, usa a duração do servidor (soma o cardio feito fora do cronômetro)
  const seconds = run.durationSeconds ?? Math.round(((run.finishedAt ?? Date.now()) - (run.startedAt ?? Date.now())) / 1000)
  const done = run.items.filter((i) => i.setsDone > 0)

  // Salva o treino no servidor (uma vez); fica registrado mesmo sem check-in
  const offline = !run.sessionId && !!run.sessionRef

  // Foto + "Postar nos grupos" aqui mesmo (os grupos já vêm marcados; precisa de foto)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [finishing, setFinishing] = useState(false)
  const groupPost = useGroupPost(run.sessionId, !!run.sessionId)
  const posting = !!photo && !!run.sessionId && groupPost.count > 0

  const inFlight = useRef(false)
  const save = async () => {
    if (run.sessionId || run.sessionRef || inFlight.current) return
    inFlight.current = true
    setSaving(true)
    setError(null)
    const body = {
          workout_id: run.workoutId || null,
          workout_name: run.workoutName,
          started_at: new Date(run.startedAt!).toISOString(),
          finished_at: new Date(run.finishedAt!).toISOString(),
          exercises: run.items.map((i) => ({
            name: i.exercise.name,
            muscle_group: i.exercise.muscle_group,
            image: i.exercise.image,
            sets: i.sets,
            reps: i.reps,
            sets_done: i.setsDone,
            done: i.setsDone > 0, // feito em parte também conta (as séries dizem quanto)
            loads: (i.loads ?? []).slice(0, i.sets),
            distance_km: i.distanceKm ?? null,
          })),
    }
    try {
      const r = await api<{ session: WorkoutSessionData }>('/workout-sessions', { method: 'POST', body })
      setRun((s) => ({ ...s, sessionId: r.session.id, kcalBurned: r.session.kcal_burned, weightEstimated: r.session.weight_estimated, durationSeconds: r.session.duration_seconds }))
    } catch (e) {
      if (isOffline(e)) {
        // Sem internet: guarda o treino na fila e envia quando a conexão voltar
        const ref = newRef()
        await enqueue({ kind: 'session', ref, body })
        setRun((s) => ({ ...s, sessionRef: ref }))
      } else setError((e as ApiError).message)
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  useEffect(() => {
    window.scrollTo(0, 0)
    save()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const leave = (to: string) => {
    clearRun()
    navigate(to, { replace: true })
  }

  /** Concluir: envia a foto (vira o check-in), posta nos grupos marcados e sai. */
  const conclude = async () => {
    if (!photo) return
    setFinishing(true)
    const queue = async () => {
      await enqueue({ kind: 'checkin', fields: run.sessionId ? { session_id: String(run.sessionId) } : {}, sessionRef: run.sessionId ? undefined : (run.sessionRef ?? undefined), photo })
      flush()
    }
    if (run.sessionId) {
      try {
        const form = new FormData()
        form.append('session_id', String(run.sessionId))
        form.append('photo', photo, 'treino.jpg')
        await apiUpload('/checkins', form)
        if (posting) await groupPost.post(run.sessionId)
      } catch (e) {
        if (!isOffline(e)) {
          // A foto é obrigatória: fica na tela para tentar de novo
          toast({ text: `Não foi possível enviar a foto: ${(e as ApiError).message}` })
          setFinishing(false)
          return
        }
        await queue()
      }
    } else await queue()
    leave('/')
  }

  // Voltar ao treino depois de encerrar (com ou sem mais um exercício): o registro já salvo sai e é refeito completo no fim
  const [adding, setAdding] = useState(false)
  const [resuming, setResuming] = useState(false)
  const resume = async (extra?: RunItem) => {
    setResuming(true)
    try {
      await api(`/workout-sessions/${run.sessionId}`, { method: 'DELETE' })
    } catch (err) {
      toast({ text: (err as ApiError).message })
      setResuming(false)
      return
    }
    setRun((r) => {
      const items = extra ? [...r.items, extra] : r.items
      return { ...r, phase: 'active', finishedAt: null, sessionId: null, kcalBurned: null, durationSeconds: null, items, current: extra ? items.length - 1 : null, ...(r.workoutId === 0 ? { workoutName: looseName(items) } : {}) }
    })
  }

  // Desfazer: apaga o treino salvo (e as calorias gastas dele)
  const undo = async () => {
    if (!(await ask({ title: 'Descartar o treino?', text: 'Nada será registrado.', confirmLabel: 'Descartar', cancelLabel: 'Manter treino', danger: true }))) return
    if (run.sessionId) await api(`/workout-sessions/${run.sessionId}`, { method: 'DELETE' }).catch(() => {})
    toast({ text: 'Treino descartado' })
    leave('/treinos')
  }

  return (
    <div className="safe-top mx-auto flex min-h-full max-w-lg flex-col px-5 pt-4 pb-8">
      {/* Cancelar: não registra o treino (apaga o que já foi salvo) */}
      <header className="mb-2 flex h-10 justify-end">
        {(run.sessionId || error) && (
          <button onClick={undo} className="flex items-center gap-1.5 rounded-full bg-soft px-4 py-2 text-sm font-semibold text-muted active:scale-95">
            <X className="size-4" /> Descartar
          </button>
        )}
      </header>
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 14 }} className="text-center">
        <Mascot size={88} className="mx-auto" />
        <h1 className="mt-3 text-2xl font-extrabold">Treino concluído!</h1>
        <p className="text-muted">{run.workoutName}</p>
      </motion.div>

      <div className="mt-5 grid grid-cols-3 gap-2 text-center">
        <SummaryStat icon={<Timer className="size-5 text-link" />} value={durationLabel(seconds)} label="de treino" />
        <SummaryStat icon={<Dumbbell className="size-5 text-link" />} value={`${done.length}/${run.items.length}`} label="exercícios" />
        <SummaryStat icon={<Flame className="size-5 text-coral" />} value={run.kcalBurned != null ? `~${run.kcalBurned}` : offline ? '⏳' : '…'} label="kcal gastas" />
      </div>

      {offline && (
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-soft p-3 text-sm">
          <CloudUpload className="size-4 shrink-0 text-link" /> Sem internet: guardado no celular.
        </p>
      )}
      {error && (
        <div className="mt-4 space-y-2">
          <Alert>Não foi possível salvar o treino: {error}</Alert>
          <Button variant="ghost" onClick={save} loading={saving}>Tentar de novo</Button>
        </div>
      )}

      <div className="mt-5 space-y-3">
        <AddExercise open={adding} onClose={() => setAdding(false)} onAdd={(e, v) => {
          setAdding(false)
          resume(runItemFrom(e, v))
        }} />
        {/* Foto obrigatória: o seletor (câmera ou galeria) abre assim que o treino termina */}
        <WorkoutPhotoField photo={photo} onChange={setPhoto} autoOpen />
        <GroupPostChips state={groupPost} />
        <Button onClick={conclude} disabled={(!run.sessionId && !run.sessionRef) || !photo} loading={saving || finishing}>
          <Check className="size-5" strokeWidth={3} /> {!photo ? 'Falta a foto' : posting ? `Concluir e postar (${groupPost.count})` : 'Concluir'}
        </Button>
        {/* O último exercício encerra o treino sozinho: daqui dá para voltar e corrigir, ou fazer mais um */}
        {run.sessionId && (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="ghost" onClick={() => resume()} disabled={resuming || finishing} className="!px-2 text-sm"><Undo2 className="size-4" /> Voltar ao treino</Button>
            <Button variant="ghost" onClick={() => setAdding(true)} disabled={resuming || finishing} className="!px-2 text-sm"><Plus className="size-4" /> Mais um exercício</Button>
          </div>
        )}
      </div>

      <ul className="mt-5 space-y-1.5">
        {run.items.map((i) => (
          <ExerciseRow
            key={i.key}
            done={i.setsDone > 0}
            name={i.exercise.name}
            detail={exerciseLine({ name: i.exercise.name, muscle_group: null, image: null, sets: i.sets, reps: i.reps, sets_done: i.setsDone, done: i.done, loads: i.loads, distance_km: i.distanceKm })}
            className="rounded-xl bg-surface px-4 py-2.5"
          />
        ))}
      </ul>
    </div>
  )
}

function SummaryStat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-surface p-3 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
      <p className="flex justify-center">{icon}</p>
      <p className="font-bold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}
