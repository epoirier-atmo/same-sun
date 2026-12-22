import type { Layout } from './Painter'
import { paint, scene, still, useUI } from './state'

const RAD = Math.PI / 180
export const narrow = (w: number) => w < 820

const FREE: Layout['keep'] = [-1e5, 1e5, 0, 0]

/** Three framings of the globe, blended by how far each one has taken over. CSS pixels. */
export function layoutFor(w: number, h: number): Layout {
  if (still === 'a') return { cx: 542, cy: 540, r: 443, keep: FREE }
  if (still === 'c') return { cx: 542, cy: 540, r: 399, keep: FREE }
  const left = useUI.getState().debug && !narrow(w) ? 324 : 0 // make room for the debug panel
  // Flat, the globe's radius is what sets miles per pixel.
  const small = narrow(w), ppd = Math.max(w / 150, 6.2), base = (small ? 0.6 : 0.69) * h, flat = ppd / RAD
  const k: [number, number, number] = [0.5 * w, 0, flat]
  const [o, l, p, c] = narrow(w)
    ? [[0.5 * w, 0.62 * h, Math.min(0.42 * w, 0.27 * h)], [0.5 * w, 0.27 * h, Math.min(0.41 * w, 0.2 * h)], [0.5 * w, 0.25 * h, Math.min(0.6 * w, 0.27 * h)], [0.26 * w, 0.17 * h, Math.min(0.21 * w, 0.13 * h)]]
    : [[0.5 * w + left / 2, 0.58 * h, Math.min(0.352 * h, 0.36 * w)], [0.6 * w, 0.515 * h, Math.min(0.428 * h, 0.27 * w)], [0.12 * w, 0.53 * h, Math.min(0.64 * h, 0.395 * w)], [0.2 * w, 0.29 * h, Math.min(0.19 * h, 0.13 * w)]]
  const mix = (i: number) => o[i] * paint.opening + l[i] * paint.line + p[i] * paint.place + c[i] * paint.compare + k[i] * paint.walk
  const keep: Layout['keep'] = narrow(w) ? [-1e5, 1e5, paint.opening * w, 0.23 * h]
    : [paint.line * Math.max(330, 0.29 * w), w - paint.place * 0.46 * w, paint.opening * 0.2 * w, 0.2 * h]
  const { other } = scene
  // It slides in from the right while the first makes room.
  const second = other && paint.compare > 0.02 ? {
    cx: w - c[0] + (1 - paint.compare) * w * 0.5, cy: c[1], r: c[2] * paint.zoom, split: w * (1 - paint.compare / 2), dots: other.ids, drop: other,
    lat: Math.max(-85, Math.min(85, paint.lat + other.dLat)), lon: paint.lon + other.dLon,
  } : undefined
  k[1] = base + paint.lineLat * RAD * flat // puts the line itself on the baseline
  return { cx: mix(0), cy: mix(1), r: mix(2) * paint.zoom, keep, second, walk: paint.walk > 0.5 ? { base, ppd, tall: (0.052 * h) / 1000 } : undefined }
}

export interface Spot2D { x: number; y: number; /** Above 0 on the near side. */ z: number }
export function project(lat: number, lon: number, at: { cx: number; cy: number; r: number }, view: { lat: number; lon: number } = paint): Spot2D {
  const a = lat * RAD, d = (lon - view.lon) * RAD, v = view.lat * RAD
  const x = Math.cos(a) * Math.sin(d), y = Math.sin(a) * Math.cos(v) - Math.cos(a) * Math.cos(d) * Math.sin(v)
  return { x: at.cx + x * at.r, y: at.cy - y * at.r, z: Math.sin(a) * Math.sin(v) + Math.cos(a) * Math.cos(d) * Math.cos(v) }
}
/** Called after every painted frame, so labels can follow the globe. */
export const followers = new Set<(at: Layout) => void>()
