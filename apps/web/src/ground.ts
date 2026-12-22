import { type Point, type Profile, readRow, seaAlong, type Stretch, stretches, WALK_COLS, WALK_ROWS, walkFile, type WalkNames } from '@same-sun/core'
import { asset, type Ground } from './scene/state'

const kept = new Map<string, Promise<unknown>>()
function once<T>(name: string, read: (r: Response) => Promise<T>): Promise<T> {
  let p = kept.get(name) as Promise<T> | undefined
  if (!p) {
    p = fetch(asset(`walk/${name}`)).then((r) => { if (!r.ok || r.headers.get('content-type')?.includes('text/html')) throw new Error(`walk/${name} is missing`); return read(r) })
    kept.set(name, p)
    p.catch(() => kept.delete(name))
  }
  return p
}
const row = async (lat: number): Promise<Profile> => readRow(await once(walkFile(lat), (r) => r.arrayBuffer()), lat)

/** Rounds off single cells, which would be thinner than a brush stroke. `wide` is in cells of 5 arc-minutes. */
function soften(v: Float32Array, wide: number): Float32Array {
  const out = new Float32Array(v.length), k = Array.from({ length: wide * 4 + 1 }, (_, i) => Math.exp(-((i - wide * 2) ** 2) / (2 * wide * wide))), all = k.reduce((a, b) => a + b)
  for (let i = 0; i < v.length; i++) { let s = 0; for (let j = 0; j < k.length; j++) s += k[j] * v[(i + j - wide * 2 + v.length) % v.length]; out[i] = s / all }
  return out
}
/** Ground above the sea keeps its peaks: each column takes the highest neighbor before it is softened. */
function shape(p: Profile): Float32Array {
  const up = new Float32Array(WALK_COLS)
  for (let i = 0; i < WALK_COLS; i++) for (let j = -3; j <= 3; j++) { const c = (i + j + WALK_COLS) % WALK_COLS; if (p.land[c]) up[i] = Math.max(up[i], p.height[c]) }
  return soften(up, 5)
}
/** The line, and two ridges 70 and 150 miles to the north of it. */
export async function groundAlong(lat: number): Promise<Ground & { line: Profile }> {
  const up = (d: number) => Math.min(89.99, lat + d / WALK_ROWS)
  const [line, a, b] = await Promise.all([row(Math.min(89.99, lat)), row(up(12)), row(up(26))])
  const cells = new Float32Array(WALK_COLS * 4)
  const [near, middle, far] = [line, a, b].map(shape), depth = soften(Float32Array.from(line.height, (h, i) => (line.land[i] ? 0 : Math.min(h, 0))), 12)
  // Land below sea level still stands on the line.
  for (let i = 0; i < WALK_COLS; i++) cells.set([line.land[i] ? Math.max(1, near[i]) : Math.min(-1, depth[i]), a.land[i] ? middle[i] : 0, b.land[i] ? far[i] : 0, line.land[i]], i * 4)
  return { lat, cells, line }
}
export const crossed = async (lat: number): Promise<Stretch[]> => stretches(await once('names.json', (r) => r.json() as Promise<WalkNames>), lat)
export const seaFrom = async (p: Point) => seaAlong(await row(p.lat), p.lon)
