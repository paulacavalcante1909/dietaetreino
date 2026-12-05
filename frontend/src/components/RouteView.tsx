import { lazy, Suspense, useState } from 'react'
import { useTheme } from '../lib/theme'
import type { LatLng } from '../lib/polyline'
import { RouteDrawing } from './RouteDrawing'

const StreetMap = lazy(() => import('./StreetMap'))
const KEY = 'dt_route_view'
const DARK = ['neutro', 'dark']

/** Percurso com a escolha entre o mapa de ruas e só o desenho (guardada no aparelho). */
export function RouteView({ points, className = 'aspect-square' }: { points: LatLng[]; className?: string }) {
  const { theme } = useTheme()
  const [mode, setMode] = useState<'map' | 'line'>(() => (localStorage.getItem(KEY) === 'line' ? 'line' : 'map'))
  const pick = (m: 'map' | 'line') => {
    localStorage.setItem(KEY, m)
    setMode(m)
  }
  return (
    <div className={`relative overflow-hidden rounded-[var(--radius-card)] bg-surface shadow-[0_2px_12px_-4px_rgba(31,23,36,0.08)] ${className}`}>
      {mode === 'map' ? (
        <Suspense fallback={<div className="size-full animate-pulse bg-soft" />}>
          <StreetMap points={points} dark={DARK.includes(theme.id)} className="size-full" />
        </Suspense>
      ) : (
        <RouteDrawing points={points} className="size-full p-2" />
      )}
      <div className="absolute top-2 right-2 flex rounded-full bg-scrim/60 p-0.5 text-xs font-semibold text-white backdrop-blur" role="radiogroup" aria-label="Ver o percurso">
        {([['map', 'Mapa'], ['line', 'Desenho']] as const).map(([k, l]) => (
          <button key={k} role="radio" aria-checked={mode === k} onClick={() => pick(k)} className={`rounded-full px-3 py-1.5 ${mode === k ? 'bg-white text-[#1f2430]' : ''}`}>{l}</button>
        ))}
      </div>
    </div>
  )
}
