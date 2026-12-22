// The lay of the land: where the hand is on the map, and which painting is under it.
import { fromMap, levelOf, levelScale, mapMiles, type MapName, type Point, type Rect, toMap } from '@same-sun/core'
import gsap from 'gsap'
import { create } from 'zustand'
import { paint, useUI } from '../scene/state'
import { calm } from '../scene/timelines'
import type { Ask, Painted, Told } from './worker'

/** How much ground fits across the painting, in miles. */
const CLOSEST = 7, FARTHEST = 420, START = 30
export interface Area { x: number; y: number; w: number; h: number }
export interface Sheet extends Painted { level: number; /** Where the paint enters, in map units, and how far it has come. */ from: { x: number; y: number }; shown: number }
/** The view. `k` is CSS pixels for one whole map width. */
export const land = {
  on: false, home: { x: 0.5, y: 0.5 }, place: { lat: 0, lon: 0 } as Point, line: 0, mirror: false,
  x: 0.5, y: 0.5, k: 1, vx: 0, vy: 0, area: { x: 0, y: 0, w: 800, h: 600 } as Area,
  sheets: [] as Sheet[], names: [] as MapName[], version: 0,
}
interface LandState { state: 'loading' | 'ready' | 'failed'; /** Parts that did not arrive. */ lost: Painted['lost'] | null; facts: Pick<Painted, 'low' | 'top' | 'step' | 'steeper' | 'gaps' | 'blank'> | null; named: number; busy: boolean }
export const useLand = create<LandState>(() => ({ state: 'loading', lost: null, facts: null, named: 0, busy: false }))

let worker: Worker | null = null, asked: (Ask & { level: number }) | null = null, count = 0, calmSince = 0, was = ''
function told(e: MessageEvent<Told>) {
  const m = e.data
  if ('more' in m) { if (land.sheets.at(-1)?.id === m.id) { merge(m.more); useLand.setState({ named: ++count }) } return }
  if (!asked || m.id !== asked.id) return
  const { level } = asked
  asked = null
  if ('failed' in m) { useLand.setState((s) => ({ busy: false, state: s.state === 'ready' ? 'ready' : 'failed', lost: s.state === 'ready' ? { ground: 1, map: 1 } : null })); return }
  const first = !land.sheets.length
  const sheet: Sheet = { ...m, level, from: first ? { ...land.home } : { x: land.x, y: land.y }, shown: calm() ? 1 : 0 }
  // The painting below is finished off, so there are never more than two.
  land.sheets = [...land.sheets.slice(-1), sheet]
  for (const s of land.sheets.slice(0, -1)) { gsap.killTweensOf(s); s.shown = 1 }
  land.names = first ? [] : land.names.filter((n) => inside(n, m.rect) === false)
  merge(m.names)
  land.version++
  if (first) { if (calm()) paint.cover = 1; else gsap.to(paint, { cover: 1, duration: 1.7, ease: 'power1.in' }); sheet.shown = 1 }
  else if (!calm()) gsap.to(sheet, { shown: 1, duration: 0.9, ease: 'power1.inOut', onComplete: () => { land.sheets = land.sheets.filter((s) => s.id >= sheet.id) } })
  else land.sheets = [sheet]
  useLand.setState({ state: 'ready', busy: false, lost: m.lost.ground || m.lost.map ? m.lost : null, facts: { low: m.low, top: m.top, step: m.step, steeper: m.steeper, gaps: m.gaps, blank: m.blank }, named: ++count })
}
const inside = (n: { x: number; y: number }, r: Rect) => n.x >= r.x0 && n.x <= r.x1 && n.y >= r.y0 && n.y <= r.y1
function merge(names: MapName[]) {
  const have = new Set(land.names.map((n) => `${n.kind} ${n.text}`))
  land.names = [...land.names, ...names.filter((n) => !have.has(`${n.kind} ${n.text}`))].sort((a, b) => a.rank - b.rank)
}

const bounds = (y: number) => { const miles = mapMiles(y) * land.area.w; return [miles / FARTHEST, miles / CLOSEST] as const }
function hold() {
  const [least, most] = bounds(land.y)
  land.k = Math.max(least, Math.min(most, land.k))
  // A map width is a trip around the world, so it never ends sideways. It does at the poles.
  const tall = land.area.h / 2 / land.k
  land.y = Math.max(tall, Math.min(1 - tall, land.y))
}
export const milesPerPixel = () => mapMiles(land.y) / land.k
export function pan(dx: number, dy: number) { land.x -= dx / land.k; land.y -= dy / land.k; hold() }
/** Zooms while the ground under this point of the screen stays put. */
export function zoomAt(px: number, py: number, by: number) {
  const { area } = land, dx = px - area.x - area.w / 2, dy = py - area.y - area.h / 2, x = land.x + dx / land.k, y = land.y + dy / land.k
  land.k *= by; hold()
  land.x = x - dx / land.k; land.y = y - dy / land.k; hold()
}
let gliding: gsap.core.Tween | null = null
export function halt() { gliding?.kill(); land.vx = land.vy = 0 }
function glide(to: { x: number; y: number; k: number }, duration = 0.6) {
  halt()
  const from = { x: land.x, y: land.y, k: land.k }, go = { t: 0 }
  const at = (t: number) => { land.k = from.k * (to.k / from.k) ** t; land.x = from.x + (to.x - from.x) * t; land.y = from.y + (to.y - from.y) * t; hold() }
  if (calm()) { at(1); return }
  gliding = gsap.to(go, { t: 1, duration, ease: 'power2.inOut', onUpdate: () => at(go.t) })
}
export const nudge = (east: number, north: number, by: number) => glide({ x: land.x + (east * land.area.w * 0.3) / land.k, y: land.y - (north * land.area.h * 0.3) / land.k, k: land.k * by }, 0.45)
export const goHome = () => glide({ ...land.home, k: (mapMiles(land.home.y) * land.area.w) / START }, 1)
export const moved = () => Math.hypot(land.x - land.home.x, land.y - land.home.y) * land.k > 30 || Math.abs(Math.log(((mapMiles(land.home.y) * land.area.w) / START) / land.k)) > 0.05

export function openLand(p: Point, line: number, mirror: boolean, area: Area) {
  closeLand()
  const home = toMap(p)
  Object.assign(land, { on: true, home, place: p, line, mirror, ...home, area, k: (mapMiles(home.y) * area.w) / START, sheets: [], names: [] })
  hold()
  useLand.setState({ state: 'loading', lost: null, facts: null, named: 0, busy: true })
}
/** Stops the work. The painting stays until the globe is back. */
export function closeLand() {
  if (asked) worker?.postMessage({ stop: asked.id })
  asked = null; land.on = false; halt()
}
export function forgetSheets() { land.sheets = []; land.names = []; land.version++ }
export function retryLand() { const old = land.sheets; land.sheets = []; ask(old.length > 0); land.sheets = old; useLand.setState((s) => ({ busy: true, lost: null, state: s.state === 'failed' ? 'loading' : s.state })) }

const MARGIN = 0.14
function ask(settled: boolean) {
  const low = useUI.getState().quality === 'low', level = levelOf(land.k), scale = levelScale(level), { area } = land
  // Enough for the smallest this level is ever shown, and some room to drag.
  const wide = area.w * 1.19 * (1 + 2 * MARGIN), tall = area.h * 1.19 * (1 + 2 * MARGIN), fine = Math.min(1, Math.sqrt((low ? 700_000 : 1_700_000) / (wide * tall)))
  const w = Math.round(wide * fine), h = Math.round(tall * fine), x0 = land.x - w / fine / scale / 2, y0 = land.y - h / fine / scale / 2
  if (asked) worker?.postMessage({ stop: asked.id })
  worker ??= (() => { const k = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); k.onmessage = told; k.onerror = () => useLand.setState({ busy: false, state: 'failed' }); return k })()
  asked = { id: ++count, level, rect: { x0, y0, x1: x0 + w / fine / scale, y1: y0 + h / fine / scale }, view: visible(), w, h, fine, metric: useUI.getState().metric, names: !low || settled }
  const { level: _, ...plain } = asked
  worker.postMessage(plain satisfies Ask)
  useLand.setState({ busy: true })
}
const visible = (): Rect => ({ x0: land.x - land.area.w / 2 / land.k, x1: land.x + land.area.w / 2 / land.k, y0: land.y - land.area.h / 2 / land.k, y1: land.y + land.area.h / 2 / land.k })

/** Every frame: coast after a push, and order the next painting before this one runs out. */
export function tendLand(dt: number, held: boolean, area: Area) {
  if (!land.on) return
  if (area.w !== land.area.w || area.h !== land.area.h) { land.k *= area.w / land.area.w; land.area = area; hold() } else land.area = area
  if (!held && (land.vx || land.vy)) {
    pan(land.vx * dt, land.vy * dt)
    const drag = Math.exp(-dt * 4)
    land.vx *= drag; land.vy *= drag
    if (Math.hypot(land.vx, land.vy) < 6) land.vx = land.vy = 0
  }
  const at = `${land.x} ${land.y} ${land.k}`, now = performance.now()
  if (at !== was) { was = at; calmSince = now }
  const have = asked ?? land.sheets.at(-1)
  if (!have) { if (useLand.getState().state === 'loading') ask(false); return }
  const v = visible(), r = have.rect, sx = (v.x1 - v.x0) * 0.03, sy = (v.y1 - v.y0) * 0.03, out = v.x0 - sx < r.x0 || v.x1 + sx > r.x1 || (v.y0 - sy < r.y0 && r.y0 > 0) || (v.y1 + sy > r.y1 && r.y1 < 1)
  // While fingers are pinching nothing is ordered, unless bare paper would show.
  if ((have.level !== levelOf(land.k) && now - calmSince > 160) || (out && now - calmSince > (asked ? 160 : 40))) ask(now - calmSince > 160)
}
/** New units mean new contour lines. */
useUI.subscribe((s, old) => { if (s.metric !== old.metric && land.on && land.sheets.length) ask(true) })
export const centerPoint = () => fromMap({ x: ((land.x % 1) + 1) % 1, y: land.y })
