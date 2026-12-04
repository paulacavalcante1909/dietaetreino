import { Camera, Check, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useModules } from '../lib/modules'
import { compressImage } from '../lib/image'
import type { GroupSummary } from '../lib/groups'
import { useToast } from './Toast'

type ShareResult = { results: { group_id: number; ok: boolean; reason?: string }[] }

/**
 * "Postar nos grupos" — o mesmo em todo o app (registro, fim do treino, editar, story).
 * Os grupos onde o treino pode entrar vêm todos marcados; a foto é obrigatória.
 * Com `sessionId`, considera o treino salvo (já postado em quais, período e tempo mínimo);
 * sem ele (treino novo), os grupos ativos hoje.
 */
export function useGroupPost(sessionId?: number | null, enabled = true, refresh?: unknown) {
  const toast = useToast()
  const { has } = useModules()
  const active = enabled && has('groups') // módulo desligado: nada é postado
  const [groups, setGroups] = useState<GroupSummary[]>([])
  const [posted, setPosted] = useState<GroupSummary[]>([])
  const [selected, setSelected] = useState<Set<number>>(new Set())

  useEffect(() => {
    if (!active) return
    let alive = true
    Promise.all([
      api<{ groups: GroupSummary[] }>('/groups'),
      sessionId ? api<{ group_ids: number[]; open_ids: number[] }>(`/workout-sessions/${sessionId}/groups`) : Promise.resolve(null),
    ])
      .then(([g, s]) => {
        if (!alive) return
        const open = s ? g.groups.filter((x) => s.open_ids.includes(x.id)) : g.groups.filter((x) => x.active)
        setGroups(open)
        setPosted(s ? g.groups.filter((x) => s.group_ids.includes(x.id)) : [])
        setSelected(new Set(open.map((x) => x.id)))
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [sessionId, active, refresh])

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  /** Posta o treino (já com foto) nos grupos marcados e avisa o resultado. Devolve quantos deram certo. */
  const post = useCallback(
    async (id: number) => {
      if (selected.size === 0) return 0
      const r = await api<ShareResult>('/groups/share', { method: 'POST', body: { session_id: id, group_ids: [...selected] } }).catch((e: Error) => ({ results: [{ group_id: 0, ok: false, reason: e.message }] }))
      const ok = r.results.filter((x) => x.ok).length
      toast({ text: ok ? `Postado em ${ok} ${ok === 1 ? 'grupo' : 'grupos'} 🏆` : (r.results.find((x) => !x.ok)?.reason ?? 'Não deu para postar nos grupos.') })
      return ok
    },
    [selected, toast],
  )

  return { groups, posted, selected, toggle, post, count: selected.size }
}

export type GroupPostState = ReturnType<typeof useGroupPost>

/** Seção "Postar nos grupos": chips já marcados. Some quando não há grupo. */
export function GroupPostChips({ state, className = '' }: { state: GroupPostState; className?: string }) {
  const { groups, posted, selected, toggle } = state
  if (groups.length === 0 && posted.length === 0) return null
  return (
    <div className={`rounded-2xl bg-soft p-3 ${className}`}>
      <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Users className="size-4 text-link" /> Postar nos grupos</p>
      <div className="flex flex-wrap gap-1.5">
        {groups.map((g) => {
          const on = selected.has(g.id)
          return (
            <button key={g.id} type="button" onClick={() => toggle(g.id)} aria-pressed={on} className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors ${on ? 'bg-primary text-white' : 'bg-surface text-muted'}`}>
              {on && <Check className="size-4" strokeWidth={3} />} {g.emoji} {g.name}
            </button>
          )
        })}
      </div>
      {posted.length > 0 && <p className="mt-2 text-xs text-muted">✓ Já postado em {posted.map((g) => `${g.emoji} ${g.name}`).join(', ')}</p>}
    </div>
  )
}

/**
 * Abre o seletor de foto do celular (câmera ou galeria) sem um toque novo: só funciona logo depois
 * de um toque da pessoa (o navegador exige). Se não der, fica o botão.
 */
export function openPickerNow(input: HTMLInputElement | null) {
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation
  if (!input || activation?.isActive === false) return
  try {
    input.click()
  } catch {
    /* sem permissão para abrir sozinho: a pessoa toca no botão */
  }
}

/**
 * Foto do treino — obrigatória em todo treino. Sem `capture`: o celular oferece câmera ou galeria.
 * `autoOpen`: abre o seletor assim que aparece (registro e fim do treino).
 */
export function WorkoutPhotoField({ photo, onChange, autoOpen = false }: { photo: Blob | null; onChange: (b: Blob | null) => void; autoOpen?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const opened = useRef(false)
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!photo) return setPreview(null)
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  useEffect(() => {
    if (!autoOpen || opened.current || photo) return
    opened.current = true
    openPickerNow(input.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen])
  const pick = async (file: File) => {
    onChange(await compressImage(file))
    if (input.current) input.current.value = ''
  }
  return (
    <>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      {preview ? (
        <div className="flex items-center gap-3 rounded-2xl bg-soft p-2 pr-3">
          <img src={preview} alt="Foto do treino" className="size-12 shrink-0 rounded-xl object-cover" />
          <span className="min-w-0 flex-1 text-sm font-semibold">Foto do treino</span>
          <button type="button" onClick={() => input.current?.click()} className="text-sm font-semibold text-link">Trocar</button>
        </div>
      ) : (
        <button type="button" onClick={() => input.current?.click()} className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-primary/50 p-3 text-left active:bg-soft">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-link"><Camera className="size-6" /></span>
          <span className="min-w-0">
            <span className="block font-semibold">Foto do treino</span>
            <span className="block text-xs text-muted">Obrigatória · câmera ou galeria</span>
          </span>
        </button>
      )}
    </>
  )
}
