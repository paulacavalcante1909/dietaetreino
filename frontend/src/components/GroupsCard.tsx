import { ChevronRight, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import type { GroupSummary } from '../lib/groups'

/** Tela inicial: minha posição no grupo ativo (o primeiro). Some sem grupos. */
export function GroupsCard() {
  const [groups, setGroups] = useState<GroupSummary[] | null>(null)
  useEffect(() => {
    const load = () => api<{ groups: GroupSummary[] }>('/groups').then((r) => setGroups(r.groups.filter((g) => g.active))).catch(() => {})
    load()
    window.addEventListener('dt:changed', load)
    return () => window.removeEventListener('dt:changed', load)
  }, [])
  const g = groups?.[0]
  if (!g) return null
  return (
    <Link to={`/grupos/${g.id}`} className="flex items-center gap-3 rounded-[var(--radius-card)] bg-surface p-4 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] active:scale-[0.99]">
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-soft text-2xl">{g.emoji}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-muted">{g.name}{groups.length > 1 ? ` · +${groups.length - 1} ${groups.length === 2 ? 'grupo' : 'grupos'}` : ''}</span>
        <span className="flex items-center gap-1.5 font-display text-lg font-semibold">
          <Trophy className="size-4 text-link" /> {g.my_position ? `${g.my_position}º lugar` : 'Sem pontos ainda'}
        </span>
        <span className="block truncate text-xs text-muted">{g.my_points} {g.my_points === 1 ? 'ponto' : 'pontos'}{g.leader && g.leader.position !== g.my_position ? ` · líder: ${g.leader.user.name.split(' ')[0]} (${g.leader.points})` : ''}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </Link>
  )
}
