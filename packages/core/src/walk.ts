// The ground under a line of latitude, all the way around.
import { type Point, wrapLon } from './geo.ts'

export const WALK_COLS = 4320, WALK_ROWS = 12
/** Each file covers one degree, named by its southern edge. */
export const walkFile = (lat: number) => { const d = Math.max(-90, Math.min(89, Math.floor(lat))); return `${d < 0 ? 's' : 'n'}${Math.abs(d)}.bin` }
/** Rows near a line: the line itself, then two ridges behind it, away from the viewer. */
export interface Profile { lat: number; /** Meters above the sea, west to east from 180° W. */ height: Int16Array; land: Uint8Array }

/** One row out of a file. Heights carry the land mark in their last bit. */
export function readRow(file: ArrayBuffer, lat: number): Profile {
  if (file.byteLength !== WALK_COLS * WALK_ROWS * 2) throw new Error('unexpected ground file')
  const base = Math.max(-90, Math.min(89, Math.floor(lat))), row = Math.max(0, Math.min(WALK_ROWS - 1, Math.floor((lat - base) * WALK_ROWS)))
  const v = new Int16Array(file, row * WALK_COLS * 2, WALK_COLS), height = new Int16Array(WALK_COLS), land = new Uint8Array(WALK_COLS)
  for (let i = 0; i < WALK_COLS; i++) { land[i] = v[i] & 1; height[i] = v[i] - land[i] }
  return { lat, height, land }
}
const col = (lon: number) => Math.floor(((wrapLon(lon) + 180) / 360) * WALK_COLS) % WALK_COLS

const MILES_AROUND = 24874
/** Miles to the open sea along the line, both ways. Bays and rivers do not count, and lakes narrower than 100 miles neither. Null if the line never leaves land or never touches it. */
export function seaAlong(p: Profile, lon: number, least = 100): { west: number; east: number } | null {
  const step = (MILES_AROUND * Math.cos((p.lat * Math.PI) / 180)) / WALK_COLS, need = Math.max(1, Math.round(least / step)), from = col(lon)
  const go = (dir: 1 | -1) => {
    let run = 0
    for (let i = 0; i < WALK_COLS + need; i++) {
      const c = (((from + dir * i) % WALK_COLS) + WALK_COLS) % WALK_COLS
      run = p.land[c] ? 0 : run + 1
      if (run >= need) return Math.max(0, i - need + 1) * step
    }
    return null
  }
  const west = go(-1), east = go(1)
  return west === null || east === null || !p.land.includes(1) ? null : { west, east }
}
/** The highest ground on the line, and how much of the line is water. */
export function lineFacts(p: Profile) {
  let top = -1, water = 0
  for (let i = 0; i < WALK_COLS; i++) { if (!p.land[i]) water++; else if (top < 0 || p.height[i] > p.height[top]) top = i }
  return { water: water / WALK_COLS, highest: top < 0 ? null : { meters: p.height[top], lon: ((top + 0.5) / WALK_COLS) * 360 - 180 } }
}

export interface WalkNames { names: [name: string, kind: string, rank: number][]; at: [index: number, west: number, east: number][][] }
export interface Stretch { name: string; sea: boolean; rank: number; west: number; east: number }
/** What the line crosses, most important first. Pieces of one sea or desert that nearly touch become one. */
export function stretches(n: WalkNames, lat: number): Stretch[] {
  const list = n.at[Math.max(0, Math.min(359, Math.floor((lat + 90) * 2)))] ?? [], out: Stretch[] = []
  for (const [i, west, east] of [...list].sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
    const [name, kind, rank] = n.names[i], last = out.at(-1)
    if (last?.name === name && west - last.east < 3) last.east = Math.max(last.east, east)
    else out.push({ name, sea: kind === 'Sea', rank, west, east })
  }
  // The Pacific is cut at the date line. Join its halves.
  for (const a of out) { const b = out.find((q) => q !== a && q.name === a.name && q.west <= -179.5); if (b && a.east >= 179.5) { a.east = b.east + 360; out.splice(out.indexOf(b), 1); break } }
  return out.sort((a, b) => a.rank - b.rank || b.east - b.west - (a.east - a.west))
}
/** Where a point sits on a walk that is centered on `at`, in degrees. */
export const offset = (at: number, p: Pick<Point, 'lon'>) => wrapLon(p.lon - at)
