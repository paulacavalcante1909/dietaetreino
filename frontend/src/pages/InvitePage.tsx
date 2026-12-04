import { Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useToast } from '../components/Toast'
import { Button, Logo, Spinner } from '../components/ui'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { modulesOf } from '../lib/modules'
import type { User } from '../lib/types'
import { PENDING_INVITE, periodLabel, scoringLabel } from '../lib/groups'

interface Preview {
  id: number
  name: string
  emoji: string
  description: string | null
  code: string
  min_minutes: number
  scoring: 'day' | 'workout'
  starts_on: string
  ends_on: string | null
  members_count: number
  owner: string
  is_member: boolean
}

/** Convite /g/CODIGO: mostra o grupo e "Participar". Sem login: guarda o convite e volta depois do cadastro. */
export function InvitePage() {
  const { code = '' } = useParams()
  const { user, loading, setUser } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [group, setGroup] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    if (!user) return
    localStorage.removeItem(PENDING_INVITE)
    api<{ group: Preview }>(`/groups/invite/${code}`)
      .then((r) => (r.group.is_member ? navigate(`/grupos/${r.group.id}`, { replace: true }) : setGroup(r.group)))
      .catch(() => setError('Convite não encontrado. Confira o link com quem te convidou.'))
  }, [user, code, navigate])

  if (loading) return <Spinner />

  // Sem conta/login: guarda o convite (volta para cá depois de entrar)
  if (!user) {
    localStorage.setItem(PENDING_INVITE, code)
    return (
      <div className="safe-top mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
        <Logo size={64} />
        <h1 className="text-2xl font-bold">Você foi convidada para um grupo de treino 💪</h1>
        <p className="text-muted">Crie sua conta (é grátis) ou entre para participar.</p>
        <div className="w-full space-y-2">
          <Link to="/cadastro" className="flex h-12 w-full items-center justify-center rounded-2xl bg-primary font-semibold text-white">Criar conta</Link>
          <Link to="/entrar" className="flex h-12 w-full items-center justify-center rounded-2xl bg-soft font-semibold text-link">Já tenho conta</Link>
        </div>
      </div>
    )
  }

  if (error) return <div className="p-8 text-center text-muted">{error}</div>
  if (!group) return <Spinner />

  const join = async () => {
    setJoining(true)
    try {
      await api('/groups/join', { method: 'POST', body: { code: group.code } })
      // Quem não usava Grupos passa a ver a aba (o servidor liga o módulo)
      if (!modulesOf(user).includes('groups')) await api<{ user: User }>('/me').then((r) => setUser(r.user)).catch(() => {})
      toast({ text: `Você entrou em ${group.name} ${group.emoji}` })
      navigate(`/grupos/${group.id}`, { replace: true })
    } catch (e) {
      toast({ text: (e as ApiError).message })
      setJoining(false)
    }
  }

  return (
    <div className="safe-top mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 px-6 text-center">
      <span className="flex size-20 items-center justify-center rounded-3xl bg-soft text-5xl">{group.emoji}</span>
      <div>
        <p className="text-sm text-muted">{group.owner} te convidou para</p>
        <h1 className="text-2xl font-bold">{group.name}</h1>
      </div>
      {group.description && <p className="text-muted">{group.description}</p>}
      <ul className="w-full space-y-1.5 rounded-2xl bg-soft p-4 text-left text-sm">
        <li className="flex items-center gap-2"><Users className="size-4 text-link" /> {group.members_count} {group.members_count === 1 ? 'participante' : 'participantes'}</li>
        <li>📅 {periodLabel(group)}</li>
        <li>📸 Vale treino com foto · 🏅 {scoringLabel(group.scoring, group.min_minutes)}</li>
        <li>🔒 O grupo só vê os treinos que você postar</li>
      </ul>
      <Button onClick={join} loading={joining}>Participar</Button>
      <Link to="/" className="text-sm font-semibold text-muted">Agora não</Link>
    </div>
  )
}
