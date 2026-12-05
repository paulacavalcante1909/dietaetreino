import { useSyncExternalStore } from 'react'
import { CARDIO, type CardioSlug } from './cardio'
import { hasGps, watchGps, type GpsError } from './gps'
import { addFix, clearTrack, loadTrack, newTrack, pauseTrack, reopenTrack, resumeTrack, saveTrack, type Track } from './track'

export type Gps = 'searching' | 'ok' | 'weak' | GpsError

/**
 * Gravação em andamento. Vive fora da tela da atividade: dá para usar o resto do app
 * (ou apagar a tela) sem parar de gravar.
 */
interface State {
  track: Track | null
  gps: Gps
}
let state: State = { track: null, gps: 'searching' }
let loaded = false
let savedAt = 0
let watching: { slug: CardioSlug; stop: Promise<() => void> } | null = null
const listeners = new Set<() => void>()

const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

/** Guarda no aparelho a cada 5 s, e sempre ao começar, pausar e continuar: fechar o app perde no máximo isso */
function update(track: Track, now = false) {
  set({ track })
  if (now || Date.now() - savedAt > 5000) {
    saveTrack(track)
    savedAt = Date.now()
  }
}

/** Atividade guardada de antes (app fechado): continua num trecho novo */
function restore() {
  if (loaded) return
  loaded = true
  const t = loadTrack()
  if (t) state = { ...state, track: reopenTrack(t) }
}

function watch(slug: CardioSlug) {
  if (watching?.slug === slug) return
  unwatch()
  set({ gps: 'searching' })
  const current = {
    slug,
    stop: watchGps(CARDIO[slug].label, (fix) => {
      if (watching !== current) return
      const gps: Gps = fix.accuracy > 25 ? 'weak' : 'ok'
      if (gps !== state.gps) set({ gps })
      if (!state.track) return
      const next = addFix(state.track, fix)
      if (next !== state.track) update(next)
    }, (gps) => set({ gps })),
  }
  watching = current
  current.stop.catch(() => {
    if (watching === current) watching = null
    set({ gps: 'other' })
  })
}

function unwatch() {
  watching?.stop.then((stop) => stop()).catch(() => {})
  watching = null
}

// Voltou dos ajustes do celular depois de liberar a localização: tenta de novo
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible' || state.gps !== 'denied' || !watching) return
  const { slug } = watching
  unwatch()
  watch(slug)
})

export const recorder = {
  /** Abriu a tela: acha o sinal antes do Iniciar */
  open(slug: CardioSlug) {
    restore()
    watch(state.track?.slug ?? slug)
  },
  /** Saiu da tela: sem atividade em andamento, desliga o GPS */
  close() {
    if (!state.track) unwatch()
  },
  start(slug: CardioSlug) {
    update(newTrack(slug), true)
    watch(slug)
  },
  pause: () => state.track && update(pauseTrack(state.track), true),
  resume: () => state.track && update(resumeTrack(state.track), true),
  /** Desliga o GPS e devolve a atividade (ainda guardada: some só em `clear`, depois de salva) */
  stop() {
    unwatch()
    if (state.track) saveTrack(state.track)
    return state.track
  },
  clear() {
    unwatch()
    clearTrack()
    set({ track: null })
  },
}

/** App aberto de novo com uma atividade em andamento: volta a gravar mesmo sem abrir a tela dela */
export function resumeRecording() {
  if (!hasGps()) return
  restore()
  if (state.track) watch(state.track.slug)
}

export const useRecorder = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => {
      restore()
      return state
    },
  )
