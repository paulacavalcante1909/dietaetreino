import { useBottomInset } from '../lib/viewport'
import { AnimatePresence, motion } from 'framer-motion'
import { Camera, Check, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { compressImage } from '../lib/image'
import type { Exercise, SessionExercise, WorkoutSessionData } from '../lib/types'
import { isTimed, minutesOf, prescription } from '../lib/workout'
import { ExercisePicker } from './ExercisePicker'
import { GroupPostChips, useGroupPost } from './GroupPost'
import { SetsSheet } from './SetsSheet'
import { useToast } from './Toast'
import { Alert, BackButton, Button, Field } from './ui'

type Row = SessionExercise & { key: string }

/** Corpo do PUT a partir de um treino (também usado para desfazer a edição). */
const bodyOf = (name: string, minutes: number, rows: SessionExercise[]) => ({
  workout_name: name,
  duration_minutes: minutes,
  exercises: rows.map(({ name, muscle_group, image, sets, reps, sets_done, done, loads, distance_km }) => ({ name, muscle_group, image, sets, reps, sets_done, done, loads: loads ?? [], distance_km: distance_km ?? null })),
})

/**
 * Corrigir um treino já finalizado: nome, duração, séries feitas, tempo e km do cardio,
 * tirar ou incluir exercícios. O gasto estimado é recalculado. Dá para desfazer.
 */
export function SessionEditor({ session, open, onClose, onSaved, photoUrl, onPhoto, onPosted }: {
  session: WorkoutSessionData
  open: boolean
  onClose: () => void
  onSaved: (s: WorkoutSessionData) => void
  /** Foto atual do treino e como trocar */
  photoUrl?: string | null
  onPhoto?: (photo: Blob) => Promise<void>
  /** Depois de postar nos grupos (para a tela atualizar) */
  onPosted?: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState(session.workout_name)
  const [minutes, setMinutes] = useState(String(Math.max(1, Math.round(session.duration_seconds / 60))))
  const [rows, setRows] = useState<Row[]>([])
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<{ row: Row; index: number | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const bottomInset = useBottomInset()
  const [error, setError] = useState<ApiError | null>(null)
  // Foto: só é enviada ao salvar (undefined = sem mudança)
  const [newPhoto, setNewPhoto] = useState<Blob | undefined>(undefined)
  const [preview, setPreview] = useState<string | null>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  useEffect(() => {
    if (!open) return
    setName(session.workout_name)
    setMinutes(String(Math.max(1, Math.round(session.duration_seconds / 60))))
    setRows(session.exercises.map((e, i) => ({ ...e, key: `${i}-${e.name}` })))
    setError(null)
    setNewPhoto(undefined)
    setPreview(null)
  }, [open, session])

  const pickPhoto = async (file: File) => {
    const blob = await compressImage(file)
    setNewPhoto(blob)
    setPreview(URL.createObjectURL(blob))
    if (photoInput.current) photoInput.current.value = ''
  }
  const shownPhoto = preview ?? photoUrl ?? null
  // Postar nos grupos onde ainda não está (com foto), junto com o salvar
  const groupPost = useGroupPost(session.id, open && !!onPhoto)
  const posting = !!onPhoto && !!shownPhoto && groupPost.count > 0

  // Minutos de um cardio feito (exercício por tempo marcado como feito)
  const timedMin = (r: Pick<Row, 'sets' | 'reps' | 'done'>) => (isTimed(r) && r.done ? minutesOf(r.reps) : 0)
  // Cardio incluído/alterado/tirado: a duração do treino acompanha (antes ficava igual e o gasto não somava)
  const shiftMinutes = (delta: number) => {
    if (!delta) return
    const next = Math.max(1, Math.min(360, (Number(minutes) || 0) + delta))
    setMinutes(String(next))
    toast({ text: `Duração do treino: ${next} min (${delta > 0 ? '+' : '−'}${Math.abs(delta)} min de cardio)` })
  }

  const update = (i: number, patch: Partial<Row>) => {
    const r = rows[i]
    shiftMinutes(timedMin({ ...r, ...patch }) - timedMin(r))
    setRows((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  }
  const min = Math.max(1, Math.min(360, Number(minutes) || 1))

  const save = async () => {
    setSaving(true)
    setError(null)
    const before = bodyOf(session.workout_name, Math.max(1, Math.round(session.duration_seconds / 60)), session.exercises)
    try {
      const r = await api<{ session: WorkoutSessionData }>(`/workout-sessions/${session.id}`, { method: 'PUT', body: bodyOf(name.trim() || session.workout_name, min, rows) })
      onSaved(r.session)
      let photoOk = true
      if (newPhoto !== undefined && onPhoto) await onPhoto(newPhoto).catch(() => { photoOk = false; toast({ text: 'Não foi possível salvar a foto.' }) })
      onClose()
      if (posting && photoOk) {
        if (await groupPost.post(session.id)) onPosted?.()
        return
      }
      toast({
        text: 'Treino atualizado ✓',
        action: {
          label: 'Desfazer',
          run: () => api<{ session: WorkoutSessionData }>(`/workout-sessions/${session.id}`, { method: 'PUT', body: before }).then((x) => onSaved(x.session)).catch(() => {}),
        },
      })
    } catch (e) {
      setError(e as ApiError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-40 overflow-y-auto bg-bg" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
          <div className="safe-top mx-auto max-w-lg px-5 pt-4 pb-32">
            <header className="mb-4 flex items-center gap-3">
              <BackButton onClick={onClose} label="Fechar sem salvar" icon="close" />
              <h2 className="text-xl font-bold">Editar treino</h2>
            </header>

            {error && <div className="mb-3"><Alert>{error.message}</Alert></div>}

            {/* Foto do treino (obrigatória): trocar aqui; não dá para remover */}
            {onPhoto && (
              <div className="mb-5 flex items-center gap-3 rounded-2xl bg-soft p-2 pr-3">
                <input ref={photoInput} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])} />
                {shownPhoto ? (
                  <img src={shownPhoto} alt="Foto do treino" className="size-16 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="flex size-16 shrink-0 items-center justify-center rounded-xl bg-surface text-muted"><Camera className="size-6" /></span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Foto do treino</p>
                  {!shownPhoto && <p className="text-xs font-semibold text-coral">Obrigatória · câmera ou galeria</p>}
                </div>
                <button onClick={() => photoInput.current?.click()} className="h-10 shrink-0 rounded-xl bg-surface px-3 text-sm font-semibold text-link active:scale-95">
                  {shownPhoto ? 'Trocar' : 'Adicionar'}
                </button>
              </div>
            )}

            {onPhoto && <GroupPostChips state={groupPost} className="-mt-3 mb-5" />}

            <div className="mb-5 grid grid-cols-3 gap-3">
              <Field className="col-span-2" label="Nome" name="workout_name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
              <Field label="Duração" name="duration_minutes" suffix="min" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))} />
            </div>

            <p className="mb-2 text-sm font-medium text-muted">Exercícios</p>
            <ul className="space-y-2">
              {rows.map((r, i) => (
                <li key={r.key} className={`flex items-center gap-3 rounded-2xl p-2 pr-1 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] ${r.done ? 'bg-surface' : 'bg-soft/70'}`}>
                  <button
                    onClick={() => update(i, isTimed(r) ? { done: !r.done, sets_done: r.done ? 0 : 1 } : { done: !r.done, sets_done: r.done ? 0 : r.sets })}
                    aria-label={r.done ? `Marcar ${r.name} como não feito` : `Marcar ${r.name} como feito`}
                    aria-pressed={r.done}
                    className={`flex size-9 shrink-0 items-center justify-center rounded-full border-2 ${r.done ? 'border-primary bg-primary text-white' : 'border-line text-transparent'}`}
                  >
                    <Check className="size-5" strokeWidth={3} />
                  </button>
                  <button onClick={() => setEditing({ row: r, index: i })} className="min-w-0 flex-1 text-left">
                    <p className={`truncate text-sm font-medium ${r.done ? '' : 'text-muted'}`}>{r.name}</p>
                    <p className="text-xs font-semibold text-link">{prescription(r)}</p>
                  </button>
                  {!isTimed(r) && r.done && (
                    <span className="flex shrink-0 items-center gap-1" aria-label="Séries feitas">
                      <button aria-label="Menos uma série feita" onClick={() => update(i, { sets_done: Math.max(0, r.sets_done - 1), done: r.sets_done - 1 > 0 })} className="flex size-8 items-center justify-center rounded-lg bg-soft font-bold text-link">−</button>
                      <span className="w-9 text-center text-sm font-bold">{r.sets_done}/{r.sets}</span>
                      <button aria-label="Mais uma série feita" onClick={() => update(i, { sets_done: Math.min(r.sets, r.sets_done + 1), done: true })} className="flex size-8 items-center justify-center rounded-lg bg-soft font-bold text-link">+</button>
                    </span>
                  )}
                  <button aria-label={`Tirar ${r.name}`} onClick={() => {
                      shiftMinutes(-timedMin(r))
                      setRows((l) => l.filter((_, j) => j !== i))
                    }} disabled={rows.length === 1} className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted active:bg-soft disabled:opacity-30">
                    <X className="size-5" />
                  </button>
                </li>
              ))}
            </ul>
            <button onClick={() => setPicking(true)} className="mt-3 w-full rounded-2xl border-2 border-dashed border-line py-4 text-sm font-semibold text-link">
              + Incluir exercício
            </button>
            <p className="mt-3 text-center text-xs text-muted">As calorias gastas são recalculadas ao salvar.</p>
          </div>

          <div style={{ bottom: bottomInset }} className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 backdrop-blur-lg">
            <div className="mx-auto max-w-lg px-5 py-3">
              <Button onClick={save} loading={saving} disabled={rows.length === 0}>{posting ? `Salvar e postar (${groupPost.count})` : 'Salvar alterações'}</Button>
            </div>
          </div>

          <ExercisePicker
            open={picking}
            onClose={() => setPicking(false)}
            onPick={(e: Exercise) => {
              setPicking(false)
              setEditing({ row: { key: `n-${Date.now()}`, name: e.name, muscle_group: e.muscle_group, image: e.image, sets: 3, reps: '12', sets_done: 3, done: true, loads: [] }, index: null })
            }}
          />
          <SetsSheet
            item={editing ? { exercise: { id: 0, user_id: null, name: editing.row.name, muscle_group: editing.row.muscle_group ?? '', image: editing.row.image }, sets: editing.row.sets, reps: editing.row.reps, notes: null, distance_km: editing.row.distance_km ?? null } : null}
            isNew={editing?.index === null}
            withDistance
            onClose={() => setEditing(null)}
            onSave={(v) => {
              const old = editing!.row
              const timed = isTimed(v)
              const row: Row = {
                ...old,
                sets: v.sets,
                reps: v.reps,
                distance_km: v.distance_km ?? null,
                sets_done: timed ? 1 : editing!.index === null ? v.sets : Math.min(old.sets_done, v.sets),
                done: editing!.index === null ? true : old.done,
              }
              shiftMinutes(timedMin(row) - (editing!.index === null ? 0 : timedMin(old)))
              if (editing!.index === null) setRows((l) => [...l, row])
              else setRows((l) => l.map((x, j) => (j === editing!.index ? row : x)))
              setEditing(null)
            }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
