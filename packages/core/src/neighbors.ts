import { type Climate, climateDistance } from './climate.ts'
import { miles, type Point, wrapLon } from './geo.ts'

export interface Candidate extends Point {
  id: number
  country: string
  population: number
  climate: Climate | null
  /** National capitals rank as at least a city of a million: city limits often undercount them. */
  capital?: boolean
  /** Has a good article and photos. Unknown until those are looked up. */
  documented?: boolean
}
export interface Origin extends Point { id?: number; climate: Climate | null }
export interface Options { count?: number; slices?: number; perCountry?: number; apartMiles?: number; fromHomeMiles?: number; halfWidth: number }

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/**
 * 0 to 1. Size leads, because a highlight should be a place people know.
 * Everything here is already inside the band, so exact latitude counts for less.
 * Unknown facts are left out of the average, so they neither help nor hurt.
 */
export function score(o: Origin, c: Candidate, halfWidth: number): number {
  const size = Math.max(c.population, c.capital ? 1e6 : 100)
  const parts: [weight: number, value: number][] = [
    [0.5, clamp((Math.log10(size) - 2) / 5)],
    [0.15, 1 - clamp(Math.abs(c.lat - o.lat) / halfWidth)],
  ]
  if (o.climate && c.climate) parts.push([0.2, clamp(climateDistance(o.climate, c.climate) / 2.5)])
  if (c.documented !== undefined) parts.push([0.15, c.documented ? 1 : 0])
  const total = parts.reduce((s, [w]) => s + w, 0)
  return parts.reduce((s, [w, v]) => s + w * v, 0) / total
}

/**
 * About a dozen highlights spread around the planet: the best of each longitude
 * slice first, then the best of the rest, never more than two per country unless the
 * band has too few countries to fill the list. Returned heading east from the origin.
 */
export function chooseNeighbors<T extends Candidate>(o: Origin, places: T[], opt: Options): T[] {
  const { count = 12, slices = 12, perCountry = 2, apartMiles = 100, fromHomeMiles = 150, halfWidth } = opt
  const width = 360 / slices
  // Slices are centered on the origin, so its own surroundings are one slice.
  const slice = (p: Point) => Math.floor((wrapLon(p.lon - o.lon + width / 2) + 180) / width)
  const ranked = places
    .filter((p) => p.id !== o.id && miles(o, p) >= fromHomeMiles)
    .map((p) => ({ p, s: score(o, p, halfWidth) }))
    .sort((a, b) => b.s - a.s || a.p.id - b.p.id)
    .map((r) => r.p)

  const chosen: T[] = []
  const tally = (same: (q: T) => boolean) => chosen.filter(same).length
  const take = (cap: number, perSlice: number) => {
    for (const p of ranked) {
      if (chosen.length >= count) return
      if (tally((q) => q.country === p.country) >= cap || tally((q) => slice(q) === slice(p)) >= perSlice) continue
      if (chosen.every((q) => miles(p, q) >= apartMiles)) chosen.push(p)
    }
  }
  take(perCountry, 1) // the best of every slice
  take(perCountry, 3) // then the best of what is left, still spread out
  for (let cap = perCountry; chosen.length < count && cap <= count; cap++) take(cap, count)
  const east = (p: Point) => (((p.lon - o.lon) % 360) + 360) % 360
  return chosen.sort((a, b) => east(a) - east(b))
}

/** Band half-widths to try, in degrees, when the first is nearly empty. */
export const WIDEN = [0.5, 1, 2, 3, 5, 8]
