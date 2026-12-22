import gsap from 'gsap'
import { paint, type Paint } from './state'

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const GLOBE = { pencil: 0, reveal: 0, wet: 1, stroke: 0, mirror: 0, bloom: 0 }
const GLOBE_DONE = { pencil: 1, reveal: 1, wet: 0, stroke: 1, mirror: 1, bloom: 1 }
const PHOTO = { sketch: 0, wash: 0, focus: 0, photoWet: 1, photoFade: 1 }
const PHOTO_DONE = { sketch: 1, wash: 1, focus: 1, photoWet: 0, photoFade: 1 }

let globe: gsap.core.Timeline | null = null
let photo: gsap.core.Timeline | null = null
const freshGlobe = () => { globe?.kill(); return (globe = gsap.timeline()) }
const freshPhoto = () => { photo?.kill(); return (photo = gsap.timeline()) }

/** Pencil, first drop, wet and running, dry, then bloom and line. */
export function paintGlobe() {
  const t = freshGlobe()
  if (calm()) { Object.assign(paint, GLOBE_DONE); return t }
  Object.assign(paint, GLOBE)
  return t
    .to(paint, { pencil: 1, duration: 1.1, ease: 'power1.inOut' })
    .to(paint, { reveal: 1, duration: 2.1, ease: 'power1.in' }, 0.7)
    .to(paint, { wet: 0, duration: 1.3, ease: 'power2.inOut' }, 2.75)
    .add(bloomTween(), 3.7)
    .add(strokeTween(), 4.2)
}
const bloomTween = () => gsap.fromTo(paint, { bloom: 0 }, { bloom: 1, duration: 1, ease: 'none', immediateRender: false })
const strokeTween = () => gsap.timeline()
  .fromTo(paint, { stroke: 0 }, { stroke: 1, duration: 4, ease: 'power1.inOut', immediateRender: false })
  .fromTo(paint, { mirror: 0 }, { mirror: 1, duration: 2.6, ease: 'power1.inOut', immediateRender: false }, 1.6)

export function paintLine() {
  const t = freshGlobe()
  Object.assign(paint, GLOBE_DONE)
  if (calm()) return t
  Object.assign(paint, { stroke: 0, mirror: 0, bloom: 0 })
  return t.add(bloomTween(), 0).add(strokeTween(), 0.5)
}
/** Wet the finished globe again and let it dry. */
export function rewet() {
  const t = freshGlobe()
  Object.assign(paint, GLOBE_DONE)
  return t.to(paint, { wet: 1, duration: 0.8, ease: 'power2.out' }).to(paint, { wet: 0, duration: 1.6, ease: 'power2.inOut' }, 1.3)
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
  if (globe?.isActive()) globe.timeScale(7)
  if (photo?.isActive()) photo.timeScale(3)
}

/** The four frames of design/7-how-paint-moves.jpg. */
export const GLOBE_STAGES: Partial<Paint>[] = [
  { ...GLOBE, pencil: 1, reveal: 0.27 },
  { ...GLOBE, pencil: 1, reveal: 0.55 },
  { ...GLOBE, pencil: 1, reveal: 1 },
  GLOBE_DONE,
]
export const PHOTO_STAGES: Partial<Paint>[] = [
  { ...PHOTO, sketch: 1, wash: 0.42 },
  { ...PHOTO, sketch: 1, wash: 0.8 },
  { ...PHOTO, sketch: 1, wash: 1, focus: 0.6 },
  PHOTO_DONE,
]
export function holdGlobe(i: number) { freshGlobe(); Object.assign(paint, GLOBE_STAGES[i]) }
export function holdPhoto(i: number) { freshPhoto(); Object.assign(paint, PHOTO_STAGES[i]) }
