import type { CapacitorConfig } from '@capacitor/cli'

/**
 * App de teste (iPhone e Android), fora das lojas.
 * As telas vêm do site no ar: o que for publicado aparece no app sem reinstalar.
 * Reinstalar só quando mudar algo do celular (plugins, permissões, ícone).
 */
const config: CapacitorConfig = {
  appId: 'br.com.agenciapaulacavalcante.dietaetreino',
  appName: 'Dieta & Treino',
  webDir: 'dist',
  backgroundColor: '#141518',
  server: {
    url: 'https://dietaetreino.agenciapaulacavalcante.com.br',
  },
  // As margens do entalhe e da barra de baixo já são tratadas pelo CSS (safe-area)
  ios: { contentInset: 'never' },
  // GPS com a tela apagada: sem isso o Android para de mandar a localização depois de ~5 min
  android: { useLegacyBridge: true },
}

export default config
