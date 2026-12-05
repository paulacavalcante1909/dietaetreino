import type { LatLng } from '../lib/polyline'

/**
 * Só o desenho do percurso (sem mapa por baixo): leve, não depende de internet e serve para listas,
 * mural e stories. Início em verde, fim na cor do app.
 */
export function RouteDrawing({ points, className = '', stroke = 'var(--color-primary)', width = 4, markers = true }: { points: LatLng[]; className?: string; stroke?: string; width?: number; markers?: boolean }) {
  if (points.length < 2) return <div className={className} />
  const W = 100
  const k = Math.cos((points[0][0] * Math.PI) / 180) // longitude encolhe longe do equador
  const xs = points.map((p) => p[1] * k)
  const ys = points.map((p) => -p[0])
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const span = Math.max(maxX - minX, maxY - minY) || 1
  const pad = 8
  const scale = (W - pad * 2) / span
  const ox = pad + (W - pad * 2 - (maxX - minX) * scale) / 2
  const oy = pad + (W - pad * 2 - (maxY - minY) * scale) / 2
  const xy = xs.map((x, i) => [ox + (x - minX) * scale, oy + (ys[i] - minY) * scale])
  const d = xy.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('')
  const [s, e] = [xy[0], xy[xy.length - 1]]
  return (
    <svg viewBox={`0 0 ${W} ${W}`} preserveAspectRatio="xMidYMid meet" className={className} role="img" aria-label="Percurso">
      <path d={d} fill="none" stroke={stroke} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ strokeWidth: width }} />
      {markers && (
        <>
          <circle cx={s[0]} cy={s[1]} r={2.2} fill="#22c55e" stroke="white" strokeWidth={0.8} />
          <circle cx={e[0]} cy={e[1]} r={2.2} fill={stroke} stroke="white" strokeWidth={0.8} />
        </>
      )}
    </svg>
  )
}
