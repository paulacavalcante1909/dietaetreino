import { motion } from 'framer-motion'
import { Check, CloudUpload, Pause, Play, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { api, ApiError, apiUpload } from '../lib/api'
import { CARDIO, clock, type CardioSlug } from '../lib/cardio'
import { openLocationSettings } from '../lib/gps'
import { enqueue, flush, isOffline, newRef } from '../lib/outbox'
import { encode, simplify } from '../lib/polyline'
import { useNow } from '../lib/run'
import { autoPaused, currentSpeed, km, linePoints, pace, type Track } from '../lib/track'
import { recorder, useRecorder, type Gps } from '../lib/recorder'
import type { WorkoutSessionData } from '../lib/types'
import { ask } from './Dialog'
import { GroupPostChips, useGroupPost, WorkoutPhotoField } from './GroupPost'
import { notifyChanged } from './Layout'
import { RouteDrawing } from './RouteDrawing'
import { RouteView } from './RouteView'
import { useToast } from './Toast'
import { Alert, BackButton, Button } from './ui'

/**
 * Corrida, pedal e caminhada gravadas pelo GPS (só no app): Iniciar → distância, tempo e ritmo
 * com a tela apagada → Finalizar → resumo com o percurso. O percurso vale como a foto do treino.
 */
export function GpsActivity({ slug }: { slug: CardioSlug }) {
  const info = CARDIO[slug]
  const bike = slug === 'pedal'
  const navigate = useNavigate()
  const toast = useToast()
  const { track, gps } = useRecorder()
  // Uma atividade por vez: abriu Pedal com uma corrida gravando, mostra a corrida
  const other = track && track.slug !== slug ? track.slug : null
  const [done, setDone] = useState<{ track: Track; session: WorkoutSessionData | null; ref: string | null } | null>(null)
  const recording = !!track && !done
  const now = useNow(recording && !track?.paused)

  useEffect(() => {
    if (done) return
    recorder.open(slug)
    return () => recorder.close()
  }, [slug, done])

  const leave = () => (window.history.length > 1 ? navigate(-1) : navigate('/', { replace: true }))

  const start = () => {
    navigator.vibrate?.(40)
    recorder.start(slug)
  }

  const finish = async () => {
    if (!track) return
    if (track.distanceM < 100) {
      if (!(await ask({ title: 'Quase nada gravado', text: `${Math.round(track.distanceM)} m até agora.`, confirmLabel: 'Descartar', cancelLabel: 'Continuar gravando', danger: true }))) return
      recorder.clear()
      return leave()
    }
    const t = recorder.stop()!
    setDone({ track: t, session: null, ref: null })
    try {
      await save(t)
    } catch (e) {
      toast({ text: `Não deu para salvar: ${(e as ApiError).message}` })
      setDone(null) // continua guardada: dá para tentar de novo
    }
  }

  const save = async (t: Track) => {
    const points = linePoints(t)
    const minutes = Math.max(1, Math.round(t.movingMs / 60_000))
    // Esqueceu de finalizar: o fim conta da última vez que se mexeu
    const end = Date.now() - t.lastMoveAt > 5 * 60_000 ? t.lastMoveAt : Date.now()
    const body = {
      workout_id: null,
      workout_name: info.label,
      started_at: new Date(t.startedAt).toISOString(),
      finished_at: new Date(Math.max(end, t.startedAt + 60_000)).toISOString(),
      exercises: [{ name: info.name, muscle_group: 'cardio', image: null, sets: 1, reps: `${minutes} min`, sets_done: 1, done: true, loads: [], distance_km: Math.round(t.distanceM / 10) / 100 }],
      route: { polyline: encode(points), preview: encode(simplify(points, 150)), distance_m: Math.round(t.distanceM), moving_seconds: Math.round(t.movingMs / 1000), splits: t.splits },
    }
    try {
      const r = await api<{ session: WorkoutSessionData }>('/workout-sessions', { method: 'POST', body })
      setDone({ track: t, session: r.session, ref: null })
    } catch (e) {
      if (!isOffline(e)) throw e
      const ref = newRef()
      await enqueue({ kind: 'session', ref, body })
      setDone({ track: t, session: null, ref })
    }
    recorder.clear()
    notifyChanged()
  }

  const discard = async () => {
    if (!(await ask({ title: `Descartar ${info.label.toLowerCase()}?`, text: 'Nada será registrado.', confirmLabel: 'Descartar', danger: true }))) return
    recorder.clear()
    recorder.open(slug)
  }

  if (done) return <Summary track={done.track} bike={bike} label={info.label} saved={done} />
  if (other) return <Navigate to={`/cardio/${other}`} replace />

  const moving = track && !track.paused && !autoPaused(track, now)
  // Tempo em movimento, contando os segundos desde o último ponto enquanto se mexe
  const ms = track ? track.movingMs + (moving && track.last ? Math.max(0, Math.min(now - track.last.time, 5000)) : 0) : 0
  const speed = track ? currentSpeed(track, now) : null
  const status = !track ? null : track.paused ? 'Pausado' : !moving ? 'Pausa automática' : null

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-dvh max-w-lg flex-col px-5 pt-4 pb-8">
      <header className="flex items-center gap-3">
        <BackButton onClick={leave} label={track ? 'Sair (continua gravando)' : 'Voltar'} />
        <h1 className="text-xl font-bold">{info.label}</h1>
        {track?.paused ? (
          <button onClick={discard} className="ml-auto text-sm font-semibold text-muted">Descartar</button>
        ) : (
          <GpsBadge gps={gps} />
        )}
      </header>

      {gps === 'denied' && (
        <div className="mt-4 space-y-2">
          <Alert>Ligue a localização do celular e permita o uso no app.</Alert>
          <Button variant="ghost" onClick={openLocationSettings}>Abrir ajustes</Button>
        </div>
      )}

      <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
        {!track ? (
          <span className="text-7xl" aria-hidden>{info.emoji}</span>
        ) : (
          <>
            <div>
              <p className="font-display text-7xl leading-none font-semibold tabular-nums">{km(track.distanceM)}</p>
              <p className="mt-1 text-sm font-semibold text-muted">km</p>
            </div>
            <div className="grid w-full grid-cols-2 gap-2">
              <Metric value={clock(ms)} label="tempo" />
              <Metric value={bike ? (speed ? (speed * 3.6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '–') : pace(speed ? 1000 / speed : null)} label={bike ? 'km/h' : 'ritmo /km'} />
            </div>
            {linePoints(track).length > 1 && <RouteDrawing points={linePoints(track)} className="h-32 w-full" markers={false} />}
          </>
        )}
        <p className="h-5 text-sm font-semibold text-muted">{status}</p>
      </div>

      {!track ? (
        <motion.button whileTap={{ scale: 0.96 }} onClick={start} disabled={gps === 'denied'} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white shadow-lg disabled:opacity-50">
          <Play className="size-6 fill-current" /> Iniciar
        </motion.button>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {track.paused ? (
            <button onClick={() => recorder.resume()} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-soft text-lg font-bold text-link active:scale-[0.97]">
              <Play className="size-6 fill-current" /> Continuar
            </button>
          ) : (
            <button onClick={() => recorder.pause()} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-soft text-lg font-bold text-link active:scale-[0.97]">
              <Pause className="size-6 fill-current" /> Pausar
            </button>
          )}
          <button onClick={finish} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white shadow-lg active:scale-[0.97]">
            <Square className="size-5 fill-current" /> Finalizar
          </button>
        </div>
      )}
    </div>
  )
}

function GpsBadge({ gps }: { gps: Gps }) {
  const [text, color] = gps === 'ok' ? ['GPS ok', 'bg-fiber'] : gps === 'weak' ? ['GPS fraco', 'bg-amber-400'] : gps === 'searching' ? ['Procurando GPS', 'bg-muted animate-pulse'] : ['Sem GPS', 'bg-coral']
  return (
    <span className="ml-auto flex items-center gap-1.5 text-sm font-semibold text-muted" role="status">
      <span className={`size-2.5 rounded-full ${color}`} /> {text}
    </span>
  )
}

function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-surface py-3 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
      <p className="font-display text-3xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}

/** Fim: percurso, números, ritmo de cada km; foto opcional e grupos; Concluir */
function Summary({ track, bike, label, saved }: { track: Track; bike: boolean; label: string; saved: { session: WorkoutSessionData | null; ref: string | null } }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [busy, setBusy] = useState(false)
  const id = saved.session?.id ?? null
  const groupPost = useGroupPost(id, !!id)
  const seconds = track.movingMs / 1000
  const avg = track.distanceM > 0 ? seconds / (track.distanceM / 1000) : null

  const conclude = async () => {
    setBusy(true)
    try {
      if (photo) {
        if (id) {
          const form = new FormData()
          form.append('session_id', String(id))
          form.append('photo', photo, 'treino.jpg')
          await apiUpload('/checkins', form)
        } else {
          await enqueue({ kind: 'checkin', fields: {}, sessionRef: saved.ref ?? undefined, photo })
          flush()
        }
      }
      if (id && groupPost.count > 0) await groupPost.post(id)
      notifyChanged()
      navigate(id ? `/treino/${id}` : '/', { replace: true })
    } catch (e) {
      toast({ text: (e as ApiError).message })
      setBusy(false)
    }
  }

  return (
    <div className="safe-top mx-auto max-w-lg space-y-4 px-5 pt-4 pb-10">
      <h1 className="text-2xl font-extrabold">{label} {bike ? 'concluído' : 'concluída'}</h1>
      <RouteView points={linePoints(track)} />
      <div className="grid grid-cols-3 gap-2 text-center">
        <Metric value={km(track.distanceM)} label="km" />
        <Metric value={clock(track.movingMs)} label="tempo" />
        <Metric value={bike ? (seconds ? ((track.distanceM / seconds) * 3.6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '–') : pace(avg)} label={bike ? 'km/h' : 'ritmo /km'} />
      </div>
      {!bike && track.splits.length > 0 && <Splits splits={track.splits} />}
      {saved.ref && !id && (
        <p className="flex items-center gap-2 rounded-2xl bg-soft p-3 text-sm"><CloudUpload className="size-4 shrink-0 text-link" /> Sem internet: guardado no celular.</p>
      )}
      <WorkoutPhotoField photo={photo} onChange={setPhoto} />
      <GroupPostChips state={groupPost} />
      <Button onClick={conclude} loading={busy || (!id && !saved.ref)}>
        <Check className="size-5" strokeWidth={3} /> {groupPost.count > 0 && id ? `Concluir e postar (${groupPost.count})` : 'Concluir'}
      </Button>
    </div>
  )
}

/** Ritmo de cada km, com barra (a mais longa = o km mais lento) */
export function Splits({ splits }: { splits: number[] }) {
  const max = Math.max(...splits)
  const best = Math.min(...splits)
  return (
    <div className="rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
      <ul className="space-y-1.5">
          {splits.map((s, i) => (
            <li key={i} className="flex items-center gap-3 text-sm">
              <span className="w-10 shrink-0 font-semibold text-muted">{i + 1} km</span>
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-soft">
                <span className={`block h-full rounded-full ${s === best ? 'bg-primary' : 'bg-primary/50'}`} style={{ width: `${(s / max) * 100}%` }} />
              </span>
              <span className="w-12 shrink-0 text-right font-semibold tabular-nums">{pace(s)}</span>
            </li>
          ))}
      </ul>
    </div>
  )
}
