import { Camera, Check, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError, apiUpload } from '../lib/api'
import type { GroupSummary } from '../lib/groups'
import { compressImage } from '../lib/image'
import type { WorkoutSessionData } from '../lib/types'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { Button } from './ui'

/**
 * Folha "Compartilhar nos grupos": abre ao terminar um treino (evento dt:share-groups).
 * Todos os grupos ativos vêm marcados; a foto é obrigatória (dá para tirar ali mesmo).
 * Não aparece para quem não está em nenhum grupo ativo.
 */
export function ShareGroupsHost() {
  const toast = useToast()
  const [sessionId, setSessionId] = useState<number | null>(null)
  const [groups, setGroups] = useState<GroupSummary[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [already, setAlready] = useState<Set<number>>(new Set())
  const [photo, setPhoto] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [sending, setSending] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const onShare = async (e: Event) => {
      const { sessionId: id, manual } = (e as CustomEvent<{ sessionId: number; manual: boolean }>).detail
      try {
        const [g, shared, s] = await Promise.all([
          api<{ groups: GroupSummary[] }>('/groups'),
          api<{ group_ids: number[] }>(`/workout-sessions/${id}/groups`),
          api<{ session: WorkoutSessionData & { checkin?: { photo_url: string | null } | null } }>(`/workout-sessions/${id}`),
        ])
        const active = g.groups.filter((x) => x.active)
        const done = new Set(shared.group_ids)
        const open = active.filter((x) => !done.has(x.id))
        if (open.length === 0) {
          // Ao terminar o treino, sem grupo não incomoda; pelo botão, explica
          if (manual) toast({ text: active.length ? 'Este treino já está em todos os seus grupos ✓' : 'Você ainda não está em nenhum grupo ativo. Crie ou entre em um na aba Grupos.' })
          return
        }
        setGroups(active)
        setAlready(done)
        setSelected(new Set(open.map((x) => x.id))) // todos marcados
        setPhoto(s.session.checkin?.photo_url ?? null)
        setSessionId(id)
      } catch {
        /* sem grupos/sem rede: não atrapalha o fim do treino */
      }
    }
    window.addEventListener('dt:share-groups', onShare)
    return () => window.removeEventListener('dt:share-groups', onShare)
  }, [])

  const close = () => setSessionId(null)

  const pickPhoto = async (file: File) => {
    if (!sessionId) return
    setUploading(true)
    try {
      const form = new FormData()
      form.append('session_id', String(sessionId))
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

  const share = async () => {
    if (!sessionId) return
    setSending(true)
    try {
      const r = await api<{ results: { group_id: number; ok: boolean; reason?: string }[] }>('/groups/share', { method: 'POST', body: { session_id: sessionId, group_ids: [...selected] } })
      const ok = r.results.filter((x) => x.ok).length
      const fail = r.results.find((x) => !x.ok)
      toast({ text: ok ? `Compartilhado em ${ok} ${ok === 1 ? 'grupo' : 'grupos'} 🏆` : (fail?.reason ?? 'Não foi possível compartilhar') })
      close()
    } catch (e) {
      toast({ text: (e as ApiError).message })
    } finally {
      setSending(false)
    }
  }

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <Sheet open={sessionId !== null} onClose={close} title="Compartilhar nos grupos">
      <div className="space-y-4">
        {/* Foto: obrigatória nos grupos */}
        <input ref={input} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && pickPhoto(e.target.files[0])} />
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
              <span className="block text-xs text-muted">Nos grupos, todo treino precisa de foto</span>
            </span>
          </button>
        )}

        <ul className="space-y-2">
          {groups.map((g) => {
            const done = already.has(g.id)
            const on = done || selected.has(g.id)
            return (
              <li key={g.id}>
                <button onClick={() => !done && toggle(g.id)} disabled={done} className="flex w-full items-center gap-3 rounded-2xl bg-soft p-3 text-left disabled:opacity-60">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-xl">{g.emoji}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{g.name}</span>
                    <span className="block text-xs text-muted">{done ? 'Já compartilhado' : g.my_position ? `Você está em ${g.my_position}º · ${g.my_points} ${g.my_points === 1 ? 'ponto' : 'pontos'}` : `Ainda sem pontos · ${g.members_count} ${g.members_count === 1 ? 'participante' : 'participantes'}`}</span>
                  </span>
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-primary bg-primary text-white' : 'border-line'}`}>
                    {on && <Check className="size-4" strokeWidth={3} />}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        <Button onClick={share} loading={sending} disabled={!photo || selected.size === 0}>
          <Users className="size-5" /> Compartilhar{selected.size > 0 ? ` (${selected.size})` : ''}
        </Button>
        <button onClick={close} className="w-full py-1 text-sm font-semibold text-muted">Agora não</button>
      </div>
    </Sheet>
  )
}
