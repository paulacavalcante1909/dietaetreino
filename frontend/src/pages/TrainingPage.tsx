import { RouteView } from '../components/RouteView'
import { Splits } from '../components/GpsActivity'
import { clock } from '../lib/cardio'
import { km, pace } from '../lib/track'
import { decode } from '../lib/polyline'
import { clearRun, loadRun } from '../lib/run'
import { ask } from '../components/Dialog'
import { Download, Dumbbell, Flame, Pencil, Route, Share2, Timer, Trash2, Users } from 'lucide-react'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useTheme } from '../lib/theme'
import { notifyChanged } from '../components/Layout'
import { SessionEditor } from '../components/SessionEditor'
import { ExerciseRow, exerciseLine } from '../components/SessionSummary'
import { useToast } from '../components/Toast'
import { Alert, BackButton, Button, Spinner } from '../components/ui'
import { useGroupPost } from '../components/GroupPost'
import { api, ApiError, apiUpload } from '../lib/api'
import { parseIso } from '../lib/date'
import { isIOS, renderShareCard, saveImage, sessionStats, shareImage } from '../lib/shareCard'
import type { WorkoutSessionData } from '../lib/types'
import { fmtKm } from '../lib/workout'

/**
 * Resumo de um treino feito: imagem para compartilhar (foto + números, estilo Strava),
 * exercícios, anotação, editar e remover. Foto e "Postar nos grupos" ficam no Editar.
 */
export function TrainingPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [session, setSession] = useState<WorkoutSessionData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [card, setCard] = useState<{ blob: Blob; url: string } | null>(null)
  const [params] = useSearchParams()
  // "Ajustar" (vindo do registro rápido) já abre a edição
  const [editing, setEditing] = useState(params.get('editar') === '1')
  const [note, setNote] = useState('')
  const [sharing, setSharing] = useState(false)

  const leave = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate('/historico-treinos', { replace: true }))

  const load = useCallback(
    () =>
      api<{ session: WorkoutSessionData }>(`/workout-sessions/${id}`)
        .then((r) => {
          setSession(r.session)
          setNote(r.session.checkin?.note ?? '')
        })
        .catch((e: ApiError) => setError(e.message)),
    [id],
  )

  useEffect(() => {
    load()
  }, [load])

  // A imagem de compartilhar é a própria prévia: o que você vê é o que vai
  const photoUrl = session?.checkin?.photo_url ?? null
  const { theme } = useTheme()
  // Em quais grupos já está / ainda pode entrar (atualiza quando o treino muda)
  const groupPost = useGroupPost(session?.id, !!session, session)
  const ios = isIOS()
  useEffect(() => {
    if (!session) return
    let url = ''
    renderShareCard(session, photoUrl, 'Dieta & Treino', `${theme.assets}/mascote.png`).then((blob) => {
      url = URL.createObjectURL(blob)
      setCard((old) => {
        if (old) URL.revokeObjectURL(old.url)
        return { blob, url }
      })
    })
    return () => {
      if (url) URL.revokeObjectURL(url)
    }
  }, [session, photoUrl, theme.assets])

  const sendCheckin = async (fields: Record<string, string>, photo?: Blob) => {
    const form = new FormData()
    form.append('session_id', String(session!.id))
    Object.entries(fields).forEach(([k, v]) => form.append(k, v))
    if (photo) form.append('photo', photo, 'treino.jpg')
    await apiUpload('/checkins', form)
    await load()
  }

  // Pelo Editar: troca a foto (obrigatória, não dá para remover)
  const changePhoto = (photo: Blob) => sendCheckin({}, photo)

  const saveNote = async () => {
    if (!session || note.trim() === (session.checkin?.note ?? '')) return
    await sendCheckin({ note: note.trim() }).catch(() => {})
    toast({ text: 'Anotação salva ✓' })
  }

  const share = async () => {
    if (!card || !session) return
    setSharing(true)
    const result = await shareImage(card.blob, `treino-${session.date}.jpg`, session.workout_name)
    setSharing(false)
    if (result === 'saved') toast({ text: 'Imagem salva ✓' })
    else if (result === 'shared' && ios) toast({ text: 'Pronto ✓' })
  }

  const remove = async () => {
    if (!session || !(await ask({ title: `Remover “${session.workout_name}”?`, text: 'Ele sai do histórico, com a foto, e as calorias gastas são removidas.', confirmLabel: 'Remover treino', danger: true }))) return
    await api(`/workout-sessions/${session.id}`, { method: 'DELETE' })
    if (loadRun()?.sessionId === session!.id) clearRun() // ainda esperava a foto
    notifyChanged()
    toast({ text: 'Treino removido' })
    leave()
  }

  if (error) return <div className="p-6"><Alert>{error}</Alert></div>
  if (!session) return <Spinner />

  const st = sessionStats(session)
  const date = parseIso(session.date).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="safe-top mx-auto max-w-lg px-5 pt-4 pb-10">
      <header className="mb-4 flex items-center gap-3">
        <BackButton onClick={leave} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold">{session.workout_name}</h1>
          <p className="text-sm text-muted first-letter:uppercase">{date}</p>
        </div>
        <button onClick={() => setEditing(true)} className="flex shrink-0 items-center gap-1.5 rounded-full bg-soft px-4 py-2 text-sm font-semibold text-link">
          <Pencil className="size-4" /> Editar
        </button>
      </header>

      {/* Percurso do GPS: mapa (ou desenho), números e ritmo de cada km */}
      {session.route && (
        <div className="mb-4 space-y-3">
          <RouteView points={decode(session.route.polyline)} />
          <div className="grid grid-cols-3 gap-2 text-center">
            <RouteStat value={km(session.route.distance_m)} label="km" />
            <RouteStat value={clock(session.route.moving_seconds * 1000)} label="em movimento" />
            {BIKE.test(session.workout_name) ? (
              <RouteStat value={session.route.moving_seconds ? ((session.route.distance_m / session.route.moving_seconds) * 3.6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '–'} label="km/h" />
            ) : (
              <RouteStat value={pace(session.route.distance_m ? session.route.moving_seconds / (session.route.distance_m / 1000) : null)} label="ritmo /km" />
            )}
          </div>
          {session.route.splits.length > 0 && !BIKE.test(session.workout_name) && <Splits splits={session.route.splits} />}
        </div>
      )}

      {/* Prévia da imagem de compartilhar */}
      <div className="relative overflow-hidden rounded-[var(--radius-card)] bg-soft shadow-lg">
        {card ? <img src={card.url} alt={`Resumo do treino ${session.workout_name}`} className="aspect-[4/5] w-full object-cover" /> : <div className="aspect-[4/5] w-full animate-pulse" />}
      </div>
      {ios ? (
        /* iPhone: salvar na galeria só pela folha de compartilhar ("Salvar Imagem") */
        <div className="mt-2">
          <Button onClick={share} loading={sharing} disabled={!card}>
            <Share2 className="size-5" /> Salvar ou compartilhar
          </Button>
        </div>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Button onClick={share} loading={sharing} disabled={!card}>
            <Share2 className="size-5" /> Compartilhar
          </Button>
          <Button variant="ghost" onClick={() => card && (saveImage(card.blob, `treino-${session.date}.jpg`), toast({ text: 'Imagem salva ✓' }))} disabled={!card}>
            <Download className="size-5" /> Salvar
          </Button>
        </div>
      )}

      {/* Postar nos grupos: foto e grupos ficam no Editar */}
      {groupPost.groups.length > 0 ? (
        <button onClick={() => setEditing(true)} className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-2xl bg-soft text-sm font-bold text-link active:scale-[0.98]">
          <Users className="size-4" /> {photoUrl ? 'Postar nos grupos' : 'Adicionar foto e postar nos grupos'}
        </button>
      ) : groupPost.posted.length > 0 ? (
        <p className="mt-3 text-center text-xs text-muted">✓ Postado em {groupPost.posted.map((g) => `${g.emoji} ${g.name}`).join(', ')}</p>
      ) : null}

      {/* Números */}
      <div className={`mt-5 grid gap-2 text-center ${st.km > 0 ? 'grid-cols-4' : 'grid-cols-3'}`}>
        <Stat icon={<Timer className="size-5 text-link" />} value={st.duration} label="tempo" />
        {st.km > 0 && <Stat icon={<Route className="size-5 text-link" />} value={fmtKm(st.km)} label="km" />}
        <Stat icon={<Flame className="size-5 text-coral" />} value={st.kcal > 0 ? `~${st.kcal}` : '—'} label="kcal gastas" />
        <Stat icon={<Dumbbell className="size-5 text-link" />} value={`${st.done}/${session.exercises.length}`} label="exercícios" />
      </div>

      {/* Exercícios */}
      <ul className="mt-4 space-y-1.5">
        {session.exercises.map((e, i) => (
          <ExerciseRow key={i} done={e.done} name={e.name} detail={exerciseLine(e)} className="rounded-xl bg-surface px-4 py-2.5" />
        ))}
      </ul>

      {/* Anotação */}
      <label className="mt-4 block">
        <span className="mb-1.5 block text-sm font-medium text-muted">Como foi? (opcional)</span>
        <textarea
          value={note}
          maxLength={280}
          rows={2}
          onChange={(e) => setNote(e.target.value)}
          onBlur={saveNote}
          placeholder="ex.: bati recorde no hip thrust!"
          className="w-full rounded-2xl border border-line bg-surface px-4 py-3 outline-none focus:border-orchid focus:ring-4 focus:ring-orchid/15"
        />
      </label>

      <button onClick={remove} className="mt-6 flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-danger">
        <Trash2 className="size-4" /> Remover este treino
      </button>

      <SessionEditor
        session={session}
        open={editing}
        onClose={() => setEditing(false)}
        photoUrl={photoUrl}
        onPhoto={changePhoto}
        onPosted={load}
        onSaved={(s) => {
          setSession((old) => ({ ...s, checkin: s.checkin ?? old?.checkin ?? null }))
          notifyChanged()
        }}
      />
    </div>
  )
}

function Stat({ icon, value, label }: { icon: ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-surface p-2.5 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
      <p className="flex justify-center">{icon}</p>
      <p className="truncate font-bold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}

const BIKE = /pedal|bicicleta|bike/i

function RouteStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-surface p-2.5 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
      <p className="truncate font-display text-xl font-semibold tabular-nums">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}
