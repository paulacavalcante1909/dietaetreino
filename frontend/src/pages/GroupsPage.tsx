import { ChevronRight, KeyRound, Plus, Trophy, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Sheet } from '../components/Sheet'
import { useToast } from '../components/Toast'
import { Alert, Button, EmptyState, Field } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { isoDate } from '../lib/date'
import { periodLabel, type GroupDetail, type GroupSummary } from '../lib/groups'

const EMOJIS = ['💪', '🔥', '🏆', '🏃', '🚴', '🧘', '⚡', '🐀', '🦁', '🌸']

/** Aba Grupos: meus grupos, criar e entrar com código. */
export function GroupsPage() {
  const navigate = useNavigate()
  const [groups, setGroups] = useState<GroupSummary[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    api<{ groups: GroupSummary[] }>('/groups').then((r) => setGroups(r.groups)).catch(() => setGroups([]))
  }, [])

  const active = groups?.filter((g) => g.active) ?? []
  const ended = groups?.filter((g) => !g.active) ?? []

  return (
    <div className="safe-top space-y-5 px-5 pt-6 pb-6">
      <h1 className="text-2xl font-bold">Grupos</h1>

      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-5" /> Criar grupo
        </Button>
        <Button variant="ghost" onClick={() => setJoining(true)}>
          <KeyRound className="size-5" /> Entrar
        </Button>
      </div>

      {!groups && <div className="h-28 animate-pulse rounded-2xl bg-soft" />}
      {groups?.length === 0 && (
        <EmptyState title="Treinar junto motiva mais" text="Crie um desafio com amigas e amigos: cada treino registrado com foto vale ponto, e o placar mostra quem está treinando mais." />
      )}

      {active.length > 0 && <GroupList title="Ativos" groups={active} onOpen={(id) => navigate(`/grupos/${id}`)} />}
      {ended.length > 0 && <GroupList title="Encerrados" groups={ended} onOpen={(id) => navigate(`/grupos/${id}`)} />}

      <CreateGroupSheet open={creating} onClose={() => setCreating(false)} onCreated={(g) => navigate(`/grupos/${g.id}?aba=sobre&novo=1`)} />
      <JoinSheet open={joining} onClose={() => setJoining(false)} onJoined={(g) => navigate(`/grupos/${g.id}`)} />
    </div>
  )
}

function GroupList({ title, groups, onOpen }: { title: string; groups: GroupSummary[]; onOpen: (id: number) => void }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-xs font-bold tracking-wider text-muted uppercase">{title}</h2>
      <ul className="space-y-2">
        {groups.map((g) => (
          <li key={g.id}>
            <button onClick={() => onOpen(g.id)} className="flex w-full items-center gap-3 rounded-[var(--radius-card)] bg-surface p-3 text-left shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-soft text-2xl">{g.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{g.name}</span>
                <span className="block truncate text-xs text-muted">{periodLabel(g)}</span>
                <span className="mt-1 flex items-center gap-3 text-xs font-semibold">
                  <span className="flex items-center gap-1 text-link"><Trophy className="size-3.5" /> {g.my_position ? `${g.my_position}º lugar · ${g.my_points} ${g.my_points === 1 ? 'ponto' : 'pontos'}` : 'Ainda sem pontos'}</span>
                  <span className="flex items-center gap-1 text-muted"><Users className="size-3.5" /> {g.members_count}</span>
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
    </section>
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
