import { Check } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { useAuth } from '../lib/auth'
import { MODULES, modulesOf, toggleModule, type Module } from '../lib/modules'
import type { User } from '../lib/types'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { Button } from './ui'

/** Lista das partes do app para marcar (primeiro acesso e Ajustes) */
export function ModuleOptions({ value, onChange }: { value: Module[]; onChange: (m: Module[]) => void }) {
  return (
    <div className="space-y-2" role="group" aria-label="O que você quer usar">
      {MODULES.map((m) => {
        const on = value.includes(m.key)
        return (
          <button key={m.key} type="button" role="checkbox" aria-checked={on} onClick={() => onChange(toggleModule(value, m.key))} className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition-colors ${on ? 'border-primary bg-primary/10' : 'border-transparent bg-soft'}`}>
            <span className="text-2xl">{m.emoji}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{m.label}</span>
              <span className="block text-xs text-muted">{m.hint}</span>
            </span>
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-lg border-2 ${on ? 'border-primary bg-primary text-white' : 'border-line'}`}>{on && <Check className="size-4" strokeWidth={3.5} />}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Salva os módulos na conta (vale em todos os aparelhos). Devolve se deu certo. */
export function useSaveModules() {
  const { setUser } = useAuth()
  const toast = useToast()
  return async (modules: Module[]) => {
    try {
      const r = await api<{ user: User }>('/me/preferences', { method: 'PUT', body: { modules } })
      setUser(r.user)
      return true
    } catch (e) {
      toast({ text: (e as ApiError).message })
      return false
    }
  }
}

/** Ajustes → "O que você usa no app" */
export function ModulesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth()
  const save = useSaveModules()
  const toast = useToast()
  const [value, setValue] = useState<Module[]>(() => modulesOf(user))
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) setValue(modulesOf(user))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  return (
    <Sheet open={open} onClose={onClose} title="O que você usa no app">
      <p className="-mt-1 mb-3 text-sm text-muted">A tela inicial, a barra e os lembretes se montam com o que estiver marcado. Desmarcar só esconde: nada é apagado.</p>
      <ModuleOptions value={value} onChange={setValue} />
      <div className="mt-4">
        <Button
          loading={busy}
          disabled={value.length === 0}
          onClick={async () => {
            setBusy(true)
            if (await save(value)) {
              toast({ text: 'App atualizado do seu jeito ✓' })
              onClose()
            }
            setBusy(false)
          }}
        >
          {value.length === 0 ? 'Marque pelo menos um' : 'Salvar'}
        </Button>
      </div>
    </Sheet>
  )
}
