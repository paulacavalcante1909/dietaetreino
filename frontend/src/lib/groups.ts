/** Grupos (parte social): desafios com placar por treinos registrados. */
export interface BoardRow {
  position: number
  points: number
  user: { id: number; name: string; avatar_url: string | null }
}

export interface GroupSummary {
  id: number
  name: string
  emoji: string
  code: string
  starts_on: string
  ends_on: string | null
  active: boolean
  members_count: number
  my_position: number | null
  my_points: number
  leader: BoardRow | null
  top: BoardRow[]
}

/** Story: o treino compartilhado mais recente de uma pessoa dos meus grupos */
export interface Story {
  session_id: number
  post_id: number
  posted_at: string
  is_me: boolean
  seen: boolean
  user: { id: number; name: string; avatar_url: string | null }
  workout: { name: string; duration_seconds: number; kcal: number; km: number }
  photo_url: string | null
  groups: { id: number; name: string; emoji: string }[]
  reactions: { emoji: string; count: number; mine: boolean }[]
  views: number | null
}

export interface GroupDetail {
  id: number
  name: string
  emoji: string
  description: string | null
  code: string
  min_minutes: number
  scoring: 'day' | 'workout'
  reports_count: number
  owner_id: number
  starts_on: string
  ends_on: string | null
  active: boolean
  role: 'owner' | 'member' | null
  period: 'all' | 'month'
  board: BoardRow[]
  me: (BoardRow & { gap: number | null }) | null
}

export interface GroupPostData {
  id: number
  created_at: string
  user: { id: number; name: string; avatar_url: string | null }
  workout: { name: string; date: string; duration_seconds: number; kcal: number; km: number; exercises: string[] }
  photo_url: string | null
  note: string | null
  reactions: { emoji: string; count: number; mine: boolean }[]
  comments_count: number
  can_delete: boolean
}

/** Abre a folha "Compartilhar nos grupos" para um treino salvo (de qualquer tela) */
export const shareToGroups = (sessionId: number, manual = false) => window.dispatchEvent(new CustomEvent('dt:share-groups', { detail: { sessionId, manual } }))

/** "até 30 nov" / "sem fim" */
export function periodLabel(g: { starts_on: string; ends_on: string | null }) {
  const f = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')
  return g.ends_on ? `${f(g.starts_on)} – ${f(g.ends_on)}` : 'sem data para acabar · placar do mês'
}

/** Texto da regra de pontos */
export const scoringLabel = (s: 'day' | 'workout', minMinutes = 0) =>
  `${s === 'workout' ? 'Cada treino vale 1 ponto' : '1 ponto por dia com treino'}${minMinutes ? ` (a partir de ${minMinutes} min)` : ''}`

export const inviteLink = (code: string) => `${window.location.origin}/g/${code}`

/** Convite aberto sem login: guardado até a pessoa entrar */
export const PENDING_INVITE = 'dt_invite'
