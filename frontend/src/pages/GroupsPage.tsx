import { AnimatePresence } from 'framer-motion'
import { ChevronRight, KeyRound, Plus, Trophy } from 'lucide-react'
import { openTrain } from '../components/Layout'
import { StoryViewer } from '../components/StoryViewer'
import { UserAvatar } from '../components/UserAvatar'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { Alert, Button, EmptyState, Field } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { isoDate } from '../lib/date'
import { periodLabel, type GroupDetail, type GroupSummary, type Story } from '../lib/groups'

const EMOJIS = ['💪', '🔥', '🏆', '🏃', '🚴', '🧘', '⚡', '🐀', '🦁', '🌸']

/** Aba Grupos: meus grupos, criar e entrar com código. */
export function GroupsPage() {
  const navigate = useNavigate()
  const [groups, setGroups] = useState<GroupSummary[] | null>(null)
  const [stories, setStories] = useState<Story[] | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    api<{ groups: GroupSummary[] }>('/groups').then((r) => setGroups(r.groups)).catch(() => setGroups([]))
    api<{ stories: Story[] }>('/stories').then((r) => setStories(r.stories)).catch(() => setStories([]))
  }, [])

  const updateStory = (s: Story) => setStories((l) => l?.map((x) => (x.session_id === s.session_id ? s : x)) ?? null)
  const mine = stories?.find((s) => s.is_me)

  const active = groups?.filter((g) => g.active) ?? []
  const ended = groups?.filter((g) => !g.active) ?? []

  return (
    <div className="safe-top space-y-5 px-5 pt-6 pb-6">
      {/* Título com as ações pequenas ao lado (como o atalho de Progresso na tela inicial) */}
      <header className="flex items-center gap-2">
        <h1 className="flex-1 text-2xl font-bold">Grupos</h1>
        <button onClick={() => setJoining(true)} aria-label="Entrar em um grupo com código" title="Entrar com código" className="flex size-11 items-center justify-center rounded-full bg-soft text-link active:scale-90">
          <KeyRound className="size-5" />
        </button>
        <button onClick={() => setCreating(true)} aria-label="Criar grupo" title="Criar grupo" className="flex size-11 items-center justify-center rounded-full bg-primary text-white active:scale-90">
          <Plus className="size-5" />
        </button>
      </header>

      {!groups && <div className="h-28 animate-pulse rounded-2xl bg-soft" />}
      {groups?.length === 0 && (
        <EmptyState title="Treinar junto motiva mais" text="Crie um desafio com amigas e amigos: cada treino registrado com foto vale ponto, e o placar mostra quem está treinando mais.">
          <div className="grid w-full grid-cols-2 gap-2">
            <Button onClick={() => setCreating(true)}>
              <Plus className="size-5" /> Criar grupo
            </Button>
            <Button variant="ghost" onClick={() => setJoining(true)}>
              <KeyRound className="size-5" /> Entrar
            </Button>
          </div>
        </EmptyState>
      )}

      {/* Stories: o treino mais recente de cada pessoa dos meus grupos */}
      {groups && groups.length > 0 && (
        <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none]">
          {!mine && (
            <button onClick={openTrain} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <span className="relative flex size-16 items-center justify-center rounded-full bg-soft text-link">
                <Plus className="size-7" />
              </span>
              <span className="w-full truncate text-center text-xs">Seu treino</span>
            </button>
          )}
          {stories?.map((st, i) => (
            <button key={st.session_id} onClick={() => setViewing(i)} className="flex w-16 shrink-0 flex-col items-center gap-1">
              <span className={`rounded-full p-[3px] ${st.seen ? 'bg-line' : 'bg-gradient-to-tr from-amber-400 via-primary to-orchid'}`}>
                <span className="block rounded-full bg-bg p-[2px]">
                  <UserAvatar user={st.user} size={56} />
                </span>
              </span>
              <span className={`w-full truncate text-center text-xs ${st.seen ? 'text-muted' : 'font-semibold'}`}>{st.is_me ? 'Seu treino' : st.user.name.split(' ')[0]}</span>
            </button>
          ))}
          {stories?.length === 0 && <p className="self-center text-xs text-muted">Os treinos compartilhados aparecem aqui como stories.</p>}
        </div>
      )}

      {active.length > 0 && <GroupList title="Placares" groups={active} onOpen={(id) => navigate(`/grupos/${id}`)} />}
      {ended.length > 0 && <GroupList title="Encerrados" groups={ended} onOpen={(id) => navigate(`/grupos/${id}`)} />}

      <AnimatePresence>
        {viewing !== null && stories && <StoryViewer stories={stories} start={viewing} onClose={() => setViewing(null)} onChange={updateStory} />}
      </AnimatePresence>

      <CreateGroupSheet open={creating} onClose={() => setCreating(false)} onCreated={(g) => navigate(`/grupos/${g.id}?aba=sobre&novo=1`)} />
      <JoinSheet open={joining} onClose={() => setJoining(false)} onJoined={(g) => navigate(`/grupos/${g.id}`)} />
    </div>
  )
}

const MEDAL = ['🥇', '🥈', '🥉']

function GroupList({ title, groups, onOpen }: { title: string; groups: GroupSummary[]; onOpen: (id: number) => void }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">{title}</h2>
      <ul className="space-y-3">
        {groups.map((g) => (
          <li key={g.id}>
            <button onClick={() => onOpen(g.id)} className="w-full rounded-[var(--radius-card)] bg-surface p-4 text-left shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
              <div className="flex items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-soft text-2xl">{g.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{g.name}</span>
                  <span className="block truncate text-xs text-muted">{periodLabel(g)} · {g.members_count} {g.members_count === 1 ? 'pessoa' : 'pessoas'}</span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" />
              </div>
              <DaysBar group={g} />
              {g.top.length > 0 ? (
                <div className="mt-3 flex items-end gap-3">
                  {g.top.map((r) => (
                    <span key={r.user.id} className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="relative shrink-0">
                        <UserAvatar user={r.user} size={32} />
                        <span className="absolute -right-1 -bottom-1 text-sm">{MEDAL[r.position - 1]}</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-semibold">{r.user.name.split(' ')[0]}</span>
                        <span className="block text-xs text-muted">{r.points} pts</span>
                      </span>
                    </span>
                  ))}
                  {g.top.length < 3 && Array.from({ length: 3 - g.top.length }).map((_, i) => <span key={i} className="flex-1" />)}
                </div>
              ) : (
                <p className="mt-3 text-xs text-muted">Ninguém pontuou ainda. Seja a primeira pessoa! 💪</p>
              )}
              <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-soft px-3 py-2 text-xs font-semibold text-link">
                <Trophy className="size-3.5" /> {g.my_position ? `Você está em ${g.my_position}º · ${g.my_points} ${g.my_points === 1 ? 'ponto' : 'pontos'}` : 'Você ainda não pontuou'}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Barra fina de dias do desafio (grupo sem fim: o mês) */
function DaysBar({ group }: { group: GroupSummary }) {
  const day = (d: string) => new Date(`${d}T12:00`).getTime()
  const now = new Date()
  now.setHours(12, 0, 0, 0)
  const start = group.ends_on ? day(group.starts_on) : Math.max(day(group.starts_on), new Date(now.getFullYear(), now.getMonth(), 1, 12).getTime())
  const end = group.ends_on ? day(group.ends_on) : new Date(now.getFullYear(), now.getMonth() + 1, 0, 12).getTime()
  const total = Math.round((end - start) / 864e5) + 1
  const cur = Math.min(total, Math.max(0, Math.round((now.getTime() - start) / 864e5) + 1))
  const left = Math.max(0, Math.round((end - now.getTime()) / 864e5))
  return (
    <div className="mt-3">
      <div className="h-1.5 overflow-hidden rounded-full bg-soft">
        <div className="h-full rounded-full bg-gradient-to-r from-orchid to-primary" style={{ width: `${(cur / total) * 100}%` }} />
      </div>
      <p className="mt-1 text-right text-[11px] text-muted">{cur > 0 ? `dia ${cur} de ${total} · ${left === 0 ? 'último dia' : `faltam ${left}`}` : 'ainda não começou'}</p>
    </div>
  )
}

/** Criar grupo: nome, emoji, período e regra de minutos (foto é sempre obrigatória; 1 ponto por dia) */
function CreateGroupSheet({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (g: GroupDetail) => void }) {
  const today = isoDate()
  const monthEnd = (() => {
    const d = new Date()
    return isoDate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
  })()
  const plus = (days: number) => isoDate(new Date(Date.now() + days * 864e5))
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('💪')
  const [period, setPeriod] = useState<'month' | '30' | 'none' | 'custom'>('month')
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(monthEnd)
  const [minMinutes, setMinMinutes] = useState(0)
  const [scoring, setScoring] = useState<'day' | 'workout'>('day')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)

  const range = period === 'month' ? [today, monthEnd] : period === '30' ? [today, plus(29)] : period === 'none' ? [today, null] : [start, end]

  const create = async () => {
    setSaving(true)
    setError(null)
    try {
      const r = await api<{ group: GroupDetail }>('/groups', { method: 'POST', body: { name: name.trim(), emoji, starts_on: range[0], ends_on: range[1], min_minutes: minMinutes, scoring } })
      onClose()
      onCreated(r.group)
    } catch (e) {
      setError(e as ApiError)
    } finally {
      setSaving(false)
    }
  }

  const chip = (on: boolean) => `h-9 rounded-xl px-3 text-sm font-semibold transition-colors ${on ? 'bg-primary text-white' : 'bg-soft text-muted'}`

  return (
    <Sheet open={open} onClose={onClose} title="Criar grupo">
      <div className="space-y-4">
        {error && <Alert>{error.field('name') ?? error.field('ends_on') ?? error.message}</Alert>}
        <Field label="Nome do grupo" name="group_name" maxLength={60} placeholder="ex.: Desafio de dezembro" value={name} onChange={(e) => setName(e.target.value)} />
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Ícone</p>
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((e) => (
              <button key={e} onClick={() => setEmoji(e)} aria-pressed={emoji === e} className={`flex size-10 items-center justify-center rounded-xl text-xl ${emoji === e ? 'bg-primary/20 ring-2 ring-primary' : 'bg-soft'}`}>{e}</button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Duração do desafio</p>
          <div className="flex flex-wrap gap-1.5">
            <button className={chip(period === 'month')} onClick={() => setPeriod('month')}>Até o fim do mês</button>
            <button className={chip(period === '30')} onClick={() => setPeriod('30')}>30 dias</button>
            <button className={chip(period === 'none')} onClick={() => setPeriod('none')}>Sem fim</button>
            <button className={chip(period === 'custom')} onClick={() => setPeriod('custom')}>Escolher datas</button>
          </div>
          {period === 'custom' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label="Começa" name="starts_on" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
              <Field label="Termina" name="ends_on" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
            </div>
          )}
          {period === 'none' && <p className="mt-1.5 text-xs text-muted">O placar mostra o mês atual e o geral.</p>}
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Como pontua</p>
          <div className="flex gap-1 rounded-xl bg-soft p-1">
            {([['day', '1 ponto por dia'], ['workout', 'Cada treino conta']] as const).map(([k, l]) => (
              <button key={k} onClick={() => setScoring(k)} className={`h-9 flex-1 rounded-lg text-sm font-semibold ${scoring === k ? 'bg-primary text-white' : 'text-muted'}`}>{l}</button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted">{scoring === 'day' ? 'Vários treinos no mesmo dia valem 1 ponto.' : 'Musculação de manhã + corrida à noite = 2 pontos.'} Dá para mudar depois.</p>
        </div>
        <div>
          <p className="mb-1.5 text-sm font-medium text-muted">Treino conta a partir de</p>
          <div className="flex gap-1 rounded-xl bg-soft p-1">
            {[0, 20, 30, 45].map((m) => (
              <button key={m} onClick={() => setMinMinutes(m)} className={`h-9 flex-1 rounded-lg text-sm font-semibold ${minMinutes === m ? 'bg-primary text-white' : 'text-muted'}`}>{m === 0 ? 'Qualquer' : `${m} min`}</button>
            ))}
          </div>
        </div>
        <p className="rounded-2xl bg-soft p-3 text-xs text-muted">Só vale treino compartilhado <strong className="text-ink">com foto</strong>. Só os treinos aparecem no grupo: alimentação, peso e jejum nunca.</p>
        <Button onClick={create} loading={saving} disabled={!name.trim()}>Criar e convidar</Button>
      </div>
    </Sheet>
  )
}

function JoinSheet({ open, onClose, onJoined }: { open: boolean; onClose: () => void; onJoined: (g: GroupDetail) => void }) {
  const toast = useToast()
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<ApiError | null>(null)
  const join = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await api<{ group: GroupDetail }>('/groups/join', { method: 'POST', body: { code } })
      toast({ text: `Você entrou em ${r.group.name} ${r.group.emoji}` })
      onClose()
      onJoined(r.group)
    } catch (e) {
      setError(e as ApiError)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open={open} onClose={onClose} title="Entrar em um grupo">
      <div className="space-y-4">
        {error && <Alert>{error.field('code') ?? error.message}</Alert>}
        <Field
          label="Código do grupo"
          name="group_code"
          placeholder="ex.: K7P2QX"
          autoCapitalize="characters"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
          className="[&_input]:text-center [&_input]:font-display [&_input]:text-2xl [&_input]:tracking-[0.3em]"
        />
        <Button onClick={join} loading={busy} disabled={code.length !== 6}>Entrar no grupo</Button>
      </div>
    </Sheet>
  )
}
