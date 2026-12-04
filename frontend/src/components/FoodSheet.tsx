import { Plus, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { QuantityPicker, type QtyValue } from './QuantityPicker'
import { fmtKcal } from './Ring'
import { Sheet } from './Sheet'
import { Alert, Button } from './ui'
import { api, ApiError } from '../lib/api'
import { baseLabel, fmtQty, num } from '../lib/nutrition'
import type { FoodDetail } from '../lib/types'

/** O que abrir: alimento do banco (id) ou produto por código de barras (ean). */
export type FoodTarget = { id: number } | { ean: string; name?: string }

interface Props {
  target: FoodTarget | null
  confirmLabel: string
  /** Quantidade já escolhida (ajustar um item do prato) */
  initial?: { quantity: number; portionId: number | null } | null
  onClose: () => void
  onConfirm: (food: FoodDetail, quantity: number, portionId: number | null) => Promise<void>
  /** Registrar na hora (o "Outro" guarda no prato e continua escolhendo) */
  onRegister?: (food: FoodDetail, quantity: number, portionId: number | null) => Promise<void>
  /** Código não encontrado na Open Food Facts. */
  onNotFound?: (ean: string, name?: string) => void
  onFavoriteChange?: () => void
}

/** Detalhe do alimento + escolha de quantidade. Usado no diário e no editor de receitas. */
export function FoodSheet({ target, confirmLabel, initial, onClose, onConfirm, onRegister, onNotFound, onFavoriteChange }: Props) {
  const navigate = useNavigate()
  const [food, setFood] = useState<FoodDetail | null>(null)
  const [value, setValue] = useState<QtyValue>({ quantity: '100', portionId: null })
  const [error, setError] = useState<ApiError | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!target) return
    setFood(null)
    setError(null)
    const path = 'id' in target ? `/foods/${target.id}` : `/foods/barcode/${target.ean}`
    api<{ food: FoodDetail }>(path)
      .then((r) => {
        setFood(r.food)
        if (initial) return setValue({ quantity: fmtQty(initial.quantity).replace('.', ''), portionId: initial.portionId })
        // Porção caseira como padrão quando existir (mais rápido de registrar)
        const p = r.food.portions[0]
        setValue(p ? { quantity: '1', portionId: p.id } : { quantity: String(r.food.base_qty), portionId: null })
      })
      .catch((e: ApiError) => {
        if (e.status === 404 && 'ean' in target && onNotFound) onNotFound(target.ean, target.name)
        else setError(e)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, onNotFound])

  const toggleFavorite = async () => {
    if (!food) return
    const fav = !food.is_favorite
    setFood({ ...food, is_favorite: fav })
    await api(`/foods/${food.id}/favorite`, { method: fav ? 'POST' : 'DELETE' }).catch(() => setFood({ ...food }))
    onFavoriteChange?.()
  }

  const confirm = async (run: Props['onConfirm']) => {
    if (!food) return
    setSaving(true)
    setError(null)
    try {
      await run(food, num(value.quantity), value.portionId)
    } catch (e) {
      setError(e as ApiError)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={!!target} onClose={onClose} title={food ? food.display_name || food.name : error ? 'Ops' : 'Carregando…'}>
      {error && !food && <Alert>{error.message}</Alert>}
      {!food && !error && (
        <div className="space-y-3">
          {'ean' in (target ?? {}) && <p className="text-sm text-muted">Buscando o produto…</p>}
          <div className="h-56 animate-pulse rounded-2xl bg-soft" />
        </div>
      )}
      {food && (
        <div className="space-y-4">
          <div className="-mt-1 flex items-start justify-between gap-3">
            <p className="text-sm text-muted">
              {food.brand ? `${food.brand} · ` : ''}
              {fmtKcal(food.kcal)} kcal por {baseLabel(food)}
            </p>
            <button onClick={toggleFavorite} aria-label={food.is_favorite ? 'Remover dos favoritos' : 'Favoritar'} className="text-2xl leading-none text-orchid transition-transform active:scale-125">
              <Star className={`size-6 ${food.is_favorite ? 'fill-current' : ''}`} />
            </button>
          </div>
          {error && <Alert>{error.message}</Alert>}
          <QuantityPicker food={food} portions={food.portions} value={value} onChange={setValue} />
          <div className={onRegister ? 'grid grid-cols-2 gap-2' : ''}>
            {onRegister && (
              <Button variant="ghost" onClick={() => confirm(onConfirm)} disabled={saving || !(num(value.quantity) > 0)}><Plus className="size-5" /> Outro</Button>
            )}
            <Button onClick={() => confirm(onRegister ?? onConfirm)} loading={saving} disabled={saving || !(num(value.quantity) > 0)}>{onRegister ? 'Registrar' : confirmLabel}</Button>
          </div>
          {food.is_mine && (
            <button onClick={() => navigate(`/alimentos/${food.id}/editar`)} className="w-full py-2 text-sm font-medium text-link">
              Editar este alimento
            </button>
          )}
        </div>
      )}
    </Sheet>
  )
}
