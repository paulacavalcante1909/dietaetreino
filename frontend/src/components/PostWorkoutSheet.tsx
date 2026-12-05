import { RouteDrawing } from './RouteDrawing'
import { decode } from '../lib/polyline'
import { openPhotoPicker, openPickerNow } from './PhotoPicker'
import { Camera, ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError, apiUpload } from '../lib/api'
import { parseIso } from '../lib/date'
import { compressImage } from '../lib/image'
import { GroupPostChips, useGroupPost } from './GroupPost'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { Button } from './ui'

interface Postable {
  id: number
  workout_name: string
  date: string
  duration_seconds: number
  kcal_burned: number | null
  photo_url: string | null
  route: string | null // percurso do GPS: vale como a foto
  group_ids: number[]
  open_ids: number[]
}

const dayLabel = (iso: string) => {
  const d = parseIso(iso)
  const diff = Math.round((new Date().setHours(12, 0, 0, 0) - d.setHours(12, 0, 0, 0)) / 86_400_000)
  return diff === 0 ? 'Hoje' : diff === 1 ? 'Ontem' : parseIso(iso).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')
}

/**
 * "+" do story: postar um treino nos grupos. Registra um novo ou escolhe um do histórico
 * (últimos 14 dias); depois foto (se faltar) e os grupos, já marcados.
 */
export function PostWorkoutSheet({ open, onClose, onNew, onPosted }: { open: boolean; onClose: () => void; onNew: () => void; onPosted: () => void }) {
  const [list, setList] = useState<Postable[] | null>(null)
  const [picked, setPicked] = useState<Postable | null>(null)

  useEffect(() => {
    if (!open) return
    setPicked(null)
    setList(null)
    api<{ sessions: Postable[] }>('/groups/postable').then((r) => {
      const open = r.sessions.filter((s) => s.open_ids.length > 0)
      if (open.length) return setList(open)
      // Nada para escolher: vai direto registrar um treino
      onClose()
      onNew()
    }).catch(() => setList([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <Sheet open={open} onClose={onClose} title={picked ? 'Postar nos grupos' : 'Postar treino'}>
      {picked ? (
        <PostStep session={picked} onBack={() => setPicked(null)} onDone={() => { onClose(); onPosted() }} />
      ) : (
        <div className="space-y-3">
          <Button onClick={() => { onClose(); onNew() }}><Plus className="size-5" /> Novo treino</Button>
          {!list && <div className="h-32 animate-pulse rounded-2xl bg-soft" />}
          <ul className="space-y-2">
            {list?.map((s) => {
              return (
                <li key={s.id}>
                  <button onClick={() => setPicked(s)} className="flex w-full items-center gap-3 rounded-2xl bg-soft p-2 pr-3 text-left active:scale-[0.98]">
                    {s.photo_url ? (
                      <img src={s.photo_url} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
                    ) : s.route ? (
                      <span className="size-12 shrink-0 rounded-xl bg-surface p-1"><RouteDrawing points={decode(s.route)} className="size-full" width={3} markers={false} /></span>
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface text-muted"><Camera className="size-5" /></span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{s.workout_name}</span>
                      <span className="block truncate text-xs text-muted">{dayLabel(s.date)} · {Math.max(1, Math.round(s.duration_seconds / 60))} min</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted" />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </Sheet>
  )
}

/** Passo 2: foto (envia na hora, vira o check-in) + grupos marcados */
function PostStep({ session, onBack, onDone }: { session: Postable; onBack: () => void; onDone: () => void }) {
  const toast = useToast()
  const groupPost = useGroupPost(session.id)
  const [photo, setPhoto] = useState(session.photo_url)
  const [uploading, setUploading] = useState(false)
  const [sending, setSending] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  // Treino sem foto: o seletor (câmera ou galeria) já abre ao escolher
  const opened = useRef(false)
  useEffect(() => {
    if (session.photo_url || session.route || opened.current) return
    opened.current = true
    openPickerNow(input.current)
  }, [session.photo_url, session.route])

  const pick = async (file: File) => {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('session_id', String(session.id))
      form.append('photo', await compressImage(file), 'treino.jpg')
      const r = await apiUpload<{ checkin: { photo_url: string | null } }>('/checkins', form)
      setPhoto(r.checkin.photo_url)
    } catch (e) {
      toast({ text: (e as ApiError).message })
    } finally {
      setUploading(false)
      if (input.current) input.current.value = ''
    }
  }

  const post = async () => {
    setSending(true)
    const ok = await groupPost.post(session.id)
    setSending(false)
    if (ok) onDone()
  }

  return (
    <div className="space-y-4">
      <button onClick={onBack} className="-mt-1 flex items-center gap-2 text-left">
        <ChevronLeft className="size-5 shrink-0 text-link" />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{session.workout_name}</span>
          <span className="block text-xs text-muted first-letter:uppercase">{dayLabel(session.date)} · {Math.max(1, Math.round(session.duration_seconds / 60))} min</span>
        </span>
      </button>

      <input ref={input} type="file" accept="image/*" data-facing="user" hidden onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      {!photo && session.route ? (
        <div className="flex items-center gap-3 rounded-2xl bg-soft p-2 pr-3">
          <span className="size-14 shrink-0 rounded-xl bg-surface p-1"><RouteDrawing points={decode(session.route)} className="size-full" width={3} markers={false} /></span>
          <span className="min-w-0 flex-1 text-sm font-semibold">Percurso</span>
          <button onClick={() => openPhotoPicker(input.current)} className="text-sm font-semibold text-link">Pôr foto</button>
        </div>
      ) : photo ? (
        <div className="flex items-center gap-3 rounded-2xl bg-soft p-2 pr-3">
          <img src={photo} alt="Foto do treino" className="size-14 shrink-0 rounded-xl object-cover" />
          <span className="min-w-0 flex-1 text-sm font-semibold">Foto do treino</span>
          <button onClick={() => openPhotoPicker(input.current)} className="text-sm font-semibold text-link">Trocar</button>
        </div>
      ) : (
        <button onClick={() => openPhotoPicker(input.current)} disabled={uploading} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-primary/50 p-3 text-left active:bg-soft">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-link"><Camera className={`size-6 ${uploading ? 'animate-pulse' : ''}`} /></span>
          <span>
            <span className="block font-semibold">{uploading ? 'Enviando foto…' : 'Adicionar foto'}</span>
          </span>
        </button>
      )}

      <GroupPostChips state={groupPost} />

      <Button onClick={post} loading={sending} disabled={(!photo && !session.route) || groupPost.count === 0}>
        <Users className="size-5" /> Postar{groupPost.count > 0 ? ` (${groupPost.count})` : ''}
      </Button>
    </div>
  )
}
