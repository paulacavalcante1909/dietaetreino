import { ChevronRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAiStatus } from '../lib/ai'

/** Atalho "Recebi um treino": some se a IA não estiver ligada no servidor */
export function ImportWorkoutButton() {
  const ai = useAiStatus()
  if (!ai?.available) return null
  return (
    <Link to="/treinos/importar" className="flex w-full items-center gap-3 rounded-2xl bg-primary/10 p-3 text-left ring-1 ring-primary/25 active:scale-[0.99]">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary text-white"><Sparkles className="size-5" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">Recebi um treino</span>
        <span className="block text-xs text-muted">Foto, PDF ou texto: a IA monta sua ficha</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </Link>
  )
}
