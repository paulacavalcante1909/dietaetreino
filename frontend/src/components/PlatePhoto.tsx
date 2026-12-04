import { motion } from 'framer-motion'
import { Camera, Check, RefreshCw, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useAiStatus } from '../lib/ai'
import { api, ApiError, apiUpload } from '../lib/api'
import { compressImage } from '../lib/image'
import { foodPlateItem, type PlateItem } from '../lib/plate'
import type { FoodDetail } from '../lib/types'
import { openPickerNow } from './GroupPost'
import { fmtKcal } from './Ring'
import { Sheet } from './Sheet'
import { useToast } from './Toast'
import { Button } from './ui'

/** Alimento reconhecido no prato: da tabela (food) ou com valores estimados (estimate) */
interface ReadItem {
  name: string
  food: FoodDetail | null
  estimate: { name: string; brand: string; base_qty: number; base_unit: 'g' | 'ml'; kcal: number; carbs: number; protein: number; fat: number; sodium: number; fiber: number } | null
  grams: number
  unit: 'g' | 'ml'
  measure: string | null
  sure: boolean
}
type Row = ReadItem & { on: boolean; read: number } // read = quantidade que a IA estimou

const kcalOf = (r: Row) => {
  const f = r.food ?? r.estimate!
  return (f.kcal / f.base_qty) * r.grams
}
const step = (g: number) => (g < 50 ? 5 : g < 200 ? 10 : 20)

/**
 * "Fotografar o prato": a IA reconhece os alimentos e estima as quantidades; a pessoa confere, ajusta
 * e manda para o prato. Nada é registrado sem passar por aqui, e a foto não fica guardada.
 */
export function PlatePhoto({ autoOpen = false, onUse }: { autoOpen?: boolean; onUse: (items: PlateItem[]) => void }) {
  const ai = useAiStatus()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const opened = useRef(false)
  const request = useRef(0) // ignora a resposta de uma leitura que a pessoa já fechou
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!photo) return setPreview(null)
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  const available = !!ai?.available
  // Vindo do "+": o seletor (câmera ou galeria) já abre
  useEffect(() => {
    if (!autoOpen || !available || opened.current) return
    opened.current = true
    openPickerNow(input.current)
  }, [autoOpen, available])

  if (!available) return null

  const read = async (blob: Blob, hint = '') => {
    const id = ++request.current
    setReading(true)
    setError(null)
    setRows(null)
    try {
      const form = new FormData()
      form.append('photo', blob, 'prato.jpg')
      if (hint.trim()) form.append('note', hint.trim())
      const r = await apiUpload<{ items: ReadItem[] }>('/foods/plate', form)
      if (id !== request.current) return
      setRows(r.items.map((i) => ({ ...i, on: true, read: i.grams })))
      navigator.vibrate?.(30)
    } catch (e) {
      if (id === request.current) setError((e as ApiError).message)
    } finally {
      if (id === request.current) setReading(false)
    }
  }

  const pick = async (file: File) => {
    const blob = await compressImage(file, 1280, 0.82)
    if (input.current) input.current.value = ''
    setNote('')
    setPhoto(blob)
    read(blob)
  }

  const close = () => {
    request.current++
    setPhoto(null)
    setRows(null)
    setError(null)
    setReading(false)
  }

  const set = (i: number, patch: Partial<Row>) => setRows((l) => l && l.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const chosen = rows?.filter((r) => r.on && r.grams > 0) ?? []
  const total = chosen.reduce((a, r) => a + kcalOf(r), 0)

  const use = async () => {
    setSaving(true)
    try {
      // O que não existe na tabela vira um alimento da pessoa (com os valores estimados) para poder registrar
      const items = await Promise.all(chosen.map(async (r) => foodPlateItem(r.food ?? (await api<{ food: FoodDetail }>('/foods', { method: 'POST', body: r.estimate })).food, r.grams, null)))
      onUse(items)
      close()
    } catch (e) {
      toast({ text: (e as ApiError).message })
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <input ref={input} type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      <button type="button" onClick={() => input.current?.click()} className="mb-4 flex w-full items-center gap-3 rounded-[var(--radius-card)] bg-primary/10 p-3.5 text-left ring-1 ring-primary/25 active:scale-[0.99]">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-white"><Camera className="size-6" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 font-bold">Fotografar o prato <Sparkles className="size-4 text-link" /></span>
          <span className="block text-xs text-muted">A IA reconhece a comida e conta as calorias</span>
        </span>
      </button>

      <Sheet open={!!photo} onClose={close} title={rows ? 'Confira seu prato' : reading ? 'Lendo seu prato…' : 'Fotografar o prato'}>
        <div className="space-y-4">
          {preview && (
            <div className={`relative overflow-hidden rounded-2xl bg-soft ${rows ? 'h-32' : 'h-56'}`}>
              <img src={preview} alt="Foto do prato" className="size-full object-cover" />
              {reading && (
                <>
                  <div className="absolute inset-0 bg-scrim/30" />
                  <motion.div className="absolute inset-x-0 h-16 bg-gradient-to-b from-transparent via-white/40 to-transparent" initial={{ top: '-30%' }} animate={{ top: '100%' }} transition={{ duration: 1.8, repeat: Infinity, ease: 'linear' }} />
                </>
              )}
              {!reading && (
                <button onClick={() => input.current?.click()} className="absolute right-2 bottom-2 rounded-full bg-scrim/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">Outra foto</button>
              )}
            </div>
          )}

          {reading && <p className="text-center text-sm text-muted" role="status">Reconhecendo os alimentos e as quantidades. Leva uns 10 segundos.</p>}

          {error && (
            <div className="space-y-3">
              <p className="rounded-2xl bg-soft p-4 text-sm" role="alert">{error}</p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="ghost" onClick={() => photo && read(photo, note)}><RefreshCw className="size-4" /> Tentar de novo</Button>
                <Button onClick={() => input.current?.click()}><Camera className="size-5" /> Outra foto</Button>
              </div>
            </div>
          )}

          {rows && (
            <>
              <div className="flex items-end justify-between gap-3">
                <p className="text-sm text-muted">As quantidades são estimadas pela foto. Ajuste o que precisar.</p>
                <p className="shrink-0 text-right"><span className="block text-2xl leading-none font-extrabold">~{fmtKcal(total)}</span><span className="text-xs text-muted">kcal</span></p>
              </div>

              <ul className="space-y-2">
                {rows.map((r, i) => (
                  <li key={i} className={`rounded-2xl bg-soft p-3 transition-opacity ${r.on ? '' : 'opacity-50'}`}>
                    <div className="flex items-start gap-3">
                      <button role="checkbox" aria-checked={r.on} aria-label={`${r.on ? 'Tirar' : 'Incluir'} ${r.name}`} onClick={() => set(i, { on: !r.on })} className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg border-2 ${r.on ? 'border-primary bg-primary text-white' : 'border-line bg-surface'}`}>
                        {r.on && <Check className="size-4" strokeWidth={3.5} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="leading-snug font-semibold">{r.name}</p>
                        <p className="text-xs text-muted">
                          {r.measure && r.grams === r.read ? `${r.measure} · ` : ''}{r.food?.source === 'taco' ? 'tabela TACO' : 'valores estimados'}
                        </p>
                        {!r.sure && r.grams === r.read && <p className="text-xs font-semibold text-coral">Não tenho certeza: confira</p>}
                      </div>
                      <p className="shrink-0 text-sm font-bold text-link">{fmtKcal(kcalOf(r))} kcal</p>
                    </div>
                    {r.on && (
                      <div className="mt-2 flex items-center justify-end gap-1">
                        <button aria-label={`Menos ${r.name}`} onClick={() => set(i, { grams: Math.max(5, r.grams - step(r.grams)) })} className="flex size-9 items-center justify-center rounded-full bg-surface text-lg text-link active:scale-90">−</button>
                        <label className="flex w-24 items-baseline justify-center gap-1">
                          <input
                            aria-label={`Quantidade de ${r.name} em ${r.unit}`}
                            inputMode="numeric"
                            value={r.grams || ''}
                            onChange={(e) => set(i, { grams: Math.min(3000, Number(e.target.value.replace(/\D/g, ''))) })}
                            onFocus={(e) => e.target.select()}
                            className="w-12 bg-transparent text-right text-lg font-bold outline-none"
                          />
                          <span className="text-sm text-muted">{r.unit}</span>
                        </label>
                        <button aria-label={`Mais ${r.name}`} onClick={() => set(i, { grams: r.grams + step(r.grams) })} className="flex size-9 items-center justify-center rounded-full bg-surface text-lg text-link active:scale-90">+</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>

              <Button onClick={use} loading={saving} disabled={chosen.length === 0}>
                <Check className="size-5" strokeWidth={3} /> Usar no prato · {fmtKcal(total)} kcal
              </Button>

              {/* Corrigir com palavras: lê a mesma foto de novo */}
              <form onSubmit={(e) => { e.preventDefault(); if (photo && note.trim()) read(photo, note) }} className="flex gap-2">
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} aria-label="O que a foto não mostra" placeholder="Errou? Ex.: é frango, com 1 colher de azeite" className="h-11 min-w-0 flex-1 rounded-2xl border border-line bg-surface px-4 text-sm outline-none focus:border-orchid" />
                <button type="submit" disabled={!note.trim()} className="h-11 shrink-0 rounded-2xl bg-soft px-4 text-sm font-bold text-link disabled:opacity-50">Ler de novo</button>
              </form>
            </>
          )}

          <p className="text-center text-xs text-muted">A foto vai para a IA (Claude, da Anthropic) só para ser lida e não fica guardada no app.</p>
        </div>
      </Sheet>
    </>
  )
}
