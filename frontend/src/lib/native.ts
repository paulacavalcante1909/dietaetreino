import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

/**
 * App nativo de teste (Capacitor, iPhone e Android). As telas são as mesmas do site;
 * aqui fica só o que muda dentro do app: sem instalar pela tela de início, sem atualização
 * do PWA (o app já abre a versão no ar) e a cor do texto da barra de status.
 */
export const isNative = () => Capacitor.isNativePlatform()

/** Texto claro na barra de status sobre fundo escuro, escuro sobre fundo claro */
export function setStatusBarFor(background: string) {
  if (!isNative()) return
  const hex = background.replace('#', '')
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16))
  const dark = 0.299 * r + 0.587 * g + 0.114 * b < 140
  SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {})
}
