import { create } from 'zustand'

const RAD = Math.PI / 180

/** Where the paint is right now. GSAP writes to it, the render loop reads it. */
export const paint = {
  pencil: 0, reveal: 0, wet: 1, stroke: 0, mirror: 0, bloom: 0,
  sketch: 0, wash: 0, focus: 0, photoWet: 1, photoFade: 1,
  lat: 17.7, lon: -73,
}
export type Paint = typeof paint

/** Phase 0 paints a single place. */
export const place = { name: 'Gainesville, Florida', lat: 29.65 * RAD, lon: -82.32 * RAD }

/** Everything the debug panel can change. [default, min, max, step, label] */
export const KNOBS = {
  white: [0.05, -0.3, 0.3, 0.01, 'White ocean'],
  depth: [1.92, 0, 3, 0.01, 'Ocean depth'],
  edge: [2.05, 0, 3.5, 0.01, 'Dark edges'],
  gap: [1, 0, 3, 0.01, 'White gaps'],
  shade: [1, 0, 2, 0.01, 'Shadow wash'],
  brush: [1, 0, 2, 0.01, 'Land strokes'],
  spill: [1.08, 0, 1.6, 0.01, 'Wet overflow'],
  climate: [0, 0, 1, 0.01, 'Climate color'],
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
export const knobDefaults = Object.fromEntries(Object.entries(KNOBS).map(([k, v]) => [k, v[0]])) as Record<Knob, number>

interface UI {
  knobs: Record<Knob, number>
  debug: boolean
  auto: boolean
  stats: { fps: number; worst: number; gpu: number | null; size: string }
  set: (k: Knob, v: number) => void
  reset: () => void
}
const query = new URLSearchParams(location.search)
export const useUI = create<UI>((set) => ({
  knobs: { ...knobDefaults },
  debug: query.has('debug'),
  auto: !query.has('still'),
  stats: { fps: 0, worst: 0, gpu: null, size: '' },
  set: (k, v) => set((s) => ({ knobs: { ...s.knobs, [k]: v } })),
  reset: () => set({ knobs: { ...knobDefaults } }),
}))

/** ?still=a or ?still=c frames the globe like the matching design image. */
export const still = query.get('still')
