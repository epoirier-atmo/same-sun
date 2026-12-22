import gsap from 'gsap'
import { paint, type Paint, scene } from './state'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const GLOBE = { pencil: 0, reveal: 0, wet: 1 }
const GLOBE_DONE = { pencil: 1, reveal: 1, wet: 0 }
const LINE = { stroke: 0, mirror: 0, bloom: 0 }
const LINE_DONE = { stroke: 1, mirror: 1, bloom: 1 }
const PHOTO = { sketch: 0, wash: 0, focus: 0, photoWet: 1, photoFade: 1 }
const PHOTO_DONE = { sketch: 1, wash: 1, focus: 1, photoWet: 0, photoFade: 1 }

// Separate timelines, so one can be interrupted without upsetting the others.
const running: Partial<Record<'wash' | 'line' | 'camera' | 'frame' | 'photo', gsap.core.Timeline>> = {}
function fresh(name: keyof typeof running) { running[name]?.kill(); return (running[name] = gsap.timeline()) }
const freshPhoto = () => fresh('photo')

/** Pencil, first drop, wet and running, dry. */
export function paintGlobe() {
  const t = fresh('wash')
  if (calm()) { Object.assign(paint, GLOBE_DONE); return t }
  Object.assign(paint, GLOBE)
  return t
    .to(paint, { pencil: 1, duration: 1.1, ease: 'power1.inOut' })
    .to(paint, { reveal: 1, duration: 2.1, ease: 'power1.in' }, 0.7)
    .to(paint, { wet: 0, duration: 1.3, ease: 'power2.inOut' }, 2.75)
}
/** Wet the finished globe again and let it dry. */
export function rewet() {
  const t = fresh('wash')
  Object.assign(paint, GLOBE_DONE)
  return t.to(paint, { wet: 1, duration: 0.8, ease: 'power2.out' }).to(paint, { wet: 0, duration: 1.6, ease: 'power2.inOut' }, 1.3)
}

const STROKE = 4
/** The signature moment: drop, then a brush all the way around. */
export function paintLine(delay = 0) {
  const t = fresh('line')
  paint.ink = 1
  if (calm()) { Object.assign(paint, LINE_DONE, { ink: 0 }); return t.to(paint, { ink: 1, duration: 0.4 }) }
  Object.assign(paint, LINE)
  return t
    .to(paint, { bloom: 1, duration: 1, ease: 'none' }, delay)
    .to(paint, { stroke: 1, duration: STROKE, ease: 'power1.inOut' }, delay + 0.7)
    .to(paint, { mirror: 1, duration: 2.6, ease: 'power1.inOut' }, delay + 2.1)
}

type Frame = 'opening' | 'line' | 'place'
export function frameAs(f: Frame, duration = 1.6) {
  const to = { opening: 0, line: 0, place: 0, [f]: 1 }
  const t = fresh('frame')
  if (calm()) { Object.assign(paint, to); return t }
  return t.to(paint, { ...to, duration, ease: 'power2.inOut' })
}
const shortest = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180
interface View { lat: number; lon: number }
const lineView = (o: View): View => ({ lat: Math.max(-50, Math.min(50, o.lat * 0.55)), lon: o.lon + 45 })
const closeView = (o: View): View => ({ lat: Math.max(-72, Math.min(72, o.lat * 0.92)), lon: o.lon + 2 })

/** Turns the globe. Long hops pull back on the way and settle in at the end. */
function fly(t: gsap.core.Timeline, to: View, zoom = 1, at = 0) {
  if (calm()) { Object.assign(paint, { lat: to.lat, lon: to.lon, zoom: 1 }); return 0 }
  const go = { t: 0 }
  const from = { lat: paint.lat, lon: paint.lon, zoom: paint.zoom }
  const dLat = to.lat - from.lat, dLon = shortest(from.lon, to.lon)
  const far = Math.min(1, Math.hypot(dLat, dLon * Math.cos(to.lat * Math.PI / 180)) / 150)
  const duration = 1.4 + 0.9 * far
  t.to(go, {
    t: 1, duration, ease: 'power2.inOut',
    onUpdate: () => {
      paint.lat = from.lat + dLat * go.t; paint.lon = from.lon + dLon * go.t
      paint.zoom = (from.zoom + (zoom - from.zoom) * go.t) * (1 - 0.22 * far * Math.sin(Math.PI * go.t))
    },
  }, at)
  return at + duration
}

/** A new place: old line fades, globe turns and drops in, then the brush sets off. */
export function arrive(o: View) {
  if (paint.reveal < 1 || paint.wet > 0) hurry()
  const first = paint.ink === 0 || paint.stroke === 0
  const start = () => { paint.lineLat = o.lat; paint.lineLon = o.lon }
  frameAs('line')
  const cam = fresh('camera')
  const landed = fly(cam, { lat: o.lat * 0.7, lon: o.lon + 6 }, 1.1)
  if (calm()) { start(); paintLine(); Object.assign(paint, lineView(o)); return }
  const fade = fresh('line')
  if (!first) fade.to(paint, { ink: 0, duration: 0.35, ease: 'power1.out' })
  fade.call(() => { start(); paintLine(landed - 0.35 - (first ? 0 : 0.35)) })
  // Pull back and follow the brush once around the planet.
  const end = lineView(o), around = { t: 0 }
  cam.to(around, {
    t: 1, duration: STROKE, ease: 'power1.inOut',
    onUpdate: () => {
      const s = around.t, settle = Math.min(1, s * 3)
      paint.lon = o.lon + 6 + (354 + 45) * s
      paint.lat = o.lat * 0.7 + (end.lat - o.lat * 0.7) * settle
      paint.zoom = 1.1 - 0.1 * settle
    },
  }, landed + 0.35)
}
export function visit(p: View) { frameAs('place'); fly(fresh('camera'), closeView(p)) }
export function backToLine(o: View) { frameAs('line'); fly(fresh('camera'), lineView(o)) }
export function backToOpening() {
  frameAs('opening')
  fly(fresh('camera'), { lat: 17.7, lon: paint.lon })
  fresh('line').to(paint, { ink: 0, duration: 0.35 }).call(() => { Object.assign(paint, LINE); scene.dots = [] })
}

export function photoIn() {
  const t = freshPhoto()
  if (calm()) { Object.assign(paint, PHOTO_DONE, { photoFade: 0 }); return t.to(paint, { photoFade: 1, duration: 0.3 }) }
  Object.assign(paint, PHOTO)
  return t
    .to(paint, { sketch: 1, duration: 0.3, ease: 'none' })
    .to(paint, { wash: 1, duration: 0.75, ease: 'power1.in' }, 0.08)
    .to(paint, { focus: 1, duration: 0.7, ease: 'power1.in' }, 0.45)
    .to(paint, { photoWet: 0, duration: 0.4, ease: 'power2.inOut' }, 0.85)
}
export function photoOut() {
  const t = freshPhoto()
  if (calm()) return t.to(paint, { photoFade: 0, duration: 0.3 })
  return t
    .to(paint, { focus: 0, photoWet: 1, duration: 0.25, ease: 'power1.out' })
    .to(paint, { wash: 0, duration: 0.3, ease: 'power1.out' }, 0.15)
    .to(paint, { sketch: 0, duration: 0.15 }, 0.35)
}

/** Any input hurries the paint along to its finished state. */
export function hurry() {
  const speed = { wash: 7, line: 5, camera: 5, frame: 3, photo: 3 }
  for (const [name, t] of Object.entries(running)) if (t.isActive()) t.timeScale(speed[name as keyof typeof speed])
}
/** The hand takes over the globe. The paint finishes on its own. */
export function letGo() { hurry(); running.camera?.kill() }

/** The four frames of design/7-how-paint-moves.jpg. */
export const GLOBE_STAGES: Partial<Paint>[] = [
  { ...GLOBE, ...LINE, pencil: 1, reveal: 0.27 },
  { ...GLOBE, ...LINE, pencil: 1, reveal: 0.55 },
  { ...GLOBE, ...LINE, pencil: 1, reveal: 1 },
  { ...GLOBE_DONE, ...LINE_DONE },
]
export const PHOTO_STAGES: Partial<Paint>[] = [
  { ...PHOTO, sketch: 1, wash: 0.42 },
  { ...PHOTO, sketch: 1, wash: 0.8 },
  { ...PHOTO, sketch: 1, wash: 1, focus: 0.6 },
  PHOTO_DONE,
]
export function holdGlobe(i: number) { fresh('wash'); fresh('line'); paint.ink = 1; Object.assign(paint, GLOBE_STAGES[i]) }
export function holdPhoto(i: number) { freshPhoto(); Object.assign(paint, PHOTO_STAGES[i]) }
