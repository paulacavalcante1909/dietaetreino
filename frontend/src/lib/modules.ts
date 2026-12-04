import { useAuth } from './auth'
import type { User } from './types'

/** Partes do app que dá para ligar e desligar (primeiro acesso e Ajustes). Desligar só esconde. */
export type Module = 'food' | 'workouts' | 'weight' | 'groups' | 'fasting'

export const MODULES: { key: Module; emoji: string; label: string; hint: string }[] = [
  { key: 'food', emoji: '🍽️', label: 'Alimentação', hint: 'Refeições, calorias, macros e água' },
  { key: 'workouts', emoji: '💪', label: 'Treinos', hint: 'Fichas, cardio e meta da semana' },
  { key: 'weight', emoji: '⚖️', label: 'Peso', hint: 'Pesagens, meta e seu rumo' },
  { key: 'groups', emoji: '🏆', label: 'Grupos', hint: 'Desafios com amigos · usa Treinos' },
  { key: 'fasting', emoji: '⏱️', label: 'Jejum', hint: 'Jejum intermitente · usa Alimentação' },
]

/** Só funciona com outro módulo (o servidor aplica a mesma regra) */
const NEEDS: Partial<Record<Module, Module>> = { groups: 'workouts', fasting: 'food' }

/** Liga/desliga levando junto o que depende: ligar Grupos liga Treinos; desligar Treinos desliga Grupos. */
export function toggleModule(list: Module[], m: Module): Module[] {
  const set = new Set(list)
  if (set.has(m)) {
    set.delete(m)
    for (const [k, need] of Object.entries(NEEDS)) if (need === m) set.delete(k as Module)
  } else {
    set.add(m)
    const need = NEEDS[m]
    if (need) set.add(need)
  }
  return MODULES.map((x) => x.key).filter((k) => set.has(k))
}

/** Módulos ligados; sem escolha feita (contas antigas), todos */
export const modulesOf = (user: User | null | undefined): Module[] => user?.modules ?? MODULES.map((m) => m.key)

/** `has('food')`: a pessoa usa essa parte do app? */
export function useModules() {
  const { user } = useAuth()
  const list = modulesOf(user)
  return {
    list,
    has: (m: Module) => list.includes(m),
    chosen: !!user?.modules,
    /** Só Peso: a tela inicial é o próprio Progresso (sem aba repetida na barra) */
    onlyWeight: list.length === 1 && list[0] === 'weight',
  }
}
