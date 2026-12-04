import { Camera, ChevronRight, LayoutList, PencilLine, Sparkles, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAiStatus } from '../lib/ai'
import { Sheet } from './Sheet'

/** As três formas de montar a ficha, iguais em todo lugar (a foto some se a IA não estiver ligada no servidor) */
export function WorkoutOptions({ onPick }: { onPick?: () => void }) {
  const ai = useAiStatus()
  const options: { to: string; icon: LucideIcon; label: string; ai?: boolean }[] = [
    ...(ai?.available ? [{ to: '/treinos/importar', icon: Camera, label: 'Importar por foto', ai: true }] : []),
    { to: '/treinos/fichas-prontas', icon: LayoutList, label: 'Usar uma ficha pronta' },
    { to: '/treinos/novo', icon: PencilLine, label: 'Montar do zero' },
  ]
  return (
    <div className="space-y-2">
      {options.map(({ to, icon: Icon, label, ai: withAi }) => (
        <Link key={to} to={to} onClick={onPick} className="flex items-center gap-3 rounded-2xl bg-soft p-3 text-left active:scale-[0.98]">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-link"><Icon className="size-6" /></span>
          <span className="flex min-w-0 flex-1 items-center gap-1.5 font-bold">{label}{withAi && <Sparkles className="size-4 text-link" aria-label="com IA" />}</span>
          <ChevronRight className="size-5 shrink-0 text-muted" />
        </Link>
      ))}
    </div>
  )
}

/** Folha "Montar minha ficha" (abre de qualquer tela com `openNewWorkout`) */
export function NewWorkoutSheet({ open, onClose, title }: { open: boolean; onClose: () => void; title: string }) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <WorkoutOptions onPick={onClose} />
    </Sheet>
  )
}
