import * as THREE from 'three'

/** Made once and shared by the globe and the photos. */
function once<T>(make: () => T) { let made: T | undefined; return () => (made ??= make()) }

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/**
 * Wrapping noise in a cube: three octaves, two channels, mean .5, deviation .25.
 * Cubic B-spline between lattice points, because washes need round lobes and
 * plain value noise gives square ones.
 */
export const noiseVolume = once(makeNoiseVolume)
function makeNoiseVolume(N = 128) {
  const out = new Uint16Array(N * N * N * 2)
  const upsample = (src: Float32Array, C: number, a: number, b: number) => {
    // Lengthens the last axis from C to N and rotates it to the front.
    const dst = new Float32Array(N * a * b)
    for (let i = 0; i < N; i++) {
      const f = (i / N) * C, i0 = Math.floor(f), t = f - i0
      const w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6]
      const at = [-1, 0, 1, 2].map((o) => (i0 + o + C) % C)
      for (let j = 0, n = i * a * b; j < a * b; j++, n++)
        dst[n] = src[j * C + at[0]] * w[0] + src[j * C + at[1]] * w[1] + src[j * C + at[2]] * w[2] + src[j * C + at[3]] * w[3]
    }
    return dst
  }
  for (let ch = 0; ch < 2; ch++) {
    const sum = new Float32Array(N * N * N)
    let amp = 1
    for (const C of [8, 16, 32]) {
      const rnd = mulberry(1000 + ch * 77 + C)
      let g: Float32Array = Float32Array.from({ length: C ** 3 }, rnd)
      g = upsample(g, C, C, C)
      g = upsample(g, C, N, C)
      g = upsample(g, C, N, N)
      for (let i = 0; i < sum.length; i++) sum[i] += (g[i] - 0.5) * amp
      amp *= 0.5
    }
    let m = 0, v = 0
    for (const s of sum) m += s
    m /= sum.length
    for (const s of sum) v += (s - m) ** 2
    const k = 0.25 / Math.sqrt(v / sum.length)
    for (let i = 0; i < sum.length; i++) out[i * 2 + ch] = THREE.DataUtils.toHalfFloat(0.5 + (sum[i] - m) * k)
  }
  const t = new THREE.Data3DTexture(out, N, N, N)
  t.format = THREE.RGFormat
  t.type = THREE.HalfFloatType
  t.minFilter = THREE.LinearMipmapNearestFilter // small levels keep fine grain cheap to read
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

/** Cold-press paper. R: tooth height. G: relief across. B: relief on the diagonal. */
export const paperTexture = once(makePaperTexture)
function makePaperTexture(N = 1024) {
  const h = new Float32Array(N * N)
  const layer = (cells: number, amp: number, seed: number) => {
    const rnd = mulberry(seed)
    const g = Float32Array.from({ length: cells * cells }, rnd)
    for (let y = 0; y < N; y++) {
      const fy = (y / N) * cells, y0 = Math.floor(fy), y1 = (y0 + 1) % cells, ty = fade(fy - y0)
      for (let x = 0; x < N; x++) {
        const fx = (x / N) * cells, x0 = Math.floor(fx), x1 = (x0 + 1) % cells, tx = fade(fx - x0)
        h[y * N + x] += amp * ((g[y0 * cells + x0] * (1 - tx) + g[y0 * cells + x1] * tx) * (1 - ty) + (g[y1 * cells + x0] * (1 - tx) + g[y1 * cells + x1] * tx) * ty - 0.5)
      }
    }
  }
  layer(223, 0.5, 1); layer(445, 0.45, 2); layer(111, 0.18, 3); layer(39, 0.12, 4)
  let v = 0
  for (const s of h) v += s * s
  const k = 1 / (Math.sqrt(v / h.length) * 2.5)
  const at = (x: number, y: number) => h[((y + N) % N) * N + ((x + N) % N)] * k
  const px = new Uint8Array(N * N * 4)
  const b = (s: number) => Math.max(0, Math.min(255, Math.round((s * 0.5 + 0.5) * 255)))
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4
    px[i] = b(at(x, y))
    px[i + 1] = b((at(x + 1, y) - at(x - 1, y)) * 0.8)
    // Mixed second derivative: gives the woven diagonal of the mockup paper.
    px[i + 2] = b((at(x + 1, y + 1) - at(x - 1, y + 1) - at(x + 1, y - 1) + at(x - 1, y - 1)) * 0.6)
    px[i + 3] = 255
  }
  const t = new THREE.DataTexture(px, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}

/** Splatter: where each drop lands never changes, so it reads as one painting. */
export function splatGeometry() {
  const rnd = mulberry(42)
  const drop: number[] = [], look: number[] = []
  const add = (n: number, wetOnly: number, near: number, spread: number, max: number, power: number) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2
      const R = near + spread * rnd() ** 2
      drop.push(Math.cos(a) * R, Math.sin(a) * R, 1.3 + max * rnd() ** power, 0.3 + rnd() * 0.45)
      look.push(0.75 + rnd() * 0.25, rnd() * Math.PI, rnd() < 0.42 ? 1 : 0, wetOnly)
    }
  }
  add(115, 0, 770, 215, 9.5, 4)
  add(95, 1, 835, 235, 17, 2.4)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setAttribute('aDrop', new THREE.InstancedBufferAttribute(new Float32Array(drop), 4))
  g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(look), 4))
  g.instanceCount = drop.length / 4
  return g
}
