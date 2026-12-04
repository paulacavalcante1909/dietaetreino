import { Plus } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import { QuantityPicker, type QtyValue } from './QuantityPicker'
import { IngredientList, IngredientPicker, ItemSheet, sumItems } from './RecipeIngredients'
import { Sheet } from './Sheet'
import { Alert, Button } from './ui'
import { api, ApiError } from '../lib/api'
import { num } from '../lib/nutrition'
import type { FoodLite, RecipeDetail, RecipeItem, RecipeSummary } from '../lib/types'

export interface RecipeAdjustment {
  food_id: number
  portion_id: number | null
  quantity: number
}

interface Props {
  recipe: RecipeSummary | null
  onClose: () => void
  /** items = ingredientes ajustados só para este registro (null = receita como está). */
  onConfirm: (servings: number, items: RecipeAdjustment[] | null) => Promise<void>
  /** Registrar na hora (o \"Outro\" guarda no prato e continua escolhendo) */
  onRegister?: (servings: number, items: RecipeAdjustment[] | null) => Promise<void>
  onEdit: (id: number) => void
  /** Texto do botão (padrão "Adicionar") */
  confirmLabel?: string
  /** Porções já escolhidas (ajustar um item do prato) */
  initialServings?: number | null
}

/**
 * Adicionar refeição completa ao dia: escolhe porções e, se quiser, ajusta os ingredientes
 * só para este registro (a refeição completa original não muda).
 */
export function RecipeSheet({ recipe, onClose, onConfirm, onRegister, onEdit, confirmLabel = 'Adicionar', initialServings }: Props) {
  const [detail, setDetail] = useState<RecipeDetail | null>(null)
  const [items, setItems] = useState<RecipeItem[]>([])
  const [adjusting, setAdjusting] = useState(false)
  const [changed, setChanged] = useState(false)
  const [editIndex, setEditIndex] = useState<number | null>(null)
  const [picking, setPicking] = useState(false)
  const [value, setValue] = useState<QtyValue>({ quantity: '1', portionId: -1 })
  const [error, setError] = useState<ApiError | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setValue({ quantity: String(initialServings ?? 1).replace('.', ','), portionId: -1 })
    setError(null)
    setAdjusting(false)
    setChanged(false)
    setDetail(null)
    if (!recipe) return
    api<{ recipe: RecipeDetail }>(`/recipes/${recipe.id}`).then((r) => {
      setDetail(r.recipe)
      setItems(r.recipe.items)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recipe])

  const update = (fn: (l: RecipeItem[]) => RecipeItem[]) => {
    setItems(fn)
    setChanged(true)
  }

  // Valores por porção recalculados com os ingredientes atuais (ajustados ou não)
  const per = useMemo(() => {
    const s = detail && detail.servings > 0 ? detail.servings : 1
    const t = sumItems(items)
    const amount = detail?.serving_size ? detail.serving_size : t.amount / s // porção informada (ex.: 300 ml) vale mais
    return { kcal: t.kcal / s, carbs: t.carbs / s, protein: t.protein / s, fat: t.fat / s, sodium: t.sodium / s, fiber: t.fiber / s, amount }
  }, [items, detail])

  if (!recipe) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const p = detail ? per : recipe.per_serving
  const asFood: FoodLite = {
    id: 0, user_id: 1, source: 'manual', name: recipe.name, brand: null,
    base_qty: p.amount || 1, base_unit: recipe.serving_unit ?? 'g', kcal: p.kcal, carbs: p.carbs, protein: p.protein, fat: p.fat, sodium: p.sodium, fiber: p.fiber,
  }

  const confirm = async (run: typeof onConfirm) => {
    setSaving(true)
    setError(null)
    try {
      const adjusted = changed ? items.map((i) => ({ food_id: i.food_id, portion_id: i.portion_id, quantity: i.quantity })) : null
      // Em g/ml vira nº de porções (ex.: 450 ml de uma porção de 300 ml = 1,5)
      const servings = value.portionId === -1 ? num(value.quantity) : Math.round((num(value.quantity) / (p.amount || 1)) * 100) / 100
      await run(servings, adjusted)
    } catch (e) {
      setError(e as ApiError)
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    if (detail) setItems(detail.items)
    setChanged(false)
  }

  return (
    <>
      <Sheet open onClose={onClose} title={recipe.name}>
        <p className="-mt-1 mb-4 text-sm text-muted">
          {detail ? items.length : recipe.items_count} {(detail ? items.length : recipe.items_count) === 1 ? 'ingrediente' : 'ingredientes'}
          {changed && <span className="ml-1 font-semibold text-link">· ajustada</span>}
        </p>
        <div className="space-y-4">
          {error && <Alert>{error.field('items') ?? error.message}</Alert>}
          <QuantityPicker
            food={asFood}
            portions={[{ id: -1, label: '1 porção', qty: p.amount || 1 }]}
            value={value}
            onChange={setValue}
          />

          {/* Ajustar ingredientes só para hoje */}
          <div className="rounded-2xl bg-soft/70 p-3">
            <button onClick={() => setAdjusting((a) => !a)} className="flex w-full items-center justify-between text-left" aria-expanded={adjusting} disabled={!detail}>
              <span>
                <span className="block text-sm font-semibold">Ajustar ingredientes</span>
                {adjusting && <span className="block text-xs text-muted">Só neste registro</span>}
              </span>
              <motion.span animate={{ rotate: adjusting ? 90 : 0 }} className="text-xl text-link">›</motion.span>
            </button>
            <AnimatePresence initial={false}>
              {adjusting && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                  <div className="space-y-2 pt-3">
                    <IngredientList items={items} onEdit={setEditIndex} />
                    <div className="flex gap-2">
                      <button onClick={() => setPicking(true)} className="flex-1 rounded-xl border-2 border-dashed border-line py-3 text-sm font-semibold text-link">
                        + Ingrediente
                      </button>
                      {changed && (
                        <button onClick={reset} className="rounded-xl px-3 text-sm font-medium text-muted underline-offset-2 hover:underline">
                          Desfazer ajustes
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className={onRegister ? 'grid grid-cols-2 gap-2' : ''}>
            {onRegister && (
              <Button variant="ghost" onClick={() => confirm(onConfirm)} disabled={saving || !(num(value.quantity) > 0) || (!!detail && items.length === 0)}><Plus className="size-5" /> Outro</Button>
            )}
            <Button onClick={() => confirm(onRegister ?? onConfirm)} loading={saving} disabled={saving || !(num(value.quantity) > 0) || (!!detail && items.length === 0)}>{onRegister ? 'Registrar' : confirmLabel}</Button>
          </div>
          <button onClick={() => onEdit(recipe.id)} className="w-full py-2 text-sm font-medium text-link">
            Editar esta refeição
          </button>
        </div>
      </Sheet>

      <ItemSheet
        item={editIndex !== null ? items[editIndex] : null}
        onClose={() => setEditIndex(null)}
        onSave={(it) => {
          update((l) => l.map((x, j) => (j === editIndex ? it : x)))
          setEditIndex(null)
        }}
        onRemove={() => {
          update((l) => l.filter((_, j) => j !== editIndex))
          setEditIndex(null)
        }}
      />
      <IngredientPicker open={picking} onClose={() => setPicking(false)} onAdd={(it) => update((l) => [...l, it])} confirmLabel="Adicionar à refeição" />
    </>
  )
}
