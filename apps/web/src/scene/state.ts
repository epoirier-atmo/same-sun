import type { Profile } from '@same-sun/core'
import { create } from 'zustand'

/** Where the paint is right now. GSAP writes to it, the render loop reads it. */
export const paint = {
  pencil: 0, reveal: 0, wet: 1, stroke: 0, mirror: 0, bloom: 0, ink: 0,
  lat: 17.7, lon: -73, zoom: 1,
  /** Which framing the globe is in. They always add up to 1. */
  opening: 1, line: 0, place: 0, compare: 0, walk: 0, land: 0, made: 0,
  /** How far the ground around a place has been painted over the globe. */
  cover: 0,
  /** From globe (0) to flat map (1), then from map to the painted ground. */
  flat: 0, ribbon: 0,
  /** How much of the night side is painted, and where the sun is overhead. */
  night: 0, sunLat: 0, sunLon: 0,
  /** The second globe of a comparison has its own paint. */
  pencil2: 0, reveal2: 0, wet2: 1,
  /** Where the painted line starts, in degrees. */
  lineLat: 29.65, lineLon: -82.32,
}
export type Paint = typeof paint
/** While the story of how this was made is open, scrolling moves the paint, and the climate colors with it. */
export const tale = { on: false, climate: 1 }

/** Four numbers for each of 4,320 columns: the line and two ridges north of it, in meters, then land. */
export interface Ground { lat: number; cells: Float32Array }
/** A bloom on the globe. `open` eases toward 1 once the brush has passed. */
export interface Dot { id: number; name: string; lat: number; lon: number; size: number; open: number; kind: 'home' | 'line' | 'mirror' }
export const scene: { dots: Dot[]; focus: number | null; /** The other place in a comparison, and how far to turn to see it. */ other: { ids: number[]; lat: number; lon: number; dLat: number; dLon: number } | null; /** What lies along the line, for walking it. */ ground: (Ground & { line: Profile }) | null } = { dots: [], focus: null, other: null, ground: null }

/** Works at the root and under /same-sun/ alike. The version keeps saved files in step with the code. */
export const asset = (name: string) => `${import.meta.env.BASE_URL}${name}${__VERSION__ && `?v=${__VERSION__}`}`

/** Everything the debug panel can change. [default, min, max, step, label] */
export const KNOBS = {
  white: [0.05, -0.3, 0.3, 0.01, 'White ocean'],
  depth: [1.92, 0, 3, 0.01, 'Ocean depth'],
  edge: [2.05, 0, 3.5, 0.01, 'Dark edges'],
  gap: [1, 0, 3, 0.01, 'White gaps'],
  shade: [1, 0, 2, 0.01, 'Shadow wash'],
  brush: [1, 0, 2, 0.01, 'Land strokes'],
  spill: [1.08, 0, 1.6, 0.01, 'Wet overflow'],
  climate: [1, 0, 1, 0.01, 'Climate color'],
  grain: [0.99, 0, 2, 0.01, 'Granulation'],
  paperGrain: [0.45, 0, 1, 0.01, 'Grain from paper'],
  tooth: [0.1, 0, 0.4, 0.005, 'Paper relief'],
  smooth: [0.49, 0, 1, 0.01, 'Smoothing'],
  bleed: [3.2, 0, 6, 0.1, 'Color bleed'],
  line: [1.2, 0.4, 2.5, 0.01, 'Line weight'],
  drift: [3.8, 0, 20, 0.1, 'Turn, degrees/s'],
  scale: [1, 0.4, 1, 0.05, 'Paint resolution'],
} as const satisfies Record<string, readonly [number, number, number, number, string]>
export type Knob = keyof typeof KNOBS
/** The style controls offered in Settings. The rest are for the debug panel. */
export const STYLE: Knob[] = ['white', 'depth', 'climate', 'edge', 'gap', 'shade', 'brush', 'spill', 'grain', 'paperGrain', 'tooth', 'smooth', 'bleed', 'line', 'drift']
export const knobDefaults = Object.fromEntries(Object.entries(KNOBS).map(([k, v]) => [k, v[0]])) as Record<Knob, number>

export type Quality = 'high' | 'low'
/** Phones and older laptops start on low. Anyone can switch. */
function guessQuality(): Quality {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900
  return phone || (nav.deviceMemory ?? 8) < 8 || (nav.hardwareConcurrency ?? 8) <= 4 ? 'low' : 'high'
}
export const recall = (k: string) => { try { return localStorage.getItem(`same-sun.${k}`) } catch { return null } }
export const remember = (k: string, v: string) => { try { localStorage.setItem(`same-sun.${k}`, v) } catch { /* private window: forget it */ } }

interface UI {
  quality: Quality
  /** True once the user has chosen, so the app stops choosing. */
  qualityChosen: boolean
  metric: boolean
  /** The map files could not be loaded. */
  failed: boolean
  /** The globe has been pulled in close enough to run under the text. */
  close: boolean
  /** On a phone, scrolled far enough that the globe is a small one in the header. */
  tucked: boolean
  /** The globe has begun to shrink, so what sits beside it steps aside. */
  leaving: boolean
  knobs: Record<Knob, number>
  debug: boolean
  auto: boolean
  stats: { fps: number; worst: number; gpu: number | null; size: string }
  set: (k: Knob, v: number) => void
  reset: () => void
}
const query = new URLSearchParams(location.search)
/** ?still=a or ?still=c frames the globe like the matching design image. */
export const still = query.get('still')
/** Only what differs from the defaults is kept, so later changes to a default still arrive. */
function saveStyle(knobs: Record<Knob, number>) {
  if (!still) remember('style', JSON.stringify(Object.fromEntries(STYLE.filter((k) => knobs[k] !== knobDefaults[k]).map((k) => [k, knobs[k]]))))
}
function savedStyle(): Partial<Record<Knob, number>> {
  if (still) return {} // reference frames always use the approved look
  try {
    const kept = JSON.parse(recall('style') ?? '{}') as Record<string, unknown>
    return Object.fromEntries(STYLE.flatMap((k) => { const v = kept[k]; return typeof v === 'number' && v >= KNOBS[k][1] && v <= KNOBS[k][2] ? [[k, v]] : [] }))
  } catch { return {} }
}
const wanted = query.get('quality') ?? recall('quality')
export const useUI = create<UI>((set) => ({
  quality: wanted === 'high' || wanted === 'low' ? wanted : guessQuality(),
  qualityChosen: wanted === 'high' || wanted === 'low',
  metric: recall('units') === 'metric',
  failed: false,
  close: false,
  tucked: false,
  leaving: false,
  knobs: { ...knobDefaults, ...savedStyle() },
  debug: query.has('debug'),
  auto: !query.has('still'),
  stats: { fps: 0, worst: 0, gpu: null, size: '' },
  set: (k, v) => set((s) => { const knobs = { ...s.knobs, [k]: v }; saveStyle(knobs); return { knobs } }),
  reset: () => { saveStyle(knobDefaults); set((s) => ({ knobs: { ...knobDefaults, scale: s.knobs.scale } })) },
}))

// The design images show Gainesville, so the frames compared with them do too.
if (still) scene.dots = [{ id: 4156404, name: 'Gainesville', lat: 29.65, lon: -82.32, size: 0.8, open: 0, kind: 'home' }]
