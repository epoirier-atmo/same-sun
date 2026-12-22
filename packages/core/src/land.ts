// The arithmetic behind the lay of the land: where a place is on a square world
// map, which tiles cover a view, and how to turn heights and shapes into paint.
import type { Point } from './geo.ts'

const RAD = Math.PI / 180
const EQUATOR_M = 40_075_016.686, MILE_M = 1609.344
/** The map ends here. So do the tiles. */
export const LAST_LAT = 85.05

/** Web Mercator, with the whole world from 0 to 1 and north at the top. */
export interface Spot { x: number; y: number }
export const toMap = (p: Point): Spot => ({ x: (p.lon + 180) / 360, y: (1 - Math.asinh(Math.tan(Math.max(-LAST_LAT, Math.min(LAST_LAT, p.lat)) * RAD)) / Math.PI) / 2 })
export const fromMap = (s: Spot): Point => ({ lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * s.y))) / RAD, lon: s.x * 360 - 180 })
/** Miles in one whole map width, at this height on the map. */
export const mapMiles = (y: number) => (EQUATOR_M * Math.cos(fromMap({ x: 0, y }).lat * RAD)) / MILE_M

export interface Rect { x0: number; y0: number; x1: number; y1: number }
export interface Tile { /** Not wrapped, so it says where to draw. */ x: number; y: number; /** As the server knows it. */ col: number }
export function tilesFor(r: Rect, z: number): Tile[] {
  const n = 2 ** z, out: Tile[] = []
  for (let y = Math.max(0, Math.floor(r.y0 * n)); y <= Math.min(n - 1, Math.ceil(r.y1 * n) - 1); y++)
    for (let x = Math.floor(r.x0 * n); x <= Math.ceil(r.x1 * n) - 1; x++) out.push({ x, y, col: ((x % n) + n) % n })
  return out
}
/** The tile zoom at which one tile is about `size` of `pixel` wide. */
export const tileZoom = (pixel: number, size: number, most: number, least = 0) => Math.max(least, Math.min(most, Math.round(Math.log2(1 / (pixel * size)))))

/** Half a zoom step between paintings, so brush strokes keep nearly the same size. */
export const levelOf = (k: number) => Math.round(Math.log2(k) * 2)
export const levelScale = (level: number) => 2 ** (level / 2)

/** The shore of the Dead Sea, the lowest dry land there is, is near -440. Anything well below that is a fault in the data. */
export const LOWEST_LAND = -500
/** Terrarium tiles keep height in the three color channels. Meters. */
export const terrarium = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768

const FEET = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000], METERS = [2, 5, 10, 20, 25, 50, 100, 200, 250, 500]
/** Height between contour lines, for about ten of them in a view. In meters. */
export function contourStep(relief: number, metric: boolean): number {
  const list = metric ? METERS : FEET, one = metric ? 1 : 1 / 3.28084
  return (list.find((s) => relief / (s * one) <= 10) ?? list.at(-1)!) * one
}
/** Flat country needs help to show any shape at all, up to a point. */
export const steeper = (relief: number) => Math.min(14, Math.max(1.1, 900 / Math.max(relief, 25)))

/** The lowest and highest ground, leaving out the last few percent on each side. */
export function spread(heights: number[]): { low: number; top: number } | null {
  if (!heights.length) return null
  const s = Float64Array.from(heights).sort()
  return { low: s[Math.floor((s.length - 1) * 0.03)], top: s[Math.ceil((s.length - 1) * 0.97)] }
}

/** Pixels to the edge of a drawn shape, positive inside. `cover` is 0 to 255. Within 8%, and quick. */
export function edgeDistance(cover: Uint8ClampedArray | Uint8Array, w: number, h: number, stride = 1, offset = 0): Float32Array {
  const d = new Float32Array(w * h), far = 1e4, at = (i: number) => cover[i * stride + offset]
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const a = at(i), on = a > 127
    if (a > 0 && a < 255) d[i] = Math.abs(a / 255 - 0.5)
    else d[i] = (x > 0 && at(i - 1) > 127 !== on) || (x < w - 1 && at(i + 1) > 127 !== on) || (y > 0 && at(i - w) > 127 !== on) || (y < h - 1 && at(i + w) > 127 !== on) ? 0.5 : far
  }
  const D = Math.SQRT2
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    let v = d[i]
    if (x > 0) v = Math.min(v, d[i - 1] + 1)
    if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + D); if (x < w - 1) v = Math.min(v, d[i - w + 1] + D) }
    d[i] = v
  }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) {
    let v = d[i]
    if (x < w - 1) v = Math.min(v, d[i + 1] + 1)
    if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + D); if (x > 0) v = Math.min(v, d[i + w - 1] + D) }
    d[i] = v
  }
  for (let i = 0; i < d.length; i++) if (at(i) <= 127) d[i] = -d[i]
  return d
}

/** A 16 bit float, as graphics cards read them. */
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer)
export function toHalf(v: number): number {
  f32[0] = v
  const b = u32[0], sign = (b >>> 16) & 0x8000, e = ((b >>> 23) & 255) - 112, m = (b >>> 13) & 1023
  return e <= 0 ? sign : e >= 31 ? sign | 0x7bff : sign | (e << 10) | m
}

export type NameKind = 'town' | 'water' | 'river' | 'park' | 'peak'
export interface MapName extends Spot { text: string; kind: NameKind; /** Lower comes first. */ rank: number; /** Meters, for peaks. */ height?: number }
const TOWNS: Record<string, number> = { city: 0, town: 100, village: 200, island: 250, suburb: 260, hamlet: 320, quarter: 330, neighbourhood: 340 }
/** What a label on the map says and how much it matters, or null when there is nothing to show. */
export function mapName(layer: string, props: Record<string, string | number | boolean>): Omit<MapName, 'x' | 'y'> | null {
  // The interface is in English, so a name needs a spelling its readers can read.
  const text = [props['name:en'], props.name_en, props['name:latin'], props.name_int, props.name].find((n): n is string => typeof n === 'string' && /^[\p{Script=Latin}\p{N}\p{P}\s]+$/u.test(n) && /\p{L}/u.test(n))?.replace(/\s*\([^)]*\)$/, '') // Orange Lake (Alachua County, Florida)
  if (!text || text.length > 44) return null
  const place = String(props.class ?? ''), own = Math.min(40, Number(props.rank ?? 20))
  if (layer === 'place') return place in TOWNS ? { text, kind: 'town', rank: TOWNS[place] + own } : null
  if (layer === 'water_name') return { text, kind: 'water', rank: (place === 'lake' ? 130 : 60) + own }
  if (layer === 'waterway') return place === 'river' ? { text, kind: 'river', rank: 190 } : null
  if (layer === 'park') return { text, kind: 'park', rank: 175 + own }
  if (layer === 'mountain_peak') return { text, kind: 'peak', rank: 205 + own, ...(typeof props.ele === 'number' && { height: props.ele }) }
  return null
}

export type Box = [number, number, number, number]
/** Which labels fit without touching, first come first served. Each may bring a few places it could go. Answers with the one it got, or -1. */
export function fitBoxes(wishes: Box[][], room: Box, taken: Box[] = [], most = Infinity, gap = 7): number[] {
  const used = [...taken]
  let n = 0
  return wishes.map((boxes) => {
    if (n >= most) return -1
    const i = boxes.findIndex((b) => b[0] >= room[0] && b[1] >= room[1] && b[2] <= room[2] && b[3] <= room[3] && !used.some((u) => b[0] - gap < u[2] && u[0] < b[2] + gap && b[1] - gap / 2 < u[3] && u[1] < b[3] + gap / 2))
    if (i >= 0) { used.push(boxes[i]); n++ }
    return i
  })
}

/** A round distance that fits in `room` pixels. */
export function scaleBar(milesPerPixel: number, room: number, metric: boolean): { text: string; pixels: number } {
  const per = metric ? milesPerPixel * 1.609344 : milesPerPixel, unit = metric ? 'km' : 'mile'
  const n = [500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1].find((v) => v / per <= room) ?? 0.1
  return { text: metric ? `${n} km` : n === 1 ? '1 mile' : `${n} ${unit}s`, pixels: n / per }
}

/** Where the line runs, seen from the place. */
export function lineFromPlace(line: number, lat: number, distance: (miles: number) => string): string {
  const miles = Math.abs(line - lat) * 69
  return miles < 0.5 ? 'runs right through it' : `passes ${miles < 1.5 ? 'about a mile' : distance(Math.round(miles))} to the ${line > lat ? 'north' : 'south'}`
}
