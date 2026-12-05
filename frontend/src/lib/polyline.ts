/**
 * Percurso do GPS: distância entre pontos, linha compactada (polyline do Google, 5 casas)
 * e versão simplificada para listas, mural e stories.
 */
export type LatLng = [number, number]

/** Distância em metros entre dois pontos (fórmula de Haversine) */
export function meters(a: LatLng, b: LatLng) {
  const R = 6371000
  const rad = Math.PI / 180
  const dLat = (b[0] - a[0]) * rad
  const dLng = (b[1] - a[1]) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

function encodeValue(v: number) {
  let n = v < 0 ? ~(v << 1) : v << 1
  let out = ''
  while (n >= 0x20) {
    out += String.fromCharCode((0x20 | (n & 0x1f)) + 63)
    n >>= 5
  }
  return out + String.fromCharCode(n + 63)
}

export function encode(points: LatLng[]) {
  let lat = 0
  let lng = 0
  let out = ''
  for (const [a, b] of points) {
    const la = Math.round(a * 1e5)
    const lo = Math.round(b * 1e5)
    out += encodeValue(la - lat) + encodeValue(lo - lng)
    lat = la
    lng = lo
  }
  return out
}

export function decode(str: string): LatLng[] {
  const points: LatLng[] = []
  let i = 0
  let lat = 0
  let lng = 0
  const next = () => {
    let shift = 0
    let result = 0
    let byte: number
    do {
      byte = str.charCodeAt(i++) - 63
      result |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20 && i < str.length + 1)
    return result & 1 ? ~(result >> 1) : result >> 1
  }
  while (i < str.length) {
    lat += next()
    lng += next()
    points.push([lat / 1e5, lng / 1e5])
  }
  return points
}

/** Tira pontos que quase não mudam o desenho (Douglas-Peucker), até ~`max` pontos */
export function simplify(points: LatLng[], max = 150): LatLng[] {
  if (points.length <= max) return points
  let tolerance = 1 // metros
  let out = points
  while (out.length > max && tolerance < 5000) {
    out = douglasPeucker(points, tolerance)
    tolerance *= 1.6
  }
  return out
}

function douglasPeucker(points: LatLng[], tolerance: number): LatLng[] {
  const keep = new Uint8Array(points.length)
  keep[0] = keep[points.length - 1] = 1
  const stack: [number, number][] = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    let far = -1
    let dist = 0
    for (let i = a + 1; i < b; i++) {
      const d = offLine(points[i], points[a], points[b])
      if (d > dist) {
        dist = d
        far = i
      }
    }
    if (far > 0 && dist > tolerance) {
      keep[far] = 1
      stack.push([a, far], [far, b])
    }
  }
  return points.filter((_, i) => keep[i])
}

/** Distância (m, aproximada) do ponto `p` à reta a–b */
function offLine(p: LatLng, a: LatLng, b: LatLng) {
  const k = Math.cos((a[0] * Math.PI) / 180) // longitude encolhe longe do equador
  const [x, y] = [(p[1] - a[1]) * k, p[0] - a[0]]
  const [dx, dy] = [(b[1] - a[1]) * k, b[0] - a[0]]
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, (x * dx + y * dy) / len)) : 0
  return Math.hypot(x - t * dx, y - t * dy) * 111320
}
