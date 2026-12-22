export interface Point { lat: number; lon: number }

const RAD = Math.PI / 180
const EARTH_MILES = 3958.8

/** Longitude in [-180, 180). */
export const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180

export function miles(a: Point, b: Point): number {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_MILES * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The ancient Greek names for where you stand on the globe. */
export function relatives(p: Point) {
  const across = wrapLon(p.lon + 180)
  return {
    perioikoi: { lat: p.lat, lon: across },
    antoikoi: { lat: -p.lat, lon: p.lon },
    antipodes: { lat: -p.lat, lon: across },
  }
}

export type Ring = [number, number][]
/** Even-odd test against GeoJSON polygon rings (longitude first). */
export function insideRings(p: Point, rings: Ring[]): boolean {
  let inside = false
  for (const r of rings)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j]
      if (yi > p.lat !== yj > p.lat && p.lon < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi) inside = !inside
    }
  return inside
}
