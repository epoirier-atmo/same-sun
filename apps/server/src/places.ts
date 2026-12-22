import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { type Candidate, chooseNeighbors, type Climate, insideRings, type Origin, parseCoordinates, type Point, type Ring, WIDEN } from '@same-sun/core'

export interface Place extends Candidate {
  name: string
  kind: string
  countryName: string | null
  admin: string | null
  elevationM: number | null
  /** Null when no source gives one. `population` is 0 then, for ranking only. */
  knownPopulation: number | null
  timeZone: string | null
  koppen: string | null
  /** For large features: which point stands for the whole. */
  pointNote: string | null
}
type Row = Record<string, string | number | null | Uint8Array>

const DB = fileURLToPath(new URL('../../../data/build/places.db', import.meta.url))

function climateOf(blob: unknown): Climate | null {
  if (!(blob instanceof Uint8Array)) return null
  const v = [...new Float32Array(blob.slice().buffer)].map((x) => Math.round(x * 10) / 10)
  return { tempC: v.slice(0, 12), rainMm: v.slice(12) }
}
const toPlace = (r: Row): Place => ({
  id: r.id as number, name: r.name as string, kind: r.kind as string, capital: r.kind === 'Capital', country: (r.country as string) ?? '', countryName: r.country_name as string | null,
  admin: r.admin as string | null, lat: r.lat as number, lon: r.lon as number, population: (r.population as number) ?? 0, knownPopulation: r.population as number | null,
  elevationM: r.elevation as number | null, timeZone: r.tz as string | null, koppen: r.koppen as string | null, climate: climateOf(r.climate), pointNote: r.point_note as string | null,
})
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function openPlaces(path = DB) {
  if (!existsSync(path)) throw new Error('No place data yet. Run: npm run setup')
  const db = new DatabaseSync(path, { readOnly: true })
  const find = db.prepare(`
    SELECT p.* FROM place_search JOIN place p ON p.id = place_search.rowid
    WHERE place_search MATCH ? ORDER BY p.weight DESC LIMIT 400`)
  const one = db.prepare('SELECT * FROM place WHERE id = ?')
  const inBand = db.prepare('SELECT * FROM place WHERE lat BETWEEN ? AND ? AND major >= ? AND id > 0')
  const tally = db.prepare('SELECT count(*) AS cities, count(DISTINCT country) AS countries FROM place WHERE lat BETWEEN ? AND ? AND major = 1')
  const seas = (db.prepare('SELECT name, rings FROM sea ORDER BY area').all() as { name: string; rings: string }[]).map((s) => ({ name: s.name, rings: JSON.parse(s.rings) as Ring[] }))

  const band = (lat: number, halfWidth: number, majorOnly = true) =>
    (inBand.all(lat - halfWidth, lat + halfWidth, majorOnly ? 1 : 0) as Row[]).map(toPlace)

  return {
    close: () => db.close(),
    get(id: number): Place | null {
      const r = one.get(id) as Row | undefined
      return r ? toPlace(r) : null
    },

    /** Suggestions while typing. Coordinates come back as a point, not a place. */
    search(text: string, limit = 8): { point: Point | null; places: Place[] } {
      const point = parseCoordinates(text)
      if (point) return { point, places: [] }
      const words = text.match(/[\p{L}\p{N}]+/gu)
      if (!words) return { point: null, places: [] }
      const quoted = words.map((w) => `"${w}"`)
      // The last word may be unfinished. The first must be part of a name, not only a country.
      const query = `{name other} : ${quoted[0]}* ${quoted.slice(1).map((q) => `AND ${q}*`).join(' ')}`
      const wanted = plain(words.join(' '))
      const hits = (find.all(query) as Row[])
        .map((r) => {
          const name = plain(String(r.name)).replace(/[^\p{L}\p{N}]+/gu, ' ')
          const match = name === wanted || wanted.startsWith(`${name} `) ? 2 : name.startsWith(wanted) ? 0.8 : name.split(' ').some((w) => w.startsWith(plain(words[0]))) ? 0.3
            : plain(String(r.other ?? '')).split('|').some((o) => o.startsWith(wanted)) ? 0.2 : 0
          return { r, match, rank: match + (r.weight as number) }
        })
        .sort((a, b) => b.rank - a.rank)
      // A word buried inside some other name is only worth showing when nothing better matched.
      const good = hits.filter((h) => h.match > 0)
      const places = (good.length ? good : hits)
        .slice(0, limit)
        .map(({ r }) => toPlace(r))
      return { point: null, places }
    },

    band,
    /** The headline numbers: towns over 15,000 people, and capitals. */
    count: (lat: number, halfWidth = WIDEN[0]) => tally.get(lat - halfWidth, lat + halfWidth) as { cities: number; countries: number },

    /**
     * The highlights for a line. Tries larger towns first, then small ones,
     * then a wider band. `widened` must be shown to the user when true.
     */
    neighbors(origin: Origin, halfWidth = WIDEN[0], count = 12) {
      const widths = [halfWidth, ...WIDEN.filter((w) => w > halfWidth)]
      let used = halfWidth, chosen: Place[] = []
      for (const w of widths) {
        used = w
        for (const major of [true, false]) {
          chosen = chooseNeighbors(origin, band(origin.lat, w, major), { halfWidth: w, count })
          if (chosen.length >= count) return { places: chosen, halfWidth: w, widened: w > halfWidth }
        }
      }
      return { places: chosen, halfWidth: used, widened: used > halfWidth }
    },

    /** The smallest named sea or ocean around a point. Null on land. */
    seaAt: (p: Point) => seas.find((s) => insideRings(p, s.rings))?.name ?? null,
  }
}
