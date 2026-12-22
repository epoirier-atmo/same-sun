import type { Climate } from './climate.ts'
import { parseCoordinates } from './coords.ts'
import { insideRings, type Point, type Ring, miles } from './geo.ts'
import { type Candidate, chooseNeighbors, type Origin, WIDEN } from './neighbors.ts'

/** Enough to list a place and to find the rest of it. */
export interface PlaceName extends Point {
  id: number
  name: string
  kind: string
  /** Two-letter code. Empty for natural features. */
  country: string
  countryName: string | null
  admin: string | null
}
export interface Place extends PlaceName, Candidate {
  elevationM: number | null
  /** Null when no source gives one. `population` is 0 then, for ranking only. */
  knownPopulation: number | null
  timeZone: string | null
  koppen: string | null
  /** For large features: which point stands for the whole. */
  pointNote: string | null
}

interface NameFile { kinds: string[]; countries: [string, string][]; admins: [string, string][]; id: number[]; n: string[]; k: number[]; c: number[]; a: number[]; y: number[]; x: number[]; w: number[]; o?: string[] }
interface RecordFile extends NameFile { zones: string[]; koppen: string[]; notes: string[]; pop: (number | null)[]; e: (number | null)[]; z: number[]; p: number[]; note: number[]; t: (number[] | null)[]; r: (number[] | null)[] }
interface Index { split: string[]; shards: string[]; lat: string[] }

/** Lowercase, no accents, words separated by single spaces. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Which small-town file a word lives in. Crowded two-letter files are split by the third letter. */
export function shardKey(word: string, split: Set<string>): string {
  const safe = [...word].slice(0, 3).map((c) => (/[a-z0-9]/.test(c) ? c : `-${c.codePointAt(0)!.toString(16)}`))
  while (safe.length < 3) safe.push('_')
  const two = safe[0] + safe[1]
  return split.has(two) ? two + safe[2] : two
}
/** Which file holds a latitude. Small towns are also cut into four by longitude. */
export function latFile(lat: number, smallLon?: number): string {
  const row = Math.max(-90, Math.min(89, Math.floor(lat)))
  return smallLon === undefined ? `${row}` : `${row}s${Math.min(3, Math.floor((smallLon + 180) / 90))}`
}

const nameAt = (f: NameFile, i: number): PlaceName => ({
  id: f.id[i], name: f.n[i], kind: f.kinds[f.k[i]], country: f.countries[f.c[i]][0], countryName: f.countries[f.c[i]][1] || null,
  admin: f.admins[f.a[i]][0] || null, lat: f.y[i] / 1e4, lon: f.x[i] / 1e4,
})
function placeAt(f: RecordFile, i: number): Place {
  const t = f.t[i], r = f.r[i], name = nameAt(f, i)
  const climate: Climate | null = t && r ? { tempC: t.map((v) => v / 10), rainMm: r } : null
  return {
    ...name, climate, capital: name.kind === 'Capital', population: f.pop[i] ?? 0, knownPopulation: f.pop[i], elevationM: f.e[i],
    timeZone: f.zones[f.z[i]] || null, koppen: f.koppen[f.p[i]] || null, pointNote: f.notes[f.note[i]] || null,
  }
}

/** A name file with what typing needs worked out once. */
interface Searchable { file: NameFile; own: string[]; region: string[]; alias: string[] | null }
function searchable(file: NameFile): Searchable {
  const nations = file.countries.map(([code, name]) => plain(`${name} ${code}`)), states = file.admins.map(([name, code]) => plain(`${name} ${code}`)), kinds = file.kinds.map(plain)
  return { file, own: file.n.map(plain), region: file.n.map((_, i) => ` ${states[file.a[i]]} ${nations[file.c[i]]} ${kinds[file.k[i]]}`), alias: file.o ?? null }
}
interface Hit { rank: number; match: number; place: PlaceName }

function scan(s: Searchable, words: string[], hits: Hit[]) {
  const wanted = words.join(' '), starts = words.map((w) => ` ${w}`)
  for (let i = 0; i < s.own.length; i++) {
    const own = s.own[i], name = ` ${own}`, alias = s.alias?.[i] ?? ''
    // The first word must be part of a name, not only a country.
    const inName = name.includes(starts[0])
    if (!inName && !(alias && ` ${alias.replaceAll('|', ' ')}`.includes(starts[0]))) continue
    const text = `${name} ${alias.replaceAll('|', ' ')}${s.region[i]}`
    if (!starts.every((w) => text.includes(w))) continue
    const match = own === wanted || wanted.startsWith(`${own} `) ? 2 : own.startsWith(wanted) ? 0.8 : inName ? 0.3 : `|${alias}`.includes(`|${wanted}`) ? 0.2 : 0
    hits.push({ match, rank: match + s.file.w[i] / 100, place: nameAt(s.file, i) })
  }
}

/** Reads the static files made by `npm run setup`. `load` fetches one by name, such as "lat/29". */
export function openAtlas(load: (name: string) => Promise<unknown>) {
  const kept = new Map<string, Promise<unknown>>()
  function file<T>(name: string): Promise<T> {
    let p = kept.get(name)
    if (!p) {
      p = load(name)
      kept.set(name, p)
      p.catch(() => kept.delete(name)) // so a dropped connection can be retried
    }
    return p as Promise<T>
  }
  const index = () => file<Index>('index')
  const ready = new Map<string, Promise<Searchable>>()
  function names(name: string): Promise<Searchable> {
    let p = ready.get(name)
    if (!p) {
      p = file<NameFile>(name).then(searchable)
      ready.set(name, p)
      p.catch(() => ready.delete(name))
    }
    return p
  }
  /** Old names and other spellings are nice to have, so typing never waits for them. */
  let aliases: Promise<unknown> | null = null
  const addAliases = () => (aliases ??= Promise.all([names('names'), file<string[]>('aliases')]).then(([s, a]) => { s.alias = a }).catch(() => { aliases = null }))

  async function band(lat: number, halfWidth: number, small = false): Promise<Place[]> {
    const { lat: have } = await index()
    const wanted: string[] = []
    for (let row = Math.floor(Math.max(-90, lat - halfWidth)); row <= Math.min(89, Math.floor(lat + halfWidth)); row++)
      for (const f of small ? [`${row}`, 0, 1, 2, 3].map((q, i) => (i ? `${row}s${q}` : `${row}`)) : [`${row}`]) if (have.includes(f)) wanted.push(f)
    const files = await Promise.all(wanted.map((f) => file<RecordFile>(`lat/${f}`)))
    const lo = (lat - halfWidth) * 1e4, hi = (lat + halfWidth) * 1e4
    return files.flatMap((f) => f.id.flatMap((id, i) => (id > 0 && f.y[i] >= lo && f.y[i] <= hi ? [placeAt(f, i)] : [])))
  }

  return {
    /** Fetches what typing needs, ahead of the first key press. */
    warm: () => Promise.all([names('names'), index()]).then(() => { void addAliases() }),
    /** Resolves when old names and other spellings can be searched too. */
    warmAliases: () => addAliases(),

    /** Suggestions while typing. Coordinates come back as a point, not a place. */
    async search(text: string, limit = 8): Promise<{ point: Point | null; places: PlaceName[] }> {
      const point = parseCoordinates(text)
      if (point) return { point, places: [] }
      const words = plain(text).split(' ').filter(Boolean)
      if (!words.length) return { point: null, places: [] }
      const hits: Hit[] = []
      scan(await names('names'), words, hits)
      if (words[0].length > 2 || words.length > 1) {
        const { split, shards } = await index()
        const key = shardKey(words[0], new Set(split))
        // Without the small towns the well-known places still answer.
        if (shards.includes(key)) await names(`names/${key}`).then((s) => scan(s, words, hits), () => {})
      }
      hits.sort((a, b) => b.rank - a.rank)
      // A word buried inside some other name is only worth showing when nothing better matched.
      const good = hits.filter((h) => h.match > 0)
      return { point: null, places: (good.length ? good : hits).slice(0, limit).map((h) => h.place) }
    },

    /** The full record behind a name. Needs the position, which says which file to open. */
    async get(ref: Point & { id: number }): Promise<Place | null> {
      const { lat } = await index()
      for (const f of [latFile(ref.lat), latFile(ref.lat, ref.lon)]) {
        if (!lat.includes(f)) continue
        const r = await file<RecordFile>(`lat/${f}`), i = r.id.indexOf(ref.id)
        if (i >= 0) return placeAt(r, i)
      }
      return null
    },

    /** Towns over 15,000 people and capitals near a latitude, or every town with `small`. */
    band,

    /**
     * The highlights for a line. Tries larger towns first, then small ones,
     * then a wider band. `widened` must be shown to the user when true.
     */
    async neighbors(origin: Origin, halfWidth = WIDEN[0], count = 12) {
      let used = halfWidth, chosen: Place[] = []
      for (const w of [halfWidth, ...WIDEN.filter((v) => v > halfWidth)]) {
        used = w
        for (const small of [false, true]) {
          chosen = chooseNeighbors(origin, await band(origin.lat, w, small), { halfWidth: w, count })
          if (chosen.length >= count) return { places: chosen, halfWidth: w, widened: w > halfWidth }
        }
      }
      return { places: chosen, halfWidth: used, widened: used > halfWidth }
    },

    /** The closest town of 15,000 people or more, or capital, however far away. */
    async nearestTown(p: Point): Promise<{ place: PlaceName; miles: number } | null> {
      const { file: f } = await names('names')
      let best = -1, far = Infinity
      for (let i = 0; i < f.n.length; i++) {
        if (f.id[i] <= 0) continue
        const d = miles(p, { lat: f.y[i] / 1e4, lon: f.x[i] / 1e4 })
        if (d < far) { far = d; best = i }
      }
      return best < 0 ? null : { place: nameAt(f, best), miles: far }
    },

    /** The smallest named sea or ocean around a point. Null on land. */
    seaAt: async (p: Point) => (await file<{ name: string; rings: Ring[] }[]>('seas')).find((s) => insideRings(p, s.rings))?.name ?? null,
  }
}
export type Atlas = ReturnType<typeof openAtlas>
