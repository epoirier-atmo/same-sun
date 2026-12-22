import * as THREE from 'three'
import common from '../shaders/common.glsl?raw'
import globeFrag from '../shaders/globe.frag.glsl?raw'
import paperFrag from '../shaders/paper.frag.glsl?raw'
import splatFrag from '../shaders/splat.frag.glsl?raw'
import splatVert from '../shaders/splat.vert.glsl?raw'
import { camera, Pass, u } from './Pass'
import { asset, type Dot, type Knob, type Paint, useUI } from './state'
import { noiseVolume, paperTexture, splatGeometry } from './textures'

const RAD = Math.PI / 180
/** Must match DOTS in globe.frag.glsl. */
const DOTS = 20


/** CSS pixels, origin top left. */
export interface Layout { cx: number; cy: number; r: number; /** Where splatter may land: left, right, then half width and lowest edge of the search field. */ keep: [number, number, number, number] }

export class Painter {
  private target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false })
  private globe: Pass
  private splat: Pass
  private paper: Pass
  private climateReady = false
  readonly loaded: Promise<unknown>

  private climateAsked: Promise<void> | null = null
  private map: (name: string, clampX?: boolean) => Promise<THREE.Texture>
  /** Goes up when something finishes loading, so a still picture knows to repaint. */
  version = 0

  constructor(private gl: THREE.WebGLRenderer, readonly low: boolean) {
    const uNoise = { value: noiseVolume() }
    const uPaper = { value: paperTexture() }
    const loader = new THREE.TextureLoader()
    const define = low ? '#define LOW\n' : ''
    this.map = async (name, clampX = false) => {
      const t = await loader.loadAsync(asset(name))
      t.colorSpace = THREE.NoColorSpace
      t.wrapS = clampX ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.anisotropy = low ? 2 : 8
      gl.initTexture(t)
      this.version++
      return t
    }
    this.globe = new Pass(define + common + globeFrag, {
      ...u('uCoast uGround uClimate uClimateMix uRadius uPencil uReveal uWet uStroke uMirror uInk uCoastWidth uWhite uDepth uEdge uGrain uGap uSpill uBrush uLine uShade', 'uCenter uView uPlace'),
      uNoise,
      uDrop: { value: new THREE.Vector3() },
      uDotAt: { value: Array.from({ length: DOTS }, () => new THREE.Vector3()) },
      uDotLook: { value: Array.from({ length: DOTS }, () => new THREE.Vector2()) },
    })
    this.splat = new Pass(common + splatFrag, { ...u('uRadius uReveal uWet uAmount', 'uCenter uScreen'), uKeep: { value: new THREE.Vector4() }, uNoise }, {
      vertexShader: splatVert, transparent: true, blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      side: THREE.DoubleSide,
    }, splatGeometry())
    this.paper = new Pass(common + paperFrag, { ...u('uPaperScale uSmooth uBleed uGrain uPaperGrain uTooth', 'uTexel uInvScreen'), uPaint: { value: this.target.texture }, uPaper, uNoise })
    const size = low ? '-small' : ''
    this.loaded = Promise.all([
      this.map(`coast${size}.webp`).then((t) => { this.globe.set('uCoast', t); this.globe.set('uCoastWidth', (t.image as HTMLImageElement).width) }),
      useUI.getState().knobs.climate > 0 && this.climate(),
      this.map(`ground${size}.webp`).then((t) => this.globe.set('uGround', t)),
    ])
    const [lat, lon] = [30 * RAD, -95 * RAD]
    this.globe.set('uDrop', [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)])
  }

  /** Real climate colors for the land. The globe can do without them. */
  private climate() {
    if (this.climateAsked) return this.climateAsked
    return (this.climateAsked = this.map(`climate${this.low ? '-small' : ''}.webp`).then((t) => { this.globe.set('uClimate', t); this.climateReady = true }, () => { this.climateAsked = null }))
  }

  dispose() {
    this.target.dispose()
    for (const p of [this.globe, this.splat, this.paper]) {
      for (const u of Object.values(p.mat.uniforms)) if (u.value instanceof THREE.Texture) u.value.dispose()
      p.mat.dispose()
    }
  }

  render(p: Paint, dots: Dot[], k: Record<Knob, number>, layout: Layout) {
    const { gl } = this
    if (k.climate > 0) void this.climate()
    const size = gl.getDrawingBufferSize(new THREE.Vector2())
    const dpr = gl.getPixelRatio()
    const tw = Math.max(2, Math.round(size.x * k.scale)), th = Math.max(2, Math.round(size.y * k.scale))
    if (this.target.width !== tw || this.target.height !== th) this.target.setSize(tw, th)
    const s = tw / size.x
    const center = [layout.cx * dpr * s, (size.y - layout.cy * dpr) * s]
    const radius = layout.r * dpr * s

    const g = this.globe
    g.set('uCenter', center); g.set('uRadius', radius)
    g.set('uView', [p.lat * RAD, p.lon * RAD]); g.set('uPlace', [p.lineLat * RAD, p.lineLon * RAD])
    g.set('uPencil', p.pencil); g.set('uReveal', p.reveal); g.set('uWet', p.wet)
    g.set('uStroke', p.stroke); g.set('uMirror', p.mirror); g.set('uInk', p.ink)
    const at = g.mat.uniforms.uDotAt.value as THREE.Vector3[], look = g.mat.uniforms.uDotLook.value as THREE.Vector2[]
    for (let i = 0; i < DOTS; i++) {
      const d = dots[i]
      look[i].set(d ? d.open : 0, d ? d.size : 0)
      if (d) at[i].set(Math.cos(d.lat * RAD) * Math.sin(d.lon * RAD), Math.sin(d.lat * RAD), Math.cos(d.lat * RAD) * Math.cos(d.lon * RAD))
    }
    g.set('uWhite', k.white); g.set('uDepth', k.depth); g.set('uEdge', k.edge); g.set('uGap', k.gap)
    g.set('uSpill', k.spill); g.set('uBrush', k.brush); g.set('uLine', k.line); g.set('uShade', k.shade); g.set('uClimateMix', this.climateReady ? k.climate : 0)
    g.set('uGrain', k.grain * (1 - k.paperGrain))
    const d = this.splat
    d.set('uCenter', center); d.set('uScreen', [tw, th]); d.set('uRadius', radius)
    d.set('uReveal', p.reveal); d.set('uWet', p.wet); d.set('uAmount', 1)
    d.set('uKeep', [layout.keep[0] * dpr * s, layout.keep[1] * dpr * s, layout.keep[2] * dpr * s, (size.y - layout.keep[3] * dpr) * s])

    gl.autoClear = false
    gl.setRenderTarget(this.target)
    gl.render(g.scene, camera)
    gl.render(d.scene, camera)
    gl.setRenderTarget(null)

    const paperScale = 2 / Math.max(dpr, 1) / (dpr < 1.5 ? 2 : 1)
    const f = this.paper
    f.set('uTexel', [1 / tw, 1 / th]); f.set('uInvScreen', [1 / size.x, 1 / size.y])
    f.set('uPaperScale', paperScale); f.set('uSmooth', this.low ? 0 : k.smooth); f.set('uBleed', k.bleed)
    f.set('uGrain', k.grain); f.set('uPaperGrain', k.paperGrain); f.set('uTooth', k.tooth)
    gl.render(f.scene, camera)
  }
}
