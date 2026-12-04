import { CheckCheck, ChevronRight, Repeat, type LucideIcon } from 'lucide-react'
import { REST_OPTIONS, type RunItem } from '../lib/run'
import { isTimed, prescription } from '../lib/workout'
import { Sheet } from './Sheet'

const restLabel = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)

/** Ajustes do exercício em execução (só hoje): séries, descanso e encerrar antes. */
export function ExerciseMenu({ item, restSeconds, onRest, onSets, onEnd, onClose }: {
  item: RunItem | null
  restSeconds: number
  onRest: (s: number) => void
  onSets: () => void
  onEnd: () => void
  onClose: () => void
}) {
  const run = (fn: () => void) => () => {
    fn()
    onClose()
  }
  const partial = !!item && !item.done && item.setsDone > 0 && !isTimed(item)
  return (
    <Sheet open={!!item} onClose={onClose} title={item?.exercise.name}>
      {item && (
        <div className="space-y-4">
          <div className="divide-y divide-line rounded-2xl bg-soft">
            <Row icon={Repeat} label={isTimed(item) ? 'Tempo' : 'Séries e repetições'} value={prescription(item)} onClick={run(onSets)} />
            {partial && <Row icon={CheckCheck} label="Encerrar aqui" value={`${item.setsDone} de ${item.sets}`} onClick={run(onEnd)} />}
          </div>
          {!isTimed(item) && (
            <div>
              <p className="mb-2 text-sm font-medium text-muted">Descanso</p>
              <div className="grid grid-cols-5 gap-1 rounded-2xl bg-soft p-1" role="radiogroup" aria-label="Descanso entre séries">
                {REST_OPTIONS.map((s) => (
                  <button key={s} role="radio" aria-checked={restSeconds === s} onClick={() => onRest(s)} className={`h-11 rounded-xl text-sm font-semibold ${restSeconds === s ? 'bg-primary text-white' : 'text-muted'}`}>{restLabel(s)}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
  )
}

function Row({ icon: Icon, label, value, onClick }: { icon: LucideIcon; label: string; value?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left font-semibold active:opacity-60">
      <Icon className="size-5 shrink-0 text-link" />
      <span className="flex-1">{label}</span>
      {value && <span className="text-sm font-normal text-muted">{value}</span>}
      <ChevronRight className="size-5 shrink-0 text-muted" />
    </button>
  )
}
