import { climateDistance, formatLat, formatLon, isMirror, miles, openAtlas, type Place, type PlaceName, type Point, relatives, toMap, WIDEN, WIKI_ID } from '@same-sun/core'
import { groundAlong } from './ground'
import { create } from 'zustand'
import { getArticle } from './live'
import { closeLand, openLand } from './land/land'
import { landArea } from './scene/layout'
import { asset, type Dot, scene } from './scene/state'
import { arrive, backToLine, backToOpening, beginTale, beside, besideView, descend, endTale, nightfall, unroll, visit } from './scene/timelines'

export const atlas = openAtlas(async (name) => {
  const r = await fetch(asset(`data/${name}.json`))
  if (!r.ok) throw new Error(`${name} answered ${r.status}`)
  return r.json()
})

/** A place, or a bare point on the map with what is known about it. Landmarks are points with a name. */
export interface Spot extends Place {
  bare?: { sea: string | null; near: { place: Place; miles: number } | null }
}
export const LINE_WIDTH = WIDEN[0]

interface Journey {
  view: 'opening' | 'line' | 'place' | 'compare' | 'report' | 'relatives' | 'walk' | 'land' | 'made'
  origin: Spot | null
  focus: Spot | null
  halfWidth: number
  /** The band really used, and whether it had to grow past the one asked for. */
  used: number
  widened: boolean
  /** How far the mirror search had to reach. */
  mirrorUsed: number
  line: Place[]
  mirror: Place[]
  /** Everyone in the band. Null while loading. */
  all: Place[] | null
  error: string | null
}
export const useJourney = create<Journey>(() => ({ view: 'opening', origin: null, focus: null, halfWidth: LINE_WIDTH, used: LINE_WIDTH, widened: false, mirrorUsed: LINE_WIDTH, line: [], mirror: [], all: null, error: null }))
const get = useJourney.getState, set = useJourney.setState
const NO_DATA = 'The place data could not be loaded. Check your connection and try again.'

export async function barePoint(p: Point): Promise<Spot> {
  const [sea, around] = await Promise.all([atlas.seaAt(p).catch(() => null), atlas.band(p.lat, 1.5, true)])
  let near: { place: Place; miles: number } | null = null
  for (const place of around) { const d = miles(p, place); if (!near || d < near.miles) near = { place, miles: d } }
  return {
    ...p, id: 0, name: `${formatLat(p.lat)}, ${formatLon(p.lon)}`, kind: 'Point', country: '', countryName: null, admin: null, population: 0, knownPopulation: null,
    climate: null, elevationM: null, timeZone: null, koppen: null, pointNote: null, bare: { sea, near: near && near.miles < 100 ? near : null },
  }
}

function placeDots(growing = false) {
  const { origin, line, mirror, focus } = get()
  if (!origin) return
  const old = new Map(scene.dots.map((d) => [d.id, d]))
  const dot = (p: Place, kind: Dot['kind']): Dot => {
    const was = growing ? old.get(p.id) : undefined
    return { id: p.id, name: p.name, lat: p.lat, lon: p.lon, kind, open: was?.open ?? 0, size: was?.size ?? (kind === 'home' ? 0.8 : 0.4) }
  }
  const dots = [dot(origin, 'home'), ...line.map((p) => dot(p, 'line')), ...mirror.map((p) => dot(p, 'mirror'))]
  if (focus && !dots.some((d) => d.id === focus.id)) dots.push(dot(focus, Math.abs(focus.lat - origin.lat) <= Math.abs(focus.lat + origin.lat) ? 'line' : 'mirror'))
  scene.dots = dots
  scene.focus = focus?.id ?? null
  set({}) // labels read the scene, so let them know
}

let turn = 0
async function findLine() {
  const mine = ++turn
  const { origin, halfWidth } = get()
  if (!origin) return
  try {
    const [found, across] = await Promise.all([
      atlas.neighbors(origin, halfWidth),
      atlas.neighbors({ lat: -origin.lat, lon: origin.lon, climate: null }, halfWidth, 4),
    ])
    const all = (await atlas.band(origin.lat, found.halfWidth)).filter((p) => p.id !== origin.id)
    if (mine !== turn) return
    const listed = new Set([origin.id, ...found.places.map((p) => p.id)])
    set({
      line: found.places, used: found.halfWidth, widened: found.widened, mirrorUsed: across.halfWidth, all, error: null,
      mirror: across.places.filter((p) => !listed.has(p.id)),
    })
    placeDots(true)
  } catch { if (mine === turn) set({ error: NO_DATA }) }
}

const ref = (p: Point & { id: number }) => `${p.id}@${p.lat.toFixed(3)},${p.lon.toFixed(3)}`
function address() {
  const { origin, focus, view } = get()
  const hash = view === 'made' ? '#made' : origin ? `#${ref(origin)}${view === 'report' || view === 'relatives' || view === 'walk' ? `/${view}` : view === 'line' || !focus ? '' : `/${ref(focus)}${view === 'compare' || view === 'land' ? `/${view}` : ''}`}` : ''
  if (hash !== location.hash) history.pushState(null, '', hash || location.pathname + location.search)
}

let request = 0
async function find(p: Point & { id: number; name?: string }): Promise<Spot> {
  if (!p.id) return barePoint(p)
  if (p.id >= WIKI_ID) {
    const at = { lat: p.lat, lon: p.lon }
    const [spot, name] = await Promise.all([barePoint(at), p.name ?? getArticle({ ...at, id: p.id, name: '', kind: 'Landmark', country: '', countryName: null, admin: null }).then((a) => a?.title, () => undefined)])
    // Without a connection a shared landmark is still a point on the map.
    return { ...spot, id: p.id, ...(name && { name, kind: 'Landmark' }) }
  }
  const found = await atlas.get(p)
  if (!found) throw new Error('unknown place')
  return found
}

/** Someone picked a place: go there and paint its line. When a link led here, the address is already right. */
export async function choose(p: PlaceName | Point, linked = false) {
  const mine = ++request
  try {
    const origin = await find('id' in p ? { id: p.id, lat: p.lat, lon: p.lon, name: p.name } : { id: 0, lat: p.lat, lon: p.lon })
    if (mine !== request) return
    set({ view: 'line', origin, focus: null, line: [], mirror: [], all: null, halfWidth: LINE_WIDTH, used: LINE_WIDTH, widened: false, error: null })
    placeDots()
    arrive(origin)
    if (!linked) address()
    await findLine()
  } catch { if (mine === request) set({ error: NO_DATA }) }
}
/** Look closer at one place while the line stays the same. */
export function open(p: Spot) {
  request++
  set({ view: 'place', focus: p })
  placeDots(true)
  visit(p)
  address()
}
/** The ground around one place: hills, water, towns, and the line across it. */
export function lookDown(p: Spot) {
  const { origin } = get()
  if (!origin) return
  request++
  const mirror = isMirror(p, origin)
  set({ view: 'land', focus: p })
  placeDots(true)
  openLand(p, toMap({ lat: mirror ? -origin.lat : origin.lat, lon: 0 }).y, mirror, landArea())
  descend(p)
  address()
}
/** Open sea has nothing to show from above, and the map ends short of the poles. */
export const hasGround = (p: Spot) => (!p.bare?.sea || (p.bare.near?.miles ?? 99) < 12) && Math.abs(p.lat) < 84
useJourney.subscribe((s, old) => { if (old.view === 'land' && s.view !== 'land') closeLand() })
/** The story of how this was made. Its page moves the globe while you scroll. */
export function tell() {
  if (get().view === 'made') return
  request++
  before = location.hash === '#made' ? null : location.hash
  set({ view: 'made', error: null })
  beginTale()
  address()
}
let before: string | null = null
/** Back to where the story was opened from. */
export function untell() { if (before !== null) history.back(); else startOver() }
useJourney.subscribe((s, old) => { if (old.view === 'made' && s.view !== 'made') endTale(s.origin) })
/** Two places side by side, one globe each. */
export function compare(p: Spot) {
  const { origin } = get()
  if (!origin || p.id === origin.id) return
  request++
  const from = besideView(origin), to = besideView(p)
  scene.other = { ids: [p.id], lat: p.lat, lon: p.lon, dLat: to.lat - from.lat, dLon: to.lon - from.lon }
  set({ view: 'compare', focus: p })
  placeDots(true)
  beside(origin)
  address()
}
/** Your three relatives, on two globes: this side of the planet, and the far one. */
export function meetRelatives() {
  const { origin } = get()
  if (!origin) return
  request++
  const kin = relatives(origin), across = kin.perioikoi
  scene.other = { ids: [KIN, KIN - 2], ...across, dLat: 0, dLon: 180 }
  set({ view: 'relatives', focus: null })
  const dot = (at: Point, id: number, kind: Dot['kind']): Dot => ({ id, name: '', lat: at.lat, lon: at.lon, kind, open: 0, size: 0.8 })
  placeDots(true)
  scene.dots = [scene.dots[0], dot(kin.perioikoi, KIN, 'line'), dot(kin.antoikoi, KIN - 1, 'mirror'), dot(kin.antipodes, KIN - 2, 'mirror')]
  beside(origin, { lat: 0, lon: origin.lon })
  address()
}
/** Numbers for blooms that are not places: perioikoi, antoikoi, antipodes. */
export const KIN = -1e6
/** Lays the globe flat and walks along the line. */
export async function walk() {
  const { origin } = get()
  if (!origin) return
  const mine = ++request
  try {
    const ground = await groundAlong(origin.lat)
    if (mine !== request) return
    scene.ground = ground
    nightfall(false)
    set({ view: 'walk', focus: null, error: null })
    placeDots(true)
    unroll(origin)
    address()
  } catch { if (mine === request) set({ error: NO_DATA }) }
}
export function report() {
  if (!get().origin) return
  request++
  set({ view: 'report', focus: null })
  address()
}
export function showLine() {
  const { origin } = get()
  if (!origin) return
  set({ view: 'line', focus: null })
  placeDots(true)
  backToLine(origin)
  address()
}
export function startOver() {
  request++; turn++
  set({ view: 'opening', origin: null, focus: null, line: [], mirror: [], all: null, error: null })
  scene.focus = null
  backToOpening()
  address()
}
let waiting: ReturnType<typeof setTimeout>
export function setWidth(halfWidth: number) {
  set({ halfWidth })
  clearTimeout(waiting)
  waiting = setTimeout(findLine, 160)
}

const REF = /^(-?\d+)@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/
function read(text: string | undefined) {
  const m = REF.exec(text ?? '')
  if (!m) return null
  const p = { id: Number(m[1]), lat: Number(m[2]), lon: Number(m[3]) }
  return Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 ? p : null
}
/** Follows the address bar: shared links, and the back button. */
export async function follow() {
  const parts = location.hash.slice(1).split('/'), [home, closer] = parts.map(read)
  if (parts[0] === 'made') { tell(); return }
  if (!home) { if (get().origin || get().view === 'made') startOver(); return }
  const { origin } = get()
  const same = origin && (home.id ? origin.id === home.id : origin.lat === home.lat && origin.lon === home.lon)
  if (!same) await choose(home as PlaceName, true)
  if (closer) { try { const p = await find(closer); (parts[2] === 'compare' ? compare : parts[2] === 'land' && hasGround(p) ? lookDown : open)(p) } catch { set({ error: NO_DATA }) } }
  else if (parts[1] === 'report') report()
  else if (parts[1] === 'relatives') meetRelatives()
  else if (parts[1] === 'walk') await walk()
  else if (same) showLine()
}

/** The month two places differ most, for the "same sun, different worlds" line. */
export function biggestGap(a: Place, b: Place) {
  if (!a.climate || !b.climate || !climateDistance(a.climate, b.climate)) return null
  let month = 0
  for (let m = 1; m < 12; m++) if (Math.abs(a.climate.tempC[m] - b.climate.tempC[m]) > Math.abs(a.climate.tempC[month] - b.climate.tempC[month])) month = m
  return { month, here: a.climate.tempC[month], there: b.climate.tempC[month] }
}
