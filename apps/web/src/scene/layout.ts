import type { Layout } from './Painter'
import { paint, scene, still, tale, useUI } from './state'

const RAD = Math.PI / 180

/** The canvas and the window around it. On phones the page scrolls and the globe makes room for the words. */
export const sheet = { w: 0, h: 0, /** Height with the browser's bars showing. */ small: 0, top: 0, left: 0, kind: 'desk' as 'desk' | 'tall' | 'wide', /** How far the page has scrolled, as far as the globe knows. */ y: 0, glide: false }
/** Must match the media queries in style.css. */
export function measureSheet(w: number, h: number) {
  const probe = document.querySelector('.probe'), css = probe && getComputedStyle(probe)
  const phone = innerWidth < 820 || innerHeight <= 500
  Object.assign(sheet, { w, h, kind: !phone ? 'desk' : innerHeight <= 500 && innerWidth / innerHeight >= 1.25 ? 'wide' : 'tall', small: phone && css ? parseFloat(css.height) || h : h, top: css ? parseFloat(css.paddingTop) || 0 : 0, left: css ? parseFloat(css.paddingLeft) || 0 : 0 })
}
/** The part of the window where the ground around a place is painted, and which of its sides are torn: left, bottom, right, top. */
const LAND_TALL = 0.7
export function landArea() {
  const { w, h, small, kind } = sheet
  if (kind === 'tall') return { x: 0, y: 0, w, h: LAND_TALL * small, torn: [0, 1, 0, 0] as const }
  if (kind === 'wide') return { x: 0, y: 0, w: 0.62 * w, h, torn: [0, 0, 1, 0] as const }
  const x = Math.max(0.225 * w, 330)
  return { x, y: 0.03 * h, w: w - x - 0.01 * w, h: 0.94 * h, torn: [1, 1, 1, 1] as const }
}
/** The strip left for the globe once it is out of the way. */
export const HEAD = 60
/** The share of an upright phone the globe keeps while its story is told. */
const STORY = 0.42
/** Room for the globe above the words, before and after scrolling. Upright phones only. */
export function room() {
  const words = paint.line + paint.place + paint.compare, story = paint.made + (tale.on ? paint.walk : 0), full = paint.opening + (tale.on ? 0 : paint.walk) // the ground around a place is simply covered as you scroll
  const rest = sheet.small * (0.5 * (paint.line + paint.place) + 0.32 * paint.compare + LAND_TALL * paint.land) + sheet.h * full + STORY * sheet.small * story, least = (HEAD + sheet.top) * words + sheet.h * full + STORY * sheet.small * story
  const now = Math.max(least, rest - sheet.y)
  return { now, /** 1 at rest, 0 when tucked away. */ open: rest > least ? (now - least) / (rest - least) : 1 }
}

const FREE: Layout['keep'] = [-1e5, 1e5, 0, 0]

/** Three framings of the globe, blended by how far each one has taken over. CSS pixels. */
export function layoutFor(w: number, h: number): Layout {
  if (still === 'a') return { cx: 542, cy: 540, r: 443, keep: FREE }
  if (still === 'c') return { cx: 542, cy: 540, r: 399, keep: FREE }
  const left = useUI.getState().debug && sheet.kind === 'desk' ? 324 : 0 // make room for the debug panel
  // Flat, the globe's radius is what sets miles per pixel.
  const small = sheet.kind === 'tall', wide = sheet.kind === 'wide', s = sheet.small || h, ppd = Math.max(w / 150, 6.2), base = tale.on ? (small ? 0.3 * s : 0.62 * s) : (small ? 0.6 * s : wide ? 0.62 * s : 0.69 * h), flat = ppd / RAD
  const k: [number, number, number] = [0.5 * w, 0, flat], area = landArea(), tell = small ? [0.5 * w, 0.225 * s, Math.min(0.4 * w, 0.165 * s)] : wide ? [0.26 * w, 0.52 * s, Math.min(0.22 * w, 0.4 * s)] : [0.68 * w, 0.51 * h, Math.min(0.4 * h, 0.27 * w)], around = [area.x + area.w / 2, area.y + area.h / 2, 1.5 * Math.min(h, area.w)]
  const [o, l, p, c] = small
    ? [[0.5 * w, 0.62 * s, Math.min(0.42 * w, 0.27 * s)], [0.5 * w, 0.27 * s, Math.min(0.41 * w, 0.2 * s)], [0.5 * w, 0.23 * s, Math.min(0.6 * w, 0.255 * s)], [0.26 * w, 0.17 * s, Math.min(0.21 * w, 0.13 * s)]]
    : wide ? [[0.5 * w, 0.62 * s, 0.29 * s], [0.26 * w, 0.54 * s, Math.min(0.22 * w, 0.4 * s)], [0.24 * w, 0.52 * s, Math.min(0.3 * w, 0.56 * s)], [0.135 * w, 0.5 * s, Math.min(0.105 * w, 0.4 * s)]]
    : [[0.5 * w + left / 2, 0.58 * h, Math.min(0.352 * h, 0.36 * w)], [0.6 * w, 0.515 * h, Math.min(0.428 * h, 0.27 * w)], [0.12 * w, 0.53 * h, Math.min(0.64 * h, 0.395 * w)], [0.2 * w, 0.29 * h, Math.min(0.19 * h, 0.13 * w)]]
  const stage = wide ? w * (1 - 0.5 * paint.compare) : w // sideways, both globes of a comparison stay left
  const blend = (i: number) => o[i] * paint.opening + l[i] * paint.line + p[i] * paint.place + c[i] * paint.compare + k[i] * paint.walk + around[i] * paint.land + tell[i] * paint.made
  // Scrolled away, the globe rests in the corner of the header.
  const { open } = small && paint.land < 0.5 ? room() : { open: 1 }, tucked = [40, sheet.top + HEAD / 2, 22]
  const mix = (i: number) => tucked[i] + (blend(i) - tucked[i]) * open
  const keep: Layout['keep'] = sheet.kind !== 'desk' ? [-1e5, 1e5, paint.opening * w, 0.23 * h]
    : [paint.line * Math.max(330, 0.29 * w) + paint.made * 0.38 * w, w - paint.place * 0.46 * w, paint.opening * 0.2 * w, 0.2 * h]
  const { other } = scene
  // It slides in from the right while the first makes room.
  const second = other && paint.compare > 0.02 ? {
    cx: stage - (tucked[0] + (c[0] - tucked[0]) * open) + (1 - paint.compare) * w * 0.5, cy: tucked[1] + (c[1] - tucked[1]) * open, r: (tucked[2] + (c[2] - tucked[2]) * open) * paint.zoom, split: stage * (1 - paint.compare / 2), dots: other.ids, drop: other,
    lat: Math.max(-85, Math.min(85, paint.lat + other.dLat)), lon: paint.lon + other.dLon,
  } : undefined
  k[1] = base + paint.lineLat * RAD * flat // puts the line itself on the baseline
  return { cx: mix(0), cy: mix(1), r: mix(2) * paint.zoom, keep, second, walk: paint.walk > 0.5 ? { base, ppd, tall: ((tale.on && small ? 0.026 : 0.052) * h) / 1000 } : undefined, land: paint.cover > 0 ? area : undefined }
}

export interface Spot2D { x: number; y: number; /** Above 0 on the near side. */ z: number }
export function project(lat: number, lon: number, at: { cx: number; cy: number; r: number }, view: { lat: number; lon: number } = paint): Spot2D {
  const a = lat * RAD, d = (lon - view.lon) * RAD, v = view.lat * RAD
  const x = Math.cos(a) * Math.sin(d), y = Math.sin(a) * Math.cos(v) - Math.cos(a) * Math.cos(d) * Math.sin(v)
  return { x: at.cx + x * at.r, y: at.cy - y * at.r, z: Math.sin(a) * Math.sin(v) + Math.cos(a) * Math.cos(d) * Math.cos(v) }
}
/** Called after every painted frame, so labels can follow the globe. */
export const followers = new Set<(at: Layout) => void>()
