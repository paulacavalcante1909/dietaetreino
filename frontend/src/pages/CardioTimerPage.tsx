import { motion } from 'framer-motion'
import { Pause, Play, Square } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ask } from '../components/Dialog'
import { reopenTrainOnReturn } from '../components/Layout'
import { BackButton } from '../components/ui'
import { GpsActivity } from '../components/GpsActivity'
import { hasGps } from '../lib/gps'
import { CARDIO, clearCardio, clock, elapsedMs, loadCardio, saveCardio, setTrainPrefill, type CardioSlug, type CardioTimer } from '../lib/cardio'
import { useNow } from '../lib/run'

/** Corrida, pedal e caminhada. Tela cheia: Iniciar → cronômetro com Pausar/Continuar → Finalizar abre o registro com o tempo preenchido. */
export function CardioTimerPage() {
  const { slug } = useParams()
  if (hasGps() && slug && slug in CARDIO) return <GpsActivity slug={slug as CardioSlug} />
  return <Stopwatch />
}

/** No site (e no app sem GPS): só o tempo (o navegador perde o GPS com a tela apagada) */
function Stopwatch() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const info = slug && slug in CARDIO ? CARDIO[slug as CardioSlug] : null
  const [timer, setTimer] = useState<CardioTimer | null>(() => {
    const t = loadCardio()
    return t && t.slug === slug ? t : null
  })
  const running = !!timer?.runningSince
  const now = useNow(running)

  useEffect(() => {
    if (timer) saveCardio(timer)
  }, [timer])

  if (!info) return <Navigate to="/" replace />

  const ms = timer ? elapsedMs(timer, now) : 0
  const leave = () => (window.history.length > 1 ? navigate(-1) : navigate('/', { replace: true }))

  const start = async () => {
    // Só um cronômetro por vez
    const other = loadCardio()
    if (other && other.slug !== slug) {
      if (!(await ask({ title: `Descartar ${CARDIO[other.slug].label.toLowerCase()} em andamento?`, text: 'Só dá para cronometrar uma atividade por vez.', confirmLabel: 'Descartar e iniciar', danger: true }))) return
    }
    const t = Date.now()
    setTimer({ slug: slug as CardioSlug, startedAt: t, accumulated: 0, runningSince: t })
    navigator.vibrate?.(40)
  }
  const pause = () => timer && setTimer({ ...timer, accumulated: elapsedMs(timer), runningSince: null })
  const resume = () => timer && setTimer({ ...timer, runningSince: Date.now() })

  const finish = () => {
    if (!timer) return
    const minutes = Math.max(1, Math.round(elapsedMs(timer) / 60_000))
    clearCardio()
    setTrainPrefill(`x:${info.name}`, minutes)
    sessionStorage.setItem('dt_train_return_form', `x:${info.name}`)
    reopenTrainOnReturn()
    leave()
  }

  const discard = async () => {
    if (!(await ask({ title: 'Descartar esta atividade?', text: 'O tempo cronometrado não será registrado.', confirmLabel: 'Descartar', danger: true }))) return
    clearCardio()
    setTimer(null)
  }

  return (
    <div className="safe-top safe-bottom mx-auto flex min-h-dvh max-w-lg flex-col px-5 pt-4 pb-8">
      <header className="flex items-center gap-3">
        <BackButton onClick={leave} />
        <h1 className="text-xl font-bold">{info.label}</h1>
        {timer && !running && (
          <button onClick={discard} className="ml-auto text-sm font-semibold text-muted">Descartar</button>
        )}
      </header>

      {/* Cronômetro */}
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <span className="mb-4 text-6xl" aria-hidden>{info.emoji}</span>
        <p className="font-display text-7xl font-semibold tabular-nums" aria-live="off" aria-label={`Tempo: ${clock(ms)}`}>{clock(ms)}</p>
        <p className="mt-2 h-5 text-sm font-semibold text-muted">
          {!timer ? 'Pronto para começar' : running ? (
            <span className="inline-flex items-center gap-1.5 text-link"><span className="size-2 animate-pulse rounded-full bg-primary" /> Cronometrando</span>
          ) : 'Pausado'}
        </p>
      </div>

      {/* Ações */}
      {!timer ? (
        <motion.button whileTap={{ scale: 0.96 }} onClick={start} className="flex h-16 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white shadow-lg">
          <Play className="size-6 fill-current" /> Iniciar
        </motion.button>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {running ? (
            <button onClick={pause} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-soft text-lg font-bold text-link active:scale-[0.97]">
              <Pause className="size-6 fill-current" /> Pausar
            </button>
          ) : (
            <button onClick={resume} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-soft text-lg font-bold text-link active:scale-[0.97]">
              <Play className="size-6 fill-current" /> Continuar
            </button>
          )}
          <button onClick={finish} className="flex h-16 items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-white shadow-lg active:scale-[0.97]">
            <Square className="size-5 fill-current" /> Finalizar
          </button>
        </div>
      )}
    </div>
  )
}
