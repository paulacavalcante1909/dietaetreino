import { Camera, ChevronLeft, ChevronRight, Plus, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError, apiUpload } from '../lib/api'
import { parseIso } from '../lib/date'
import { compressImage } from '../lib/image'
import { GroupPostChips, openPickerNow, useGroupPost } from './GroupPost'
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
    api<{ sessions: Postable[] }>('/groups/postable').then((r) => setList(r.sessions)).catch(() => setList([]))
  }, [open])

  return (
    <Sheet open={open} onClose={onClose} title={picked ? 'Postar nos grupos' : 'Postar treino'}>
      {picked ? (
        <PostStep session={picked} onBack={() => setPicked(null)} onDone={() => { onClose(); onPosted() }} />
      ) : (
        <div className="space-y-3">
          <button onClick={() => { onClose(); onNew() }} className="flex w-full items-center gap-3 rounded-2xl bg-primary p-3 text-left text-white active:scale-[0.98]">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-white/20"><Plus className="size-6" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Registrar treino novo</span>
              <span className="block text-xs text-white/80">Com foto, já posta nos grupos</span>
            </span>
          </button>

          <p className="pt-1 text-sm font-semibold text-muted">Ou escolha um treino feito</p>
          {!list && <div className="h-32 animate-pulse rounded-2xl bg-soft" />}
          {list?.length === 0 && <p className="rounded-2xl bg-soft p-4 text-center text-sm text-muted">Nenhum treino nos últimos 14 dias.</p>}
          <ul className="space-y-2">
            {list?.map((s) => {
              const can = s.open_ids.length > 0
              const status = can
                ? `Pode entrar em ${s.open_ids.length} ${s.open_ids.length === 1 ? 'grupo' : 'grupos'}${s.photo_url ? '' : ' · falta a foto'}`
                : s.group_ids.length > 0 ? `✓ Postado em ${s.group_ids.length} ${s.group_ids.length === 1 ? 'grupo' : 'grupos'}` : 'Fora do período dos desafios'
              return (
                <li key={s.id}>
                  <button onClick={() => can && setPicked(s)} disabled={!can} className="flex w-full items-center gap-3 rounded-2xl bg-soft p-2 pr-3 text-left active:scale-[0.98] disabled:opacity-60">
                    {s.photo_url ? (
                      <img src={s.photo_url} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
                    ) : (
                      <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface text-muted"><Camera className="size-5" /></span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{s.workout_name}</span>
                      <span className="block truncate text-xs text-muted">{dayLabel(s.date)} · {Math.max(1, Math.round(s.duration_seconds / 60))} min</span>
                      <span className={`block truncate text-xs ${can ? 'font-semibold text-link' : 'text-muted'}`}>{status}</span>
                    </span>
                    {can && <ChevronRight className="size-5 shrink-0 text-muted" />}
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
    if (session.photo_url || opened.current) return
    opened.current = true
    openPickerNow(input.current)
  }, [session.photo_url])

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

      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      {photo ? (
        <div className="flex items-center gap-3 rounded-2xl bg-soft p-2 pr-3">
          <img src={photo} alt="Foto do treino" className="size-14 shrink-0 rounded-xl object-cover" />
          <span className="min-w-0 flex-1 text-sm font-semibold">Foto do treino</span>
          <button onClick={() => input.current?.click()} className="text-sm font-semibold text-link">Trocar</button>
        </div>
      ) : (
        <button onClick={() => input.current?.click()} disabled={uploading} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-primary/50 p-3 text-left active:bg-soft">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-link"><Camera className={`size-6 ${uploading ? 'animate-pulse' : ''}`} /></span>
          <span>
            <span className="block font-semibold">{uploading ? 'Enviando foto…' : 'Adicionar foto'}</span>
            <span className="block text-xs text-muted">Obrigatória · câmera ou galeria</span>
          </span>
        </button>
      )}

      <GroupPostChips state={groupPost} />

      <Button onClick={post} loading={sending} disabled={!photo || groupPost.count === 0}>
        <Users className="size-5" /> Postar{groupPost.count > 0 ? ` (${groupPost.count})` : ''}
      </Button>
    </div>
  )
}
