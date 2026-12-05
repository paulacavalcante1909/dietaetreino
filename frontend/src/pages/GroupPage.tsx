import { RouteDrawing } from '../components/RouteDrawing'
import { decode } from '../lib/polyline'
import { motion } from 'framer-motion'
import { Camera, Copy, Flag, Flame, LogOut, MessageCircle, MoreHorizontal, Route, Send, Share2, Timer, Trash2, UserMinus, UserPlus } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ask } from '../components/Dialog'
import { reopenTrainOnReturn } from '../components/Layout'
import { PostWorkoutSheet } from '../components/PostWorkoutSheet'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { UserAvatar } from '../components/UserAvatar'
import { BackButton, Button, EmptyState, Spinner } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { inviteLink, periodLabel, scoringLabel, type BoardRow, type GroupDetail, type GroupPostData } from '../lib/groups'
import { durationLabel } from '../lib/run'

type Tab = 'placar' | 'treinos' | 'sobre'
const TABS: [Tab, string][] = [['placar', 'Placar'], ['treinos', 'Treinos'], ['sobre', 'Sobre']]
const MEDAL = ['🥇', '🥈', '🥉']

/** Um grupo: placar (1 ponto por dia com treino com foto), mural de treinos e informações/convite. */
export function GroupPage() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const toast = useToast()
  const tab = (TABS.find((t) => t[0] === params.get('aba'))?.[0] ?? 'placar') as Tab
  const [group, setGroup] = useState<GroupDetail | null>(null)
  const [period, setPeriod] = useState<'all' | 'month'>('month')
  const [posting, setPosting] = useState(false)
  const [feedKey, setFeedKey] = useState(0)

  const load = useCallback(() => {
    api<{ group: GroupDetail }>(`/groups/${id}${period === 'month' ? '?periodo=mes' : ''}`)
      .then((r) => setGroup(r.group))
      .catch(() => {
        toast({ text: 'Você não participa mais deste grupo.' })
        navigate('/grupos', { replace: true })
      })
  }, [id, period, navigate, toast])

  useEffect(load, [load])

  if (!group) return <Spinner />
  const invite = () => shareInvite(group, toast)
  const setTab = (t: Tab) => setParams({ aba: t }, { replace: true })

  return (
    <div className="safe-top mx-auto max-w-lg px-5 pt-4 pb-28">
      <header className="mb-4 flex items-center gap-3">
        <BackButton onClick={() => navigate('/grupos')} />
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-soft text-xl">{group.emoji}</span>
        <div className="min-w-0">
          <h1 className="truncate text-lg leading-tight font-bold">{group.name}</h1>
          <p className="truncate text-xs text-muted">{group.status === 'ended' ? 'Desafio encerrado' : group.status === 'upcoming' ? `Começa em ${periodLabel(group).split(' – ')[0]}` : periodLabel(group)}</p>
        </div>
        <button onClick={invite} aria-label="Convidar para o grupo" className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-full bg-soft text-link active:scale-90">
          <UserPlus className="size-5" />
        </button>
      </header>

      <div className="mb-4 flex justify-center gap-8 border-b border-line" role="tablist">
        {TABS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`relative pb-2.5 text-sm font-bold ${tab === k ? 'text-ink' : 'text-muted'}`}>
            {l}
            {tab === k && <motion.span layoutId="group-tab" className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-primary" />}
          </button>
        ))}
      </div>

      {tab === 'placar' && <Board group={group} period={period} setPeriod={setPeriod} onInvite={invite} />}
      {tab === 'treinos' && <Feed key={feedKey} group={group} onChanged={load} />}
      {tab === 'sobre' && <About group={group} onChanged={load} />}

      {/* Postar está sempre a um toque */}
      {tab !== 'sobre' && group.status === 'active' && (
        <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 backdrop-blur-lg">
          <div className="mx-auto max-w-lg px-5 py-3">
            <Button onClick={() => setPosting(true)}><Camera className="size-5" /> Postar treino</Button>
          </div>
        </div>
      )}
      <PostWorkoutSheet
        open={posting}
        onClose={() => setPosting(false)}
        onNew={() => {
          reopenTrainOnReturn()
          navigate('/grupos')
        }}
        onPosted={() => {
          load()
          setFeedKey((k) => k + 1)
          setTab('treinos')
        }}
      />
    </div>
  )
}

// ------------------------------------------------------------------ Placar

function Board({ group, period, setPeriod, onInvite }: { group: GroupDetail; period: 'all' | 'month'; setPeriod: (p: 'all' | 'month') => void; onInvite: () => void }) {
  const me = group.me

  return (
    <div className="space-y-4">
      <ChallengeProgress group={group} />

      {!group.ends_on && (
        <div className="flex gap-1 rounded-xl bg-soft p-1">
          {([['month', 'Este mês'], ['all', 'Geral']] as const).map(([k, l]) => (
            <button key={k} onClick={() => setPeriod(k)} className={`h-9 flex-1 rounded-lg text-sm font-semibold ${period === k ? 'bg-primary text-white' : 'text-muted'}`}>{l}</button>
          ))}
        </div>
      )}

      {group.status === 'active' && me && <p className="text-center font-bold text-link">{cheer(group)}</p>}

      <ul className="space-y-2">
        {group.board.map((r) => (
          <BoardCard key={r.user.id} row={r} mine={r.user.id === me?.user.id} />
        ))}
      </ul>
      {group.board.length === 1 && <Button variant="ghost" onClick={onInvite}><UserPlus className="size-5" /> Convidar a galera</Button>}
    </div>
  )
}

/** Uma frase que puxa para o próximo treino: quem está logo à frente e quanto falta */
function cheer(group: GroupDetail) {
  const me = group.me!
  if (me.points === 0) return 'Poste um treino e entre no placar 💪'
  if (me.position === 1) return group.board.length > 1 ? 'Você está na frente 👑' : 'Primeiro ponto garantido 🔥'
  const ahead = group.board.filter((r) => r.points > me.points).pop()
  if (!ahead) return 'Mais um treino e você passa na frente 🔥'
  const gap = ahead.points - me.points
  return `${gap === 1 ? 'Falta 1 ponto' : `Faltam ${gap} pontos`} para alcançar ${ahead.user.name.split(' ')[0]} 🔥`
}

async function shareInvite(group: GroupDetail, toast: ReturnType<typeof useToast>) {
  const url = inviteLink(group.code)
  if (navigator.share) return navigator.share({ title: group.name, text: `Bora treinar junto? Entra no meu grupo "${group.name}" no Dieta & Treino ${group.emoji}`, url }).catch(() => {})
  await navigator.clipboard?.writeText(url).catch(() => {})
  toast({ text: 'Link copiado ✓' })
}

/** Barra do desafio: em que dia está e quantos faltam (grupo sem fim: o mês do placar) */
function ChallengeProgress({ group }: { group: GroupDetail }) {
  const day = (d: string) => new Date(`${d}T12:00`).getTime()
  const today = new Date()
  today.setHours(12, 0, 0, 0)
  const now = today.getTime()
  let start = day(group.starts_on)
  let end = group.ends_on ? day(group.ends_on) : 0
  if (!group.ends_on) {
    // Sem fim: acompanha o mês atual (placar do mês)
    start = Math.max(start, new Date(today.getFullYear(), today.getMonth(), 1, 12).getTime())
    end = new Date(today.getFullYear(), today.getMonth() + 1, 0, 12).getTime()
  }
  const total = Math.round((end - start) / 864e5) + 1
  const current = Math.round((now - start) / 864e5) + 1
  const left = Math.round((end - now) / 864e5)

  const notStarted = current < 1
  const ended = current > total
  const pct = notStarted ? 0 : ended ? 100 : (current / total) * 100

  const title = notStarted
    ? `Começa em ${1 - current} ${1 - current === 1 ? 'dia' : 'dias'}`
    : ended
      ? 'Desafio encerrado 🏁'
      : `Dia ${current} de ${total}`
  const right = notStarted || ended ? '' : left === 0 ? 'último dia!' : `faltam ${left} ${left === 1 ? 'dia' : 'dias'}`

  return (
    <div className="rounded-2xl bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <span className="font-bold">{title}{!group.ends_on && !ended && <span className="font-normal text-muted"> do mês</span>}</span>
        {right && <span className={`text-sm font-semibold ${left <= 3 ? 'text-coral' : 'text-link'}`}>{right}</span>}
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-soft" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(Math.max(current, 0), total)} aria-label={title}>
        <motion.div className="h-full rounded-full bg-gradient-to-r from-orchid to-primary" initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
      </div>
    </div>
  )
}

const RING = ['ring-amber-400', 'ring-slate-300', 'ring-orange-400']

/** Um card por pessoa; 1º, 2º e 3º ganham troféu na foto */
function BoardCard({ row, mine }: { row: BoardRow; mine: boolean }) {
  const top = row.points > 0 && row.position <= 3
  return (
    <li className={`flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] ${mine ? 'ring-2 ring-primary/50' : ''}`}>
      <span className="w-7 text-center font-display text-lg font-semibold text-muted">{row.position}º</span>
      <span className="relative shrink-0">
        <UserAvatar user={row.user} size={top ? 52 : 44} className={top ? `ring-3 ${RING[row.position - 1]}` : ''} />
        {top && <span className="absolute -right-1.5 -bottom-1.5 text-xl drop-shadow" aria-label={`${row.position}º lugar`}>{MEDAL[row.position - 1]}</span>}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{row.user.name}{mine && <span className="font-normal text-muted"> (você)</span>}</span>
      </span>
      <span className="text-right">
        <span className="block font-display text-2xl leading-none font-semibold">{row.points}</span>
        <span className="text-xs text-muted">{row.points === 1 ? 'ponto' : 'pontos'}</span>
      </span>
    </li>
  )
}

// ------------------------------------------------------------------ Mural

function Feed({ group, onChanged }: { group: GroupDetail; onChanged: () => void }) {
  const toast = useToast()
  const [posts, setPosts] = useState<GroupPostData[] | null>(null)
  const [more, setMore] = useState(true)
  const [commentsOf, setCommentsOf] = useState<GroupPostData | null>(null)

  const load = useCallback(
    async (before?: number) => {
      const r = await api<{ posts: GroupPostData[] }>(`/groups/${group.id}/posts${before ? `?antes=${before}` : ''}`)
      setPosts((old) => (before && old ? [...old, ...r.posts] : r.posts))
      setMore(r.posts.length === 20)
    },
    [group.id],
  )
  useEffect(() => {
    load()
  }, [load])

  const react = async (p: GroupPostData, emoji: string) => {
    // Otimista: atualiza na hora
    setPosts((l) => l?.map((x) => (x.id !== p.id ? x : { ...x, reactions: x.reactions.map((r) => (r.emoji !== emoji ? r : { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) })) })) ?? null)
    navigator.vibrate?.(15)
    await api(`/group-posts/${p.id}/reactions`, { method: 'POST', body: { emoji } }).catch(() => load())
  }

  const menu = async (p: GroupPostData) => {
    if (p.can_delete) {
      if (!(await ask({ title: 'Remover este treino do grupo?', text: 'Ele sai do mural e do placar (continua no seu histórico).', confirmLabel: 'Remover', danger: true }))) return
      await api(`/group-posts/${p.id}`, { method: 'DELETE' })
      setPosts((l) => l?.filter((x) => x.id !== p.id) ?? null)
      onChanged()
      return
    }
    if (!(await ask({ title: 'Denunciar este treino?', text: 'Quem criou o grupo vai ver a denúncia e pode remover.', confirmLabel: 'Denunciar' }))) return
    await api('/group-reports', { method: 'POST', body: { post_id: p.id } }).catch(() => {})
    toast({ text: 'Denúncia enviada. Obrigada!' })
  }

  if (!posts) return <div className="h-64 animate-pulse rounded-2xl bg-soft" />
  if (posts.length === 0) return <EmptyState title="Nenhum treino ainda" text="Poste o primeiro! 💪" />

  return (
    <div className="space-y-4">
      {posts.map((p) => (
        <article key={p.id} className="overflow-hidden rounded-[var(--radius-card)] bg-surface shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)]">
          <header className="flex items-center gap-3 p-3">
            <UserAvatar user={p.user} size={36} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold">{p.user.name}</span>
              <span className="block text-xs text-muted">{ago(p.created_at)}</span>
            </span>
            <button onClick={() => menu(p)} aria-label={p.can_delete ? 'Remover' : 'Denunciar'} className="flex size-9 items-center justify-center rounded-full text-muted active:bg-soft">
              {p.can_delete ? <Trash2 className="size-4" /> : <MoreHorizontal className="size-5" />}
            </button>
          </header>
          {p.photo_url ? (
            <img src={p.photo_url} alt={`Treino de ${p.user.name}`} loading="lazy" className="aspect-[4/5] w-full object-cover" />
          ) : p.route ? (
            <div className="bg-soft p-6"><RouteDrawing points={decode(p.route)} className="aspect-square w-full" /></div>
          ) : null}
          <div className="space-y-2 p-3">
            <p className="font-bold">{p.workout.name}</p>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
              <span className="flex items-center gap-1"><Timer className="size-4" /> {durationLabel(p.workout.duration_seconds)}</span>
              {p.workout.kcal > 0 && <span className="flex items-center gap-1"><Flame className="size-4 text-coral" /> ~{p.workout.kcal} kcal</span>}
              {p.workout.km > 0 && <span className="flex items-center gap-1"><Route className="size-4" /> {p.workout.km.toLocaleString('pt-BR')} km</span>}
            </p>
            {p.note && <p className="text-sm">{p.note}</p>}
            <div className="flex items-center gap-1.5 pt-1">
              {p.reactions.map((r) => (
                <button key={r.emoji} onClick={() => react(p, r.emoji)} aria-pressed={r.mine} className={`flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold active:scale-95 ${r.mine ? 'bg-primary/15 text-link ring-1 ring-primary/40' : 'bg-soft'}`}>
                  {r.emoji} {r.count > 0 && r.count}
                </button>
              ))}
              <button onClick={() => setCommentsOf(p)} className="ml-auto flex h-9 items-center gap-1.5 rounded-full bg-soft px-3 text-sm font-semibold text-muted active:scale-95">
                <MessageCircle className="size-4" /> {p.comments_count || ''}
              </button>
            </div>
          </div>
        </article>
      ))}
      {more && (
        <Button variant="ghost" onClick={() => load(posts[posts.length - 1].id)}>Ver mais</Button>
      )}
      <CommentsSheet
        post={commentsOf}
        onClose={() => setCommentsOf(null)}
        onCount={(n) => commentsOf && setPosts((l) => l?.map((x) => (x.id === commentsOf.id ? { ...x, comments_count: n } : x)) ?? null)}
      />
    </div>
  )
}

interface Comment {
  id: number
  body: string
  created_at: string
  user: { id: number; name: string; avatar_url: string | null }
  can_delete: boolean
}

function CommentsSheet({ post, onClose, onCount }: { post: GroupPostData | null; onClose: () => void; onCount: (n: number) => void }) {
  const toast = useToast()
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)

  useEffect(() => {
    setComments(null)
    setText('')
    if (post) api<{ comments: Comment[] }>(`/group-posts/${post.id}/comments`).then((r) => setComments(r.comments))
  }, [post])

  const send = async () => {
    if (!post || !text.trim()) return
    setSending(true)
    try {
      const r = await api<{ comments: Comment[] }>(`/group-posts/${post.id}/comments`, { method: 'POST', body: { body: text.trim() } })
      setComments(r.comments)
      onCount(r.comments.length)
      setText('')
    } catch (e) {
      toast({ text: (e as ApiError).message })
    } finally {
      setSending(false)
    }
  }

  const act = async (c: Comment) => {
    if (c.can_delete) {
      if (!(await ask({ title: 'Apagar comentário?', confirmLabel: 'Apagar', danger: true }))) return
      await api(`/group-comments/${c.id}`, { method: 'DELETE' })
      const next = comments?.filter((x) => x.id !== c.id) ?? []
      setComments(next)
      onCount(next.length)
      return
    }
    if (!(await ask({ title: 'Denunciar comentário?', text: 'Quem criou o grupo vai ver e pode remover.', confirmLabel: 'Denunciar' }))) return
    await api('/group-reports', { method: 'POST', body: { comment_id: c.id } }).catch(() => {})
    toast({ text: 'Denúncia enviada. Obrigada!' })
  }

  return (
    <Sheet open={!!post} onClose={onClose} title="Comentários">
      <div className="space-y-3">
        {!comments && <div className="h-20 animate-pulse rounded-2xl bg-soft" />}
        {comments?.length === 0 && <p className="py-4 text-center text-sm text-muted">Seja a primeira pessoa a comentar 💬</p>}
        <ul className="space-y-3">
          {comments?.map((c) => (
            <li key={c.id} className="flex gap-2.5">
              <UserAvatar user={c.user} size={32} />
              <div className="min-w-0 flex-1 rounded-2xl bg-soft px-3 py-2">
                <p className="text-xs font-bold">{c.user.name} <span className="font-normal text-muted">· {ago(c.created_at)}</span></p>
                <p className="text-sm break-words">{c.body}</p>
              </div>
              <button onClick={() => act(c)} aria-label={c.can_delete ? 'Apagar' : 'Denunciar'} className="flex size-8 shrink-0 items-center justify-center self-center text-muted">
                {c.can_delete ? <Trash2 className="size-4" /> : <Flag className="size-4" />}
              </button>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            maxLength={500}
            placeholder="Escreva um comentário…"
            className="h-11 min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 outline-none focus:border-orchid"
          />
          <button onClick={send} disabled={!text.trim() || sending} aria-label="Enviar" className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-white disabled:opacity-40">
            <Send className="size-5" />
          </button>
        </div>
      </div>
    </Sheet>
  )
}

// ------------------------------------------------------------------ Sobre

function About({ group, onChanged }: { group: GroupDetail; onChanged: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const owner = group.role === 'owner'
  const link = inviteLink(group.code)

  const setScoring = async (scoring: 'day' | 'workout') => {
    if (scoring === group.scoring) return
    await api(`/groups/${group.id}`, { method: 'PUT', body: { scoring } }).catch(() => {})
    toast({ text: 'Regra de pontos atualizada ✓' })
    onChanged()
  }

  const share = () => shareInvite(group, toast)
  const copy = async () => {
    await navigator.clipboard?.writeText(link).catch(() => {})
    toast({ text: 'Link copiado ✓' })
  }

  const leave = async () => {
    const text = owner ? 'Seus treinos saem do mural e do placar. O grupo passa para outra pessoa (ou acaba, se só tiver você).' : 'Seus treinos saem do mural e do placar.'
    if (!(await ask({ title: `Sair de ${group.name}?`, text, confirmLabel: 'Sair do grupo', danger: true }))) return
    await api(`/groups/${group.id}/leave`, { method: 'POST' })
    toast({ text: 'Você saiu do grupo' })
    navigate('/grupos', { replace: true })
  }

  const remove = async (row: BoardRow) => {
    if (!(await ask({ title: `Remover ${row.user.name}?`, text: 'Os treinos dessa pessoa saem do mural e do placar.', confirmLabel: 'Remover', danger: true }))) return
    await api(`/groups/${group.id}/members/${row.user.id}`, { method: 'DELETE' })
    onChanged()
  }

  const destroy = async () => {
    if (!(await ask({ title: 'Excluir o grupo?', text: 'O grupo, o mural e o placar somem para todos. Os treinos continuam no histórico de cada pessoa.', confirmLabel: 'Excluir grupo', danger: true }))) return
    await api(`/groups/${group.id}`, { method: 'DELETE' })
    navigate('/grupos', { replace: true })
  }

  return (
    <div className="space-y-5">
      {/* Convite */}
      <section className={`rounded-2xl p-4 text-center ${params.get('novo') ? 'bg-primary/10 ring-1 ring-primary/30' : 'bg-soft'}`}>
        {params.get('novo') && <p className="mb-2 font-bold">Grupo criado! 🎉 Agora convide a galera</p>}
        <p className="text-xs font-semibold text-muted">Código do grupo</p>
        <p className="my-1 font-display text-3xl font-semibold tracking-[0.25em]">{group.code}</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={share}><Share2 className="size-5" /> Convidar</Button>
          <Button variant="ghost" onClick={copy}><Copy className="size-5" /> Copiar link</Button>
        </div>
      </section>

      <section>
        <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Regras</h2>
        <ul className="space-y-1.5 rounded-2xl bg-soft p-4 text-sm">
          <li>📅 {group.ends_on ? periodLabel(group) : 'Sem data para acabar'}</li>
          <li>📸 Só vale treino <strong>com foto</strong></li>
          <li>🏅 <strong>{scoringLabel(group.scoring, group.min_minutes)}</strong></li>
          <li>🔒 O grupo só vê os treinos que você postar</li>
        </ul>
        {group.description && <p className="mt-2 px-1 text-sm text-muted">{group.description}</p>}
      </section>

      {/* Só a dona: regra de pontos (o placar recalcula na hora) */}
      {owner && (
        <section>
          <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Pontos</h2>
          <div className="space-y-2 rounded-2xl bg-soft p-3">
            <div className="flex gap-1 rounded-xl bg-surface p-1">
              {([['day', '1 por dia'], ['workout', '1 por treino']] as const).map(([k, l]) => (
                <button key={k} onClick={() => setScoring(k)} aria-pressed={group.scoring === k} className={`h-10 flex-1 rounded-lg text-sm font-semibold ${group.scoring === k ? 'bg-primary text-white' : 'text-muted'}`}>{l}</button>
              ))}
            </div>
          </div>
        </section>
      )}

      {owner && group.reports_count > 0 && <Reports group={group} onChanged={onChanged} />}

      <section>
        <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">Participantes ({group.board.length})</h2>
        <ul className="divide-y divide-line rounded-2xl bg-soft">
          {[...group.board].sort((a, b) => a.user.name.localeCompare(b.user.name)).map((r) => (
            <li key={r.user.id} className="flex items-center gap-3 px-4 py-2.5">
              <UserAvatar user={r.user} size={32} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                {r.user.name}
                {r.user.id === group.owner_id && <span className="ml-1.5 text-xs font-normal text-muted">· criou o grupo</span>}
              </span>
              {owner && r.user.id !== user?.id && (
                <button onClick={() => remove(r)} aria-label={`Remover ${r.user.name}`} className="flex size-8 items-center justify-center text-muted"><UserMinus className="size-4" /></button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <div className="space-y-1 pt-2">
        <button onClick={leave} className="flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-muted"><LogOut className="size-4" /> Sair do grupo</button>
        {owner && <button onClick={destroy} className="flex w-full items-center justify-center gap-2 py-2 text-sm font-semibold text-danger"><Trash2 className="size-4" /> Excluir grupo</button>}
      </div>
    </div>
  )
}

interface Report {
  id: number
  created_at: string
  reason: string | null
  kind: 'post' | 'comment'
  target_id: number
  author: { id: number; name: string; avatar_url: string | null }
  text: string
  photo_url: string | null
}

/** Denúncias em aberto (só a dona vê): remover o conteúdo ou ignorar */
function Reports({ group, onChanged }: { group: GroupDetail; onChanged: () => void }) {
  const toast = useToast()
  const [reports, setReports] = useState<Report[] | null>(null)
  const load = useCallback(() => api<{ reports: Report[] }>(`/groups/${group.id}/reports`).then((r) => setReports(r.reports)), [group.id])
  useEffect(() => {
    load()
  }, [load])

  const remove = async (r: Report) => {
    if (!(await ask({ title: r.kind === 'post' ? 'Remover este treino do grupo?' : 'Apagar este comentário?', text: 'Ele some do grupo para todos.', confirmLabel: 'Remover', danger: true }))) return
    await api(r.kind === 'post' ? `/group-posts/${r.target_id}` : `/group-comments/${r.target_id}`, { method: 'DELETE' })
    toast({ text: 'Removido ✓' })
    load()
    onChanged()
  }
  const dismiss = async (r: Report) => {
    await api(`/groups/${group.id}/reports/${r.id}/dismiss`, { method: 'POST' })
    load()
    onChanged()
  }

  return (
    <section>
      <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-bold tracking-wider text-coral uppercase"><Flag className="size-4" /> Denúncias ({reports?.length ?? group.reports_count})</h2>
      <ul className="space-y-2">
        {reports?.map((r) => (
          <li key={r.id} className="rounded-2xl border border-coral/40 bg-coral/5 p-3">
            <div className="flex items-start gap-3">
              {r.photo_url ? <img src={r.photo_url} alt="" className="size-14 shrink-0 rounded-xl object-cover" /> : <UserAvatar user={r.author} size={40} />}
              <div className="min-w-0 flex-1 text-sm">
                <p className="text-xs text-muted">{r.kind === 'post' ? 'Treino' : 'Comentário'} de <strong className="text-ink">{r.author.name}</strong> · {ago(r.created_at)}</p>
                <p className="mt-0.5 break-words">{r.text}</p>
                {r.reason && <p className="mt-1 text-xs text-muted">Motivo: {r.reason}</p>}
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => dismiss(r)} className="h-10 rounded-xl bg-surface text-sm font-semibold text-muted">Ignorar</button>
              <button onClick={() => remove(r)} className="h-10 rounded-xl bg-coral text-sm font-semibold text-white">Remover</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** "agora", "há 5 min", "há 3 h", "ontem", "12 nov" */
function ago(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'agora'
  if (min < 60) return `há ${min} min`
  if (min < 24 * 60) return `há ${Math.round(min / 60)} h`
  if (min < 48 * 60) return 'ontem'
  return new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')
}
