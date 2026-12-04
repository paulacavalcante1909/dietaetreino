import { motion } from 'framer-motion'
import { Pencil, Plus, X } from 'lucide-react'
import { plateKcal, plateMacros, plateName, plateQtyLabel, type PlateItem } from '../lib/plate'
import { fmt, fmtKcal } from './Ring'
import { Sheet } from './Sheet'
import { Button } from './ui'

/**
 * "Seu prato": tudo que vai ser registrado, numa folha própria (o teclado nunca fica por trás dela).
 * Tocar num item ajusta a quantidade; "Adicionar mais" volta para a busca já digitando.
 */
export function PlateSheet({ open, onClose, items, mealName, saveAsRecipe, onSaveAsRecipe, onEdit, onRemove, onClear, onAddMore, onRegister, registering }: {
  open: boolean
  onClose: () => void
  items: PlateItem[]
  mealName: string
  saveAsRecipe: boolean
  onSaveAsRecipe: (v: boolean) => void
  onEdit: (i: PlateItem) => void
  onRemove: (i: PlateItem) => void
  onClear: () => void
  onAddMore: () => void
  onRegister: () => void
  registering: boolean
}) {
  const total = items.reduce((a, i) => a + plateKcal(i), 0)
  const m = plateMacros(items)
  return (
    <Sheet open={open && items.length > 0} onClose={onClose} title={`Seu prato · ${mealName}`}>
      <div className="space-y-4">
        <div className="-mt-1 flex items-baseline justify-between gap-3">
          <p className="text-3xl font-extrabold">{fmtKcal(total)} <span className="text-base font-semibold text-muted">kcal</span></p>
          <p className="flex gap-2.5 text-xs font-medium text-muted"><span>C {fmt(m.carbs)}g</span><span>P {fmt(m.protein)}g</span><span>G {fmt(m.fat)}g</span></p>
        </div>

        <ul className="divide-y divide-line rounded-2xl bg-soft">
          {items.map((i) => (
            <li key={i.key} className="flex items-center pr-1">
              <button onClick={() => onEdit(i)} aria-label={`Ajustar ${plateName(i)}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 text-left active:opacity-70">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{plateName(i)}</span>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-sm text-link">{plateQtyLabel(i)} <Pencil className="size-3" /></span>
                </span>
                <span className="shrink-0 text-sm font-bold">{fmtKcal(plateKcal(i))} kcal</span>
              </button>
              <button onClick={() => onRemove(i)} aria-label={`Tirar ${plateName(i)} do prato`} className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface">
                <X className="size-5" />
              </button>
            </li>
          ))}
        </ul>

        <button onClick={onAddMore} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-sm font-bold text-link active:bg-soft">
          <Plus className="size-5" /> Adicionar mais alimentos
        </button>

        {/* Também guardar como refeição completa (o nome é pedido ao registrar) */}
        <button type="button" role="switch" aria-checked={saveAsRecipe} onClick={() => onSaveAsRecipe(!saveAsRecipe)} className="flex w-full items-center justify-between gap-4 px-1 text-left">
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Salvar como refeição completa</span>
            <span className="block text-xs text-muted">Repita tudo com um toque depois</span>
          </span>
          <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${saveAsRecipe ? 'bg-primary' : 'bg-line'}`}>
            <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 35 }} className={`absolute top-1 size-5 rounded-full bg-white shadow ${saveAsRecipe ? 'right-1' : 'left-1'}`} />
          </span>
        </button>

        {/* Sempre à vista, mesmo com o prato cheio */}
        <div className="sticky bottom-0 -mx-5 bg-surface px-5 pt-2">
          <Button onClick={onRegister} loading={registering}>Registrar refeição</Button>
        </div>
        <button onClick={onClear} className="w-full text-center text-sm font-semibold text-muted">Limpar prato</button>
      </div>
    </Sheet>
  )
}
