import { Bell, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { enablePush, pushState } from '../lib/push'
import { useModules } from '../lib/modules'
import type { DayData } from '../lib/types'
import { useToast } from './Toast'
import { Button, Card } from './ui'

const KEY = 'dt_reminders_prompt'

/**
 * Convite para os lembretes, no contexto: só depois de ter registrado alguma refeição (ou treino, sem Alimentação),
 * só se o aparelho ainda não recebe e se a pessoa não dispensou. Não aparece no primeiro acesso.
 */
export function RemindersPrompt({ day }: { day: DayData }) {
  const toast = useToast()
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const { has } = useModules()
  const food = has('food')
  const logged = food ? day.meals.some((m) => m.entries.length > 0) : day.trainings.length > 0

  useEffect(() => {
    if (!logged || localStorage.getItem(KEY)) return
    pushState().then((s) => setShow(s === 'off'))
  }, [logged])

  if (!show) return null

  const dismiss = () => {
    localStorage.setItem(KEY, 'dismissed')
    setShow(false)
  }

  const enable = async () => {
    setBusy(true)
    try {
      const r = await api<{ public_key: string | null }>('/notifications/settings')
      if (!r.public_key) throw new Error()
      const state = await enablePush(r.public_key)
      localStorage.setItem(KEY, state)
      setShow(false)
      toast({ text: state === 'on' ? food ? 'Pronto! Você recebe um aviso antes das refeições 🔔' : 'Pronto! Lembretes ativados 🔔' : 'Tudo bem. Dá para ativar depois em Ajustes → Lembretes.' })
    } catch {
      toast({ text: 'Não foi possível ativar agora. Tente em Ajustes → Lembretes.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="!p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-link"><Bell className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{food ? 'Quer um lembrete antes das refeições?' : 'Quer um lembrete na hora do treino?'}</p>
          <p className="text-sm text-muted">{food ? (has('workouts') ? 'Também de água e treino.' : 'Também de água.') : 'Escolha o horário em Ajustes → Lembretes.'} Só chega se você ainda não registrou.</p>
        </div>
        <button onClick={dismiss} aria-label="Agora não" className="-mt-1 -mr-1 flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:bg-soft">
          <X className="size-5" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="ghost" onClick={dismiss}>Agora não</Button>
        <Button onClick={enable} loading={busy}>Ativar</Button>
      </div>
    </Card>
  )
}
