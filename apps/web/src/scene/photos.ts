// Paints photos into small canvases on the page. One hidden WebGL canvas does
// the work for all of them, so they scroll, clip and print like any image.
import gsap from 'gsap'
import * as THREE from 'three'
import common from '../shaders/common.glsl?raw'
import photoFrag from '../shaders/photo.frag.glsl?raw'
import prepFrag from '../shaders/photoPrep.frag.glsl?raw'
import { camera, Pass, u } from './Pass'
import { useUI } from './state'
import { noiseVolume, paperTexture } from './textures'
import { calm, extra } from './timelines'

export interface Stage { sketch: number; wash: number; focus: number; wet: number; fade: number }
const START: Stage = { sketch: 0, wash: 0, focus: 0, wet: 1, fade: 1 }
export const DONE: Stage = { sketch: 1, wash: 1, focus: 1, wet: 0, fade: 1 }
/** The lower row of design/7-how-paint-moves.jpg. */
export const PHOTO_STAGES: Stage[] = [{ ...START, sketch: 1, wash: 0.42 }, { ...START, sketch: 1, wash: 0.8 }, { ...START, sketch: 1, wash: 1, focus: 0.6 }, DONE]

/** Sketch, painted, coming into focus, just the photo. */
export function photoIn(s: Stage, delay: number, onUpdate: () => void) {
  const t = gsap.timeline({ onUpdate, delay })
  extra.add(t)
  if (calm()) { Object.assign(s, DONE, { fade: 0 }); return t.to(s, { fade: 1, duration: 0.3 }) }
  Object.assign(s, START)
  return t
    .to(s, { sketch: 1, duration: 0.3, ease: 'none' })
    .to(s, { wash: 1, duration: 0.75, ease: 'power1.in' }, 0.08)
    .to(s, { focus: 1, duration: 0.7, ease: 'power1.in' }, 0.45)
    .to(s, { wet: 0, duration: 0.4, ease: 'power2.inOut' }, 0.85)
}
/** The same in reverse, quickly. */
export function photoOut(s: Stage, onUpdate: () => void) {
  const t = gsap.timeline({ onUpdate })
  if (calm()) return t.to(s, { fade: 0, duration: 0.3 })
  return t
    .to(s, { focus: 0, wet: 1, duration: 0.25, ease: 'power1.out' })
    .to(s, { wash: 0, duration: 0.3, ease: 'power1.out' }, 0.15)
    .to(s, { sketch: 0, duration: 0.15 }, 0.35)
}

export const ratio = () => Math.min(2, devicePixelRatio || 1)
/** Room around a photo for wet paint to run into, on each side. */
export const spill = (w: number, h: number) => Math.round(0.16 * Math.max(w, h * 1.45))

export interface Ready { source: HTMLCanvasElement; w: number; h: number; photo: THREE.Texture | null; painted: THREE.WebGLRenderTarget | null }

let gl: THREE.WebGLRenderer | null | undefined
let pass: Pass
function renderer() {
  if (gl !== undefined) return gl
  try {
    gl = new THREE.WebGLRenderer({ alpha: true, antialias: false, depth: false })
    gl.outputColorSpace = THREE.LinearSRGBColorSpace // photo colors pass through untouched
    gl.autoClear = false
    gl.domElement.addEventListener('webglcontextlost', () => { gl = undefined }) // the next photo starts a new one
    pass = new Pass(common + photoFrag, { ...u('uPhoto uPainted uPaperScale uTooth uSketch uWash uFocus uWet uFadeIn uEdge uSeed uTorn uRun', 'uInvScreen uSize uOrigin'), uPaper: { value: paperTexture() }, uNoise: { value: noiseVolume() } }, { blending: THREE.NoBlending })
  } catch { gl = null } // photos still show, without paint
  return gl
}

/** Crops the photo to its frame, paints a loose version of it and sketches its outlines. */
export async function prepare(blob: Blob, w: number, h: number): Promise<Ready> {
  const img = await createImageBitmap(blob)
  const source = document.createElement('canvas')
  source.width = w; source.height = h
  const s = Math.max(w / img.width, h / img.height), ctx = source.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s)
  img.close()
  const g = renderer()
  if (!g) return { source, w, h, photo: null, painted: null }
  const photo = new THREE.CanvasTexture(source)
  photo.colorSpace = THREE.NoColorSpace; photo.generateMipmaps = false; photo.minFilter = THREE.LinearFilter
  const pw = Math.round(Math.min(640, Math.max(360, w))), ph = Math.round((pw * h) / w)
  const make = () => new THREE.WebGLRenderTarget(pw, ph, { depthBuffer: false })
  const a = make(), b = make()
  const prep = new Pass(common + prepFrag, u('uSrc uSketch', 'uTexel'))
  prep.set('uTexel', [1 / pw, 1 / ph])
  for (const [from, to, sketch] of [[photo, a, 1], [a.texture, b, 0], [b.texture, a, 0]] as const) {
    prep.set('uSrc', from); prep.set('uSketch', sketch)
    g.setRenderTarget(to); g.render(prep.scene, camera)
  }
  g.setRenderTarget(null)
  b.dispose(); prep.mat.dispose()
  return { source, w, h, photo, painted: a }
}
export function release(r: Ready | null) { r?.photo?.dispose(); r?.painted?.dispose() }

/** Draws one moment of one photo into a canvas that is `spill` larger on every side. */
export function drawPhoto(ctx: CanvasRenderingContext2D, r: Ready, s: Stage, seed: number, dpr = ratio()) {
  const m = spill(r.w, r.h), w = r.w + 2 * m, h = r.h + 2 * m
  const g = r.photo && renderer()
  if (!g) { ctx.globalAlpha = s.fade * s.focus; ctx.drawImage(r.source, m, m); ctx.globalAlpha = 1; return }
  const c = g.domElement
  if (c.width < w || c.height < h) g.setSize(Math.max(c.width, w), Math.max(c.height, h), false)
  g.setViewport(0, 0, w, h); g.setScissor(0, 0, w, h); g.setScissorTest(true)
  const { edge, tooth } = useUI.getState().knobs
  pass.set('uPhoto', r.photo); pass.set('uPainted', r.painted!.texture); pass.set('uSeed', seed)
  pass.set('uInvScreen', [1 / w, 1 / h]); pass.set('uSize', [r.w, r.h]); pass.set('uOrigin', [m, m])
  pass.set('uPaperScale', 2 / dpr / (dpr < 1.5 ? 2 : 1)); pass.set('uTooth', tooth); pass.set('uEdge', edge)
  // Small photos need a bolder tear to read as torn paper. On large ones paint runs less far.
  const long = Math.max(r.w, r.h * 1.45) / dpr
  pass.set('uTorn', Math.min(1.7, Math.max(1, 620 / long))); pass.set('uRun', Math.min(1, 480 / long))
  pass.set('uSketch', s.sketch); pass.set('uWash', s.wash); pass.set('uFocus', s.focus); pass.set('uWet', s.wet); pass.set('uFadeIn', s.fade)
  g.clear(); g.render(pass.scene, camera)
  ctx.drawImage(c, 0, c.height - h, w, h, 0, 0, w, h) // the painted corner is the lower left one
}
