// Paints the report's pages at print resolution, on a WebGL canvas of its own.
import type { Photo, Point } from '@same-sun/core'
import * as THREE from 'three'
import { getImage } from '../live'
import { type Layout, Painter } from '../scene/Painter'
import { DONE, drawPhoto, prepare, release, spill } from '../scene/photos'
import { type Dot, knobDefaults, paint, type Paint, STYLE, useUI } from '../scene/state'

/** Letter paper in CSS pixels, painted at twice that. */
export const PAGE = { w: 816, h: 1056 }, MARGIN = 72
const DENSITY = 2
export const INNER = PAGE.w - 2 * MARGIN
const RAD = Math.PI / 180
const FREE: Layout['keep'] = [-1e5, 1e5, 0, 0]

/** Two rows of the map, each half way around, starting a little west of home. */
export const STRIP = { lead: 24, rows: [236, 408], half: 0.36, r: INNER / Math.PI }
export const stripLat = (lat: number) => { const most = 90 - STRIP.half / RAD - 1; return Math.max(-most, Math.min(most, lat)) }
export function onStrip(home: Point, p: Point) {
  const along = (((p.lon - home.lon + STRIP.lead) % 360) + 360) % 360, row = along < 180 ? 0 : 1
  return { x: MARGIN + ((along % 180) / 180) * INNER, y: STRIP.rows[row] - (p.lat - stripLat(home.lat)) * RAD * STRIP.r, row }
}
/** The two sides of the planet on the last painted page. */
export const SIDES = { r: 128, y: 300, x: [238, 578] }

const toBlob = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', q))

export async function paintPages(home: Point, line: Point[], mirror: Point[], relatives: Point[]) {
  const gl = new THREE.WebGLRenderer({ antialias: false, alpha: false, depth: false })
  gl.outputColorSpace = THREE.LinearSRGBColorSpace
  gl.setPixelRatio(DENSITY); gl.setSize(PAGE.w, PAGE.h, false)
  const low = useUI.getState().quality === 'low'
  const round = new Painter(gl, low), flat = new Painter(gl, low, true)
  const mine = useUI.getState().knobs, k = { ...knobDefaults, ...Object.fromEntries(STYLE.map((s) => [s, mine[s]])) }
  const dry: Paint = { ...paint, pencil: 1, reveal: 1, wet: 0, stroke: 1, mirror: 1, bloom: 1, ink: 1, zoom: 1, compare: 0, lineLat: home.lat, lineLon: home.lon }
  const dot = (p: Point, id: number, kind: Dot['kind'], size: number): Dot => ({ ...p, id, name: '', kind, size, open: 1 })
  const sheet = () => { const c = document.createElement('canvas'); c.width = PAGE.w * DENSITY; c.height = PAGE.h * DENSITY; return c }
  /** The paper's grain is fixed to the page, so parts of several paintings join without a seam. */
  const add = (c: HTMLCanvasElement, x = 0, y = 0, w = PAGE.w, h = PAGE.h) => { const a = [x, y, w, h].map((v) => v * DENSITY) as [number, number, number, number]; c.getContext('2d')!.drawImage(gl.domElement, ...a, ...a) }
  try {
    await Promise.all([round.loaded, flat.loaded])
    const homeDot = dot(home, 1, 'home', 0.8)
    const cover = sheet()
    round.render({ ...dry, lat: Math.max(-55, Math.min(55, home.lat * 0.6)), lon: home.lon + 8 }, [homeDot], k, { cx: 408, cy: 508, r: 288, keep: [-1e5, 1e5, 300, 206] }); add(cover)
    const paper = sheet()
    round.render(dry, [], k, { cx: -4000, cy: 0, r: 10, keep: FREE }); add(paper)
    const map = sheet(), dots = [homeDot, ...line.slice(0, 18).map((p, i) => dot(p, i + 2, 'line', 0.55))]
    add(map)
    STRIP.rows.forEach((cy, i) => {
      const lon = home.lon - STRIP.lead + 90 + i * 180
      flat.render({ ...dry, lat: stripLat(home.lat), lon }, dots, k, { cx: PAGE.w / 2, cy, r: STRIP.r, keep: FREE, strip: [Math.PI / 2, STRIP.half] })
      add(map, 0, cy - 84, PAGE.w, 168)
    })
    const sides = sheet()
    SIDES.x.forEach((cx, i) => {
      round.render({ ...dry, lat: 0, lon: home.lon + i * 180 }, [homeDot, ...relatives.map((p, j) => dot(p, j + 2, 'mirror', 0.6)), ...mirror.slice(0, 6).map((p, j) => dot(p, j + 9, 'mirror', 0.3))], k, { cx, cy: SIDES.y, r: SIDES.r, keep: [-1e5, 1e5, 400, 168] })
      if (i === 0) add(sides); else add(sides, 408, 0, 408)
    })
    const [a, b, c, d] = await Promise.all([toBlob(cover, 0.9), toBlob(paper, 0.8), toBlob(map, 0.9), toBlob(sides, 0.9)])
    return { cover: a, paper: b, map: c, sides: d }
  } finally {
    round.dispose(); flat.dispose(); gl.dispose(); gl.forceContextLoss()
  }
}

/** A photo with its torn edge on white. The page multiplies it onto the paper, as ink would. */
export async function printPhoto(p: Photo, w: number, h: number, seed: number): Promise<Blob> {
  const ready = await prepare(await getImage(p.src), w * DENSITY, h * DENSITY), m = spill(ready.w, ready.h)
  const wide = document.createElement('canvas'), out = document.createElement('canvas')
  wide.width = ready.w + 2 * m; wide.height = ready.h + 2 * m; out.width = ready.w; out.height = ready.h
  drawPhoto(wide.getContext('2d')!, ready, DONE, seed, DENSITY)
  release(ready)
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height); ctx.drawImage(wide, -m, -m)
  return toBlob(out, 0.86)
}
