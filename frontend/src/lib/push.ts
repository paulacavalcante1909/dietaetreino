import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'
import { api } from './api'
import { isNative } from './native'

/**
 * Lembretes neste aparelho.
 * Navegador e app instalado pelo site: Web Push (iPhone só com o app na Tela de Início, iOS 16.4+).
 * App Android: push nativo pelo Firebase. App iPhone: ainda não.
 */
export type PushState = 'unsupported' | 'ios-install' | 'native' | 'denied' | 'off' | 'on'

const TOKEN_KEY = 'dt_push_token'
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
/** APK antigo, gerado sem o plugin, abre o mesmo site: nele os lembretes continuam indisponíveis */
export const isAndroidApp = () => Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('PushNotifications')

export async function pushState(): Promise<PushState> {
  if (isAndroidApp()) {
    const { receive } = await PushNotifications.checkPermissions()
    if (receive === 'denied') return 'denied'
    return receive === 'granted' && localStorage.getItem(TOKEN_KEY) ? 'on' : 'off'
  }
  if (isNative()) return 'native' // app do iPhone ou APK antigo: sem lembretes
  if (isIos() && !standalone()) return 'ios-install'
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub && Notification.permission === 'granted' ? 'on' : 'off'
}

function keyBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

/** App Android: pede a permissão, pega o token do Firebase e manda para o servidor */
async function enableNative(): Promise<PushState> {
  const { receive } = await PushNotifications.requestPermissions()
  if (receive !== 'granted') return receive === 'denied' ? 'denied' : 'off'
  const token = await new Promise<string>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('sem token')), 15000)
    PushNotifications.addListener('registration', (t) => { window.clearTimeout(timeout); resolve(t.value) })
    PushNotifications.addListener('registrationError', (e) => { window.clearTimeout(timeout); reject(new Error(e.error)) })
    PushNotifications.register()
  }).finally(() => { PushNotifications.removeAllListeners().then(listenNative) })
  await api('/push/native', { method: 'POST', body: { token, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } })
  localStorage.setItem(TOKEN_KEY, token)
  return 'on'
}

/** Pede a permissão e inscreve este aparelho. Retorna o estado final. */
export async function enablePush(publicKey: string | null): Promise<PushState> {
  if (isAndroidApp()) return enableNative()
  if (!publicKey) throw new Error('sem chave')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }))
  await api('/push/subscriptions', { method: 'POST', body: { ...sub.toJSON(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone } })
  return 'on'
}

/** Desliga os lembretes neste aparelho (também usado ao sair da conta). */
export async function disablePush() {
  if (isAndroidApp()) {
    const token = localStorage.getItem(TOKEN_KEY)
    localStorage.removeItem(TOKEN_KEY)
    if (token) await api('/push/subscriptions', { method: 'DELETE', body: { endpoint: token } }).catch(() => {})
    return
  }
  const reg = await navigator.serviceWorker?.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await api('/push/subscriptions', { method: 'DELETE', body: { endpoint: sub.endpoint } }).catch(() => {})
  await sub.unsubscribe().catch(() => {})
}

type NativeHandlers = { open: (url: string) => void; show: (title: string) => void }
let handlers: NativeHandlers | null = null

function listenNative() {
  if (!handlers) return
  const h = handlers
  // Toque na notificação: abre a tela certa
  PushNotifications.addListener('pushNotificationActionPerformed', (a) => h.open(String(a.notification.data?.url || '/')))
  // Com o app aberto o Android não mostra a notificação: vira um aviso na tela
  PushNotifications.addListener('pushNotificationReceived', (n) => h.show(n.title || n.body || ''))
}

/** App Android: liga o toque na notificação e o aviso com o app aberto (chamado uma vez, dentro das rotas) */
export function listenNativePush(next: NativeHandlers) {
  if (!isAndroidApp()) return () => {}
  handlers = next
  PushNotifications.removeAllListeners().then(listenNative)
  return () => {
    handlers = null
    PushNotifications.removeAllListeners()
  }
}
