import { AnimatePresence, motion } from 'framer-motion'
import { Eye, Flame, Route, Send, Timer, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'
import type { Story } from '../lib/groups'
import { durationLabel } from '../lib/run'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { UserAvatar } from './UserAvatar'

const DURATION = 6000

interface Viewer {
  user: { id: number; name: string; avatar_url: string | null }
  viewed_at: string
  reactions: string[]
}

/**
 * Stories em tela cheia: cada treino postado nas últimas 24 h, pessoa por pessoa, passando sozinho a cada 6 s.
 * Toque à direita/esquerda = próximo/anterior · segurar = pausar · arrastar para baixo = fechar.
 */
export function StoryViewer({ stories, start, onClose, onChange }: { stories: Story[]; start: number; onClose: () => void; onChange: (s: Story) => void }) {
  const toast = useToast()
  const [index, setIndex] = useState(start)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [reply, setReply] = useState('')
  const [viewers, setViewers] = useState<Viewer[] | null>(null)
  const holdTimer = useRef<number>(undefined)
  const held = useRef(false)
  const dragY = useRef<number | null>(null)
  const story = stories[index]
  // Barrinhas só dos stories desta pessoa
  const mine = stories.map((s, i) => ({ s, i })).filter((x) => x.s.user.id === story.user.id)

  const next = useCallback(() => (index < stories.length - 1 ? setIndex((i) => i + 1) : onClose()), [index, stories.length, onClose])
  const prev = () => setIndex((i) => Math.max(0, i - 1))

  // Marca como visto e pré-carrega a próxima foto
  useEffect(() => {
    setProgress(0)
    if (!story.seen && !story.is_me) {
      api(`/stories/${story.session_id}/view`, { method: 'POST' }).catch(() => {})
      onChange({ ...story, seen: true })
    }
    const n = stories[index + 1]
    if (n?.photo_url) new Image().src = n.photo_url
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index])

  // Barra que anda sozinha (pausa ao segurar, digitar ou ver quem viu)
  const stop = paused || !!reply || viewers !== null
  useEffect(() => {
    if (stop) return
    const t0 = performance.now() - progress * DURATION
    let raf = 0
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / DURATION)
      setProgress(p)
      if (p >= 1) next()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, stop])

  const down = (e: React.PointerEvent) => {
    held.current = false
    dragY.current = e.clientY
    holdTimer.current = window.setTimeout(() => {
      held.current = true
      setPaused(true)
    }, 220)
  }
  const up = (e: React.PointerEvent) => {
    window.clearTimeout(holdTimer.current)
    const dy = dragY.current !== null ? e.clientY - dragY.current : 0
    dragY.current = null
    if (dy > 90) return onClose() // arrastou para baixo
    if (held.current) return setPaused(false)
    const x = e.clientX / window.innerWidth
    if (x < 0.33) prev()
    else next()
  }

  const react = async (emoji: string) => {
    navigator.vibrate?.(15)
    onChange({ ...story, reactions: story.reactions.map((r) => (r.emoji !== emoji ? r : { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) })) })
    await api(`/stories/${story.session_id}/reactions`, { method: 'POST', body: { emoji } }).catch(() => {})
  }

  const send = async () => {
    if (!reply.trim()) return
    try {
      await api(`/group-posts/${story.post_id}/comments`, { method: 'POST', body: { body: reply.trim() } })
      setReply('')
      toast({ text: 'Resposta enviada 💬' })
    } catch (e) {
      toast({ text: (e as ApiError).message })
    }
  }

  const openViewers = async () => {
    setViewers([])
    const r = await api<{ viewers: Viewer[] }>(`/stories/${story.session_id}/viewers`).catch(() => ({ viewers: [] }))
    setViewers(r.viewers)
  }

  const w = story.workout
  return (
    <motion.div className="fixed inset-0 z-50 bg-black text-white" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}>
      <div className="relative mx-auto flex h-full max-w-lg flex-col">
        {/* Foto + área de toque */}
        <div className="absolute inset-0 select-none" onPointerDown={down} onPointerUp={up} onPointerCancel={() => setPaused(false)}>
          <AnimatePresence mode="wait">
            <motion.img key={story.session_id} src={story.photo_url ?? ''} alt={`Treino de ${story.user.name}`} className="size-full object-cover" initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} exit={{ opacity: 0.4 }} draggable={false} />
          </AnimatePresence>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/60 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-72 bg-gradient-to-t from-black/85 to-transparent" />
        </div>

        {/* Barrinhas: um por treino desta pessoa */}
        <div className="safe-top relative flex gap-1 px-3 pt-3">
          {mine.map(({ s, i }) => (
            <span key={s.session_id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
              <span className="block h-full bg-white" style={{ width: `${i < index ? 100 : i === index ? progress * 100 : 0}%` }} />
            </span>
          ))}
        </div>
        <header className="relative flex items-center gap-2.5 px-4 pt-3">
          <UserAvatar user={story.user} size={36} className="ring-2 ring-white/70" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-bold">{story.is_me ? 'Seu treino' : story.user.name}</span>
            <span className="block text-xs text-white/75">{ago(story.posted_at)}</span>
          </span>
          <button onClick={onClose} aria-label="Fechar" className="flex size-10 items-center justify-center rounded-full active:bg-white/15"><X className="size-6" /></button>
        </header>

        {/* Treino */}
        <div className="pointer-events-none relative mt-auto space-y-1.5 px-5 pb-4">
          <p className="font-display text-2xl font-semibold">{w.name}</p>
          <p className="flex flex-wrap gap-x-4 text-sm text-white/90">
            <span className="flex items-center gap-1"><Timer className="size-4" /> {durationLabel(w.duration_seconds)}</span>
            {w.kcal > 0 && <span className="flex items-center gap-1"><Flame className="size-4" /> ~{w.kcal} kcal</span>}
            {w.km > 0 && <span className="flex items-center gap-1"><Route className="size-4" /> {w.km.toLocaleString('pt-BR')} km</span>}
          </p>
          <p className="truncate text-xs text-white/75">em {story.groups.map((g) => `${g.emoji} ${g.name}`).join(', ')}</p>
        </div>

        {/* Reagir / responder (ou, no meu, quem viu) */}
        <div className="safe-bottom relative flex items-center gap-2 px-4 pb-4">
          {story.is_me ? (
            <button onClick={openViewers} className="flex h-11 items-center gap-2 rounded-full bg-white/15 px-4 text-sm font-semibold backdrop-blur">
              <Eye className="size-4" /> {story.views ?? 0} {story.views === 1 ? 'visualização' : 'visualizações'}
              <span className="text-white/75">· {story.reactions.reduce((a, r) => a + r.count, 0)} reações</span>
            </button>
          ) : (
            <>
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                maxLength={500}
                placeholder={`Responder ${story.user.name.split(' ')[0]}…`}
                className="h-11 min-w-0 flex-1 rounded-full border border-white/40 bg-black/20 px-4 text-sm text-white outline-none placeholder:text-white/70 focus:border-white"
              />
              {reply ? (
                <button onClick={send} aria-label="Enviar" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-black"><Send className="size-5" /></button>
              ) : (
                story.reactions.map((r) => (
                  <motion.button key={r.emoji} whileTap={{ scale: 1.4 }} onClick={() => react(r.emoji)} aria-pressed={r.mine} className={`flex size-11 shrink-0 items-center justify-center rounded-full text-xl ${r.mine ? 'bg-white/30 ring-2 ring-white' : 'bg-white/10'}`}>
                    {r.emoji}
                  </motion.button>
                ))
              )}
            </>
          )}
        </div>
      </div>

      <Sheet open={viewers !== null} onClose={() => setViewers(null)} title="Quem viu">
        {viewers?.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted">Ninguém viu ainda.</p>
        ) : (
          <ul className="space-y-3 text-ink">
            {viewers?.map((v) => (
              <li key={v.user.id} className="flex items-center gap-3">
                <UserAvatar user={v.user} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{v.user.name}</span>
                  <span className="block text-xs text-muted">{ago(v.viewed_at)}</span>
                </span>
                <span className="text-lg">{v.reactions.join(' ')}</span>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
    </motion.div>
  )
}

function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`
  if (min < 48 * 60) return 'ontem'
  return `há ${Math.round(min / 1440)} dias`
}
