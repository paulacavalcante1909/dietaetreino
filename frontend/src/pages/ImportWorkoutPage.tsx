import { motion } from 'framer-motion'
import { Camera, Check, ChevronRight, FileText, Replace, Sparkles, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ask } from '../components/Dialog'
import { ExerciseImage } from '../components/ExerciseImage'
import { ExercisePicker } from '../components/ExercisePicker'
import { SetsSheet } from '../components/SetsSheet'
import { useToast } from '../components/Toast'
import { Alert, BackButton, Button } from '../components/ui'
import { api, ApiError, apiUpload } from '../lib/api'
import { useAuth } from '../lib/auth'
import { compressImage } from '../lib/image'
import type { Exercise, User, Workout } from '../lib/types'
import { prescription } from '../lib/workout'

interface Item {
  exercise: Pick<Exercise, 'id' | 'name' | 'image' | 'muscle_group'> | null // nulo = não existe na biblioteca: será criado
  name: string
  written: string // como estava na ficha
  muscle_group: string
  sets: number
  reps: string
  notes: string | null
  sure: boolean
}
interface Sheet {
  title: string
  items: Item[]
}
interface Page {
  blob: Blob
  name: string
  url: string | null // prévia (foto); PDF não tem
}

const MAX_FILES = 4
const letterAt = (n: number) => (n < 26 ? String.fromCharCode(65 + n) : String(n + 1))

/**
 * Importar treino: a ficha da academia ou do personal (fotos, PDF ou texto) vira Treino A, B, C…
 * A IA transcreve e liga cada exercício à biblioteca; a pessoa confere e só então salva.
 */
export function ImportWorkoutPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const { user, setUser } = useAuth()
  const input = useRef<HTMLInputElement>(null)
  const [pages, setPages] = useState<Page[]>([])
  const [text, setText] = useState('')
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sheets, setSheets] = useState<Sheet[] | null>(null)
  const [days, setDays] = useState<number | null>(null)
  const [mine, setMine] = useState(0)
  const [saving, setSaving] = useState<'add' | 'replace' | null>(null)
  const [editing, setEditing] = useState<[number, number] | null>(null)
  const [swapping, setSwapping] = useState<[number, number] | null>(null)

  useEffect(() => {
    api<{ workouts: Workout[] }>('/workouts').then((r) => setMine(r.workouts.length)).catch(() => {})
  }, [])
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), [])

  const addFiles = async (files: File[]) => {
    const room = MAX_FILES - pages.length
    if (files.length > room) toast({ text: `Até ${MAX_FILES} fotos por vez.` })
    const next: Page[] = []
    for (const f of files.slice(0, room)) {
      const pdf = f.type === 'application/pdf'
      const blob = pdf ? f : await compressImage(f, 1800, 0.85)
      const url = pdf ? null : URL.createObjectURL(blob)
      if (url) urls.current.push(url)
      next.push({ blob, name: pdf ? f.name : 'ficha.jpg', url })
    }
    setPages((l) => [...l, ...next])
    if (input.current) input.current.value = ''
  }

  const read = async () => {
    setReading(true)
    setError(null)
    try {
      const form = new FormData()
      pages.forEach((p) => form.append('files[]', p.blob, p.name))
      if (text.trim()) form.append('text', text.trim())
      const r = await apiUpload<{ workouts: Sheet[]; days_per_week: number | null }>('/workouts/read', form)
      setSheets(r.workouts)
      setDays(r.days_per_week)
      window.scrollTo(0, 0)
      navigator.vibrate?.(30)
    } catch (e) {
      setError((e as ApiError).message)
    } finally {
      setReading(false)
    }
  }

  const setItem = (w: number, i: number, patch: Partial<Item> | null) =>
    setSheets((l) => l && l.map((s, a) => (a !== w ? s : { ...s, items: patch ? s.items.map((x, b) => (b === i ? { ...x, ...patch } : x)) : s.items.filter((_, b) => b !== i) })).filter((s) => s.items.length > 0))

  const save = async (mode: 'add' | 'replace') => {
    if (!sheets) return
    if (mode === 'replace' && !(await ask({ title: 'Substituir sua ficha?', text: `Seus ${mine} ${mine === 1 ? 'treino sai' : 'treinos saem'} da ficha (os treinos já feitos continuam no histórico).`, confirmLabel: 'Substituir', danger: true }))) return
    setSaving(mode)
    setError(null)
    try {
      const r = await api<{ workouts: Workout[] }>('/workouts/import', {
        method: 'POST',
        body: {
          mode,
          workouts: sheets.map((s) => ({
            title: s.title.trim() || null,
            items: s.items.map((i) => ({ exercise_id: i.exercise?.id ?? null, name: i.name, muscle_group: i.muscle_group, sets: i.sets, reps: i.reps, notes: i.notes })),
          })),
        },
      })
      toast({
        text: r.workouts.length === 1 ? 'Treino na sua ficha ✓' : `${r.workouts.length} treinos na sua ficha ✓`,
        // A ficha dizia quantos dias por semana: oferece virar a meta
        ...(days && days !== (user?.weekly_workout_goal ?? 3)
          ? { action: { label: `Meta: ${days}/semana`, run: () => api<{ user: User }>('/me/preferences', { method: 'PUT', body: { weekly_workout_goal: days } }).then((x) => { setUser(x.user); toast({ text: `Meta: ${days} treinos por semana ✓` }) }).catch(() => {}) } }
          : {}),
      })
      navigate('/treinos', { replace: true })
    } catch (e) {
      setError((e as ApiError).message)
      setSaving(null)
    }
  }

  const back = async () => {
    if (sheets) {
      if (await ask({ title: 'Descartar esta leitura?', text: 'Os treinos lidos ainda não foram salvos.', confirmLabel: 'Descartar', cancelLabel: 'Continuar aqui', danger: true })) setSheets(null)
    } else navigate(-1)
  }

  const total = sheets?.reduce((a, s) => a + s.items.length, 0) ?? 0
  const doubts = sheets?.reduce((a, s) => a + s.items.filter((i) => !i.sure).length, 0) ?? 0
  const current = editing && sheets?.[editing[0]]?.items[editing[1]]

  return (
    <div className={`safe-top mx-auto max-w-lg px-5 pt-4 ${sheets ? 'pb-44' : 'pb-10'}`}>
      <header className="mb-4 flex items-center gap-3">
        <BackButton onClick={back} />
        <h1 className="text-xl font-bold">{sheets ? 'Confira o treino' : 'Importar treino'}</h1>
      </header>

      {error && <div className="mb-4"><Alert>{error}</Alert></div>}

      {!sheets && (
        <div className="space-y-5">
          <p className="text-sm text-muted">Recebeu um treino da academia ou do personal? Envie a foto ou cole o texto: a IA monta sua ficha para você conferir.</p>

          <input ref={input} type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => addFiles([...(e.target.files ?? [])])} />
          {pages.length > 0 && (
            <div className="grid grid-cols-4 gap-2">
              {pages.map((p, i) => (
                <div key={i} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-soft">
                  {p.url ? <img src={p.url} alt={`Página ${i + 1} da ficha`} className="size-full object-cover" /> : <span className="flex size-full flex-col items-center justify-center gap-1 p-1 text-center text-[10px] text-muted"><FileText className="size-6 text-link" /><span className="line-clamp-2 break-all">{p.name}</span></span>}
                  {reading && <motion.span className="absolute inset-x-0 h-8 bg-gradient-to-b from-transparent via-white/50 to-transparent" initial={{ top: '-30%' }} animate={{ top: '100%' }} transition={{ duration: 1.6, repeat: Infinity, ease: 'linear', delay: i * 0.15 }} />}
                  {!reading && (
                    <button onClick={() => setPages((l) => l.filter((_, j) => j !== i))} aria-label={`Tirar página ${i + 1}`} className="absolute top-1 right-1 flex size-7 items-center justify-center rounded-full bg-scrim/60 text-white"><X className="size-4" /></button>
                  )}
                </div>
              ))}
            </div>
          )}
          {pages.length < MAX_FILES && (
            <button onClick={() => input.current?.click()} disabled={reading} className="flex w-full items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-primary/50 p-4 text-left active:bg-soft disabled:opacity-50">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-white"><Camera className="size-6" /></span>
              <span>
                <span className="block font-bold">{pages.length ? 'Adicionar outra página' : 'Foto ou PDF da ficha'}</span>
                <span className="block text-xs text-muted">Câmera, galeria ou arquivo · até {MAX_FILES}</span>
              </span>
            </button>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">{pages.length ? 'Quer completar com texto? (opcional)' : 'Ou cole o texto'}</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={10000}
              rows={pages.length ? 3 : 8}
              disabled={reading}
              placeholder={pages.length ? 'ex.: o treino C é só aos sábados' : 'Treino A - Peito\nSupino reto 4x10\nCrucifixo 3x12\n\nTreino B - Pernas\nAgachamento 4x8…'}
              className="w-full rounded-2xl border border-line bg-surface px-4 py-3 text-sm outline-none focus:border-orchid focus:ring-4 focus:ring-orchid/15"
            />
          </label>

          <Button onClick={read} loading={reading} disabled={!pages.length && !text.trim()}>
            <Sparkles className="size-5" /> Ler treino
          </Button>
          <p className="text-center text-xs text-muted" role="status">
            {reading ? 'Lendo os exercícios, séries e repetições. Leva de 10 a 20 segundos.' : 'O conteúdo vai para a IA (Claude, da Anthropic) só para ser lido e não fica guardado.'}
          </p>
        </div>
      )}

      {sheets && (
        <>
          <p className="mb-4 rounded-2xl bg-soft px-4 py-3 text-sm">
            <strong>{sheets.length} {sheets.length === 1 ? 'treino' : 'treinos'}, {total} exercícios.</strong>{' '}
            {doubts > 0 ? <span className="text-muted">Confira {doubts === 1 ? 'o item marcado' : `os ${doubts} marcados`} em vermelho e toque no que quiser mudar.</span> : <span className="text-muted">Toque no que quiser mudar.</span>}
          </p>
          <div className="space-y-6">
            {sheets.map((s, w) => (
              <section key={w}>
                <div className="mb-2 flex items-center gap-3">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-orchid to-primary font-extrabold text-white">{letterAt(w)}</span>
                  <input aria-label={`Nome do treino ${letterAt(w)}`} value={s.title} maxLength={60} placeholder="Nome (opcional)" onChange={(e) => setSheets((l) => l && l.map((x, a) => (a === w ? { ...x, title: e.target.value } : x)))} className="h-10 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 font-bold outline-none focus:border-orchid" />
                </div>
                <ul className="space-y-2">
                  {s.items.map((i, n) => (
                    <li key={n} className={`flex items-center gap-3 rounded-2xl bg-surface p-2 pr-1 shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] ${i.sure ? '' : 'ring-1 ring-coral/60'}`}>
                      <button onClick={() => setSwapping([w, n])} aria-label={`Trocar ${i.name} por outro exercício`} className="relative shrink-0 active:scale-95">
                        <ExerciseImage image={i.exercise?.image ?? null} name={i.name} size={48} animate={false} />
                        <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full bg-primary text-white ring-2 ring-surface"><Replace className="size-3" /></span>
                      </button>
                      <button onClick={() => setEditing([w, n])} className="min-w-0 flex-1 text-left">
                        <span className="block text-sm leading-snug font-semibold">{i.name}{!i.exercise && <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-link uppercase">novo</span>}</span>
                        <span className="block text-sm font-semibold text-link">{prescription(i)}</span>
                        {i.notes && <span className="block text-xs text-muted">{i.notes}</span>}
                        {!i.sure && <span className="block text-xs font-semibold text-coral">Confira · na ficha: “{i.written}”</span>}
                      </button>
                      <button onClick={() => setItem(w, n, null)} aria-label={`Tirar ${i.name}`} className="flex size-10 shrink-0 items-center justify-center rounded-full text-muted active:bg-soft"><X className="size-5" /></button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div className="safe-bottom fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/90 backdrop-blur-lg">
            <div className="mx-auto max-w-lg space-y-2 px-5 py-3">
              <Button onClick={() => save('add')} loading={saving === 'add'} disabled={!!saving || total === 0}>
                <Check className="size-5" strokeWidth={3} /> {mine > 0 ? 'Adicionar à minha ficha' : 'Salvar na minha ficha'}
              </Button>
              {mine > 0 && <Button variant="ghost" onClick={() => save('replace')} loading={saving === 'replace'} disabled={!!saving || total === 0}>Substituir minha ficha <ChevronRight className="size-4" /></Button>}
            </div>
          </div>
        </>
      )}

      <SetsSheet
        item={current ? { exercise: { ...(current.exercise ?? { id: 0, image: null, muscle_group: current.muscle_group }), name: current.name, user_id: null }, sets: current.sets, reps: current.reps, notes: current.notes } : null}
        isNew={false}
        withNotes
        onClose={() => setEditing(null)}
        onSave={(v) => {
          setItem(editing![0], editing![1], { sets: v.sets, reps: v.reps, notes: v.notes, sure: true })
          setEditing(null)
        }}
      />
      <ExercisePicker
        open={!!swapping}
        onClose={() => setSwapping(null)}
        onPick={(e) => {
          setItem(swapping![0], swapping![1], { exercise: e, name: e.name, muscle_group: e.muscle_group, sure: true })
          setSwapping(null)
        }}
      />
    </div>
  )
}
