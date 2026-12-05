import { Capacitor } from '@capacitor/core'
import { BackgroundGeolocation as Geo } from '@capgo/background-geolocation'
import type { Fix } from './track'

/**
 * GPS do app, inclusive com a tela apagada (iPhone: aviso azul; Android: notificação fixa).
 * O app instalado tem o GPS? (site e versões antigas do app ficam com o cronômetro)
 */
export const hasGps = () => Capacitor.isNativePlatform() && (Capacitor.isPluginAvailable('BackgroundGeolocation') || (import.meta.env.DEV && '__fakeGps' in window))

export type GpsError = 'denied' | 'off' | 'other'

// O plugin só tem uma gravação por vez: liga e desliga em fila, um depois do outro
let queue: Promise<unknown> = Promise.resolve()
const inTurn = (run: () => Promise<unknown>) => (queue = queue.then(run, run))

/** Começa a receber pontos; devolve a função que para. */
export async function watchGps(label: string, onFix: (f: Fix) => void, onError: (e: GpsError) => void): Promise<() => void> {
  // Testes no navegador (só em desenvolvimento): um GPS de mentira entrega os pontos
  const fake = import.meta.env.DEV ? (window as unknown as { __fakeGps?: (cb: (f: Fix) => void) => () => void }).__fakeGps : undefined
  if (fake) return fake(onFix)
  let on = true
  const fail = (code?: string) => on && onError(code === 'NOT_AUTHORIZED' ? 'denied' : 'other')
  inTurn(async () => {
    if (!on) return
    await Geo.stop().catch(() => {}) // sobrou uma de antes (ex.: a tela recarregou)
    Geo.start({ backgroundTitle: label, backgroundMessage: 'Gravando o percurso', requestPermissions: true, stale: false, distanceFilter: 0 }, (loc, err) => {
      if (err) return fail(err.code)
      if (on && loc) onFix({ latitude: loc.latitude, longitude: loc.longitude, accuracy: loc.accuracy, time: loc.time ?? Date.now() })
    }).catch((e: { code?: string }) => fail(e.code))
  })
  return () => {
    on = false
    inTurn(() => Geo.stop().catch(() => {}))
  }
}

/** Abre os ajustes do app no celular (permissão de localização negada) */
export const openLocationSettings = () => Geo.openSettings().catch(() => {})
