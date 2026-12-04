import { Check } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import type { ObjectiveChoice } from '../lib/objective'
import type { User } from '../lib/types'
import { Sheet } from './Sheet'
import { useToast } from './Toast'

export const OBJECTIVE_OPTIONS: { key: ObjectiveChoice; emoji: string; label: string; hint: string }[] = [
  { key: 'lose', emoji: '📉', label: 'Perder peso', hint: 'comer um pouco menos do que gasto' },
  { key: 'keep', emoji: '⚖️', label: 'Manter o peso', hint: 'comer perto do que gasto' },
  { key: 'gain', emoji: '📈', label: 'Ganhar peso', hint: 'comer um pouco mais do que gasto' },
  { key: 'none', emoji: '🗂️', label: 'Só quero me organizar', hint: 'sem objetivo de peso' },
]

/** Lista de objetivos (primeiro acesso e Ajustes) */
export function ObjectiveOptions({ value, onPick }: { value: ObjectiveChoice | null | undefined; onPick: (o: ObjectiveChoice) => void }) {
  return (
    <div className="space-y-2" role="radiogroup" aria-label="Seu objetivo">
      {OBJECTIVE_OPTIONS.map((o) => {
        const on = value === o.key
        return (
          <button key={o.label} type="button" role="radio" aria-checked={on} onClick={() => onPick(o.key)} className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors ${on ? 'border-primary bg-primary/10' : 'border-transparent bg-soft'}`}>
            <span className="text-2xl">{o.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{o.label}</span>
              <span className="block text-xs text-muted">{o.hint}</span>
            </span>
            {on && <Check className="size-5 shrink-0 text-link" strokeWidth={3} />}
          </button>
        )
      })}
    </div>
  )
}

/** Salva o objetivo na conta */
export function useSaveObjective() {
  const { setUser } = useAuth()
  const toast = useToast()
  return async (objective: ObjectiveChoice) => {
    try {
      const r = await api<{ user: User }>('/me/preferences', { method: 'PUT', body: { objective } })
      setUser(r.user)
      window.dispatchEvent(new Event('dt:changed'))
      return true
    } catch {
      toast({ text: 'Não foi possível salvar o objetivo.' })
      return false
    }
  }
}

/** Folha "Qual é o seu objetivo?" (Ajustes e o cartão "Seu rumo") */
export function ObjectiveSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const save = useSaveObjective()
  const [busy, setBusy] = useState(false)
  return (
    <Sheet open={open} onClose={onClose} title="Qual é o seu objetivo?">
      <p className="-mt-1 mb-3 text-sm text-muted">Ele decide as cores e as dicas: verde quando você vai na direção do que quer.</p>
      <ObjectiveOptions
        value={user?.objective ?? null}
        onPick={async (o) => {
          if (busy) return
          setBusy(true)
          if (await save(o)) onClose()
          setBusy(false)
        }}
      />
    </Sheet>
  )
}
