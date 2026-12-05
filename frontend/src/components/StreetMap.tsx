import 'maplibre-gl/dist/maplibre-gl.css'
import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { useEffect, useRef } from 'react'
import type { LatLng } from '../lib/polyline'

// O mapa procura o seu ajudante (worker) ao lado do próprio arquivo; empacotado pelo Vite, ele fica em outro lugar
maplibregl.setWorkerUrl(workerUrl)

/**
 * Percurso sobre o mapa de ruas (OpenFreeMap, dados do OpenStreetMap: gratuito e sem cadastro).
 * Carregado só quando aparece. Estilo escuro nos temas escuros.
 */
export default function StreetMap({ points, dark, className = '' }: { points: LatLng[]; dark: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!box.current || points.length < 2) return
    const line = points.map(([lat, lng]) => [lng, lat])
    const bounds = line.reduce((b, p) => b.extend(p as [number, number]), new maplibregl.LngLatBounds(line[0] as [number, number], line[0] as [number, number]))
    const map = new maplibregl.Map({
      container: box.current,
      style: `https://tiles.openfreemap.org/styles/${dark ? 'dark' : 'positron'}`,
      bounds,
      fitBoundsOptions: { padding: 28 },
      interactive: false, // dentro de telas que rolam: só para ver
      attributionControl: { compact: true },
    })
    const color = getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim() || '#ff8a3d'
    map.on('load', () => {
      // Crédito do mapa recolhido no ⓘ (abre ao tocar)
      box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
      map.addSource('route', { type: 'geojson', data: { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: line } } })
      map.addLayer({ id: 'route-casing', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.8 } })
      map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': 4 } })
      for (const [p, c] of [[line[0], '#22c55e'], [line[line.length - 1], color]] as const) {
        const dot = document.createElement('span')
        dot.style.cssText = `display:block;width:14px;height:14px;border-radius:50%;background:${c};border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)`
        new maplibregl.Marker({ element: dot }).setLngLat(p as [number, number]).addTo(map)
      }
    })
    return () => map.remove()
  }, [points, dark])
  return <div ref={box} className={className} />
}
