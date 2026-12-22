import * as THREE from 'three'
import common from '../shaders/common.glsl?raw'
import globeFrag from '../shaders/globe.frag.glsl?raw'
import paperFrag from '../shaders/paper.frag.glsl?raw'
import ribbonFrag from '../shaders/ribbon.frag.glsl?raw'
import landFrag from '../shaders/land.frag.glsl?raw'
import splatFrag from '../shaders/splat.frag.glsl?raw'
import splatVert from '../shaders/splat.vert.glsl?raw'
import { camera, Pass, u } from './Pass'
import { land as ground, type Sheet } from '../land/land'
import { asset, scene, type Dot, type Ground, type Knob, type Paint, useUI } from './state'
import { noiseVolume, paperTexture, splatGeometry } from './textures'

const RAD = Math.PI / 180
/** Must match DOTS in globe.frag.glsl. */
const DOTS = 20
/** Where the first paint lands on an opening globe. */
const FIRST_DROP = { lat: 30, lon: -95 }
const unit = (p: { lat: number; lon: number }): [number, number, number] => [Math.cos(p.lat * RAD) * Math.sin(p.lon * RAD), Math.sin(p.lat * RAD), Math.cos(p.lat * RAD) * Math.cos(p.lon * RAD)]


/** CSS pixels, origin top left. */
export interface Layout { cx: number; cy: number; r: number; /** Where splatter may land: left, right, then half width and lowest edge of the search field. */ keep: [number, number, number, number]; /** A second globe, painting everything right of `split`. */ second?: { cx: number; cy: number; r: number; lat: number; lon: number; split: number; dots: number[]; drop: { lat: number; lon: number } }; /** Lay the map flat instead: half its width and height in radians. */ strip?: [number, number]; /** The painted ground: the line's height on the page, and CSS pixels per degree and per meter. */ walk?: { base: number; ppd: number; tall: number }; /** The ground around a place, over the globe. */ land?: { x: number; y: number; w: number; h: number; torn: readonly [number, number, number, number] } }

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

  constructor(private gl: THREE.WebGLRenderer, readonly low: boolean, flat = false) {
    const uNoise = { value: noiseVolume() }
    const uPaper = { value: paperTexture() }
    const loader = new THREE.TextureLoader()
    const define = (low ? '#define LOW\n' : '') + (flat ? '#define FLAT\n' : '')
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
      ...u('uCoast uGround uClimate uClimateMix uRadius uPencil uReveal uWet uStroke uMirror uInk uCoastWidth uWhite uDepth uEdge uGrain uGap uSpill uBrush uLine uShade uNight uUnroll', 'uCenter uView uPlace uStrip'),
      uNoise,
      uDrop: { value: new THREE.Vector3() }, uSun: { value: new THREE.Vector3(0, 0, 1) },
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
  }

  /** Real climate colors for the land. The globe can do without them. */
  private climate() {
    if (this.climateAsked) return this.climateAsked
    return (this.climateAsked = this.map(`climate${this.low ? '-small' : ''}.webp`).then((t) => { this.globe.set('uClimate', t); this.climateReady = true }, () => { this.climateAsked = null }))
  }

  private unrolling: Pass | null = null
  private ribbon: Pass | null = null
  private groundOf: Ground | null = null
  /** Two more shaders, made ready before anyone starts walking so nothing stutters. */
  prepareWalk() {
    if (this.unrolling) return
    const define = this.low ? '#define LOW\n' : ''
    this.unrolling = new Pass(`${define}#define FLAT\n#define UNROLL\n${common}${globeFrag}`, this.globe.mat.uniforms) // the very same settings
    this.ribbon = new Pass(define + common + ribbonFrag, {
      ...u('uAt uPpd uBase uPx uLat uReveal uTall uClimateReady uEdge uLine', 'uSize'), uNoise: this.globe.mat.uniforms.uNoise, uClimate: this.globe.mat.uniforms.uClimate, uCoast: this.globe.mat.uniforms.uCoast,
      uGround: { value: null }, uMark: { value: Array.from({ length: DOTS }, () => new THREE.Vector3()) },
    })
    for (const p of [this.unrolling, this.ribbon]) void this.gl.compileAsync(p.scene, camera).catch(() => {})
  }

  private landPass: Pass | null = null
  private landPaint = new Map<Sheet, THREE.DataTexture[]>()
  prepareLand() {
    if (this.landPass) return
    this.landPass = new Pass((this.low ? '#define LOW\n' : '') + common + landFrag, {
      ...u('uCss uPx uReliefM uClimateReady uEdge uLine uLineY uReveal uMirrored', 'uSize uTexels uHome uFrom'), uNoise: this.globe.mat.uniforms.uNoise, uClimate: this.globe.mat.uniforms.uClimate,
      ...Object.fromEntries(['uGround', 'uShapes', 'uRoads', 'uLines'].map((n) => [n, { value: null }])), ...Object.fromEntries(['uArea', 'uTorn', 'uMap', 'uWorld', 'uGlobe'].map((n) => [n, { value: new THREE.Vector4() }])),
    })
    void this.gl.compileAsync(this.landPass.scene, camera).catch(() => {})
  }
  private landTextures(s: Sheet) {
    let t = this.landPaint.get(s)
    if (!t) {
      const make = (data: Uint8Array | Uint16Array, format: THREE.PixelFormat, type: THREE.TextureDataType) => {
        const x = new THREE.DataTexture(data as never, s.w, s.h, format, type)
        x.minFilter = x.magFilter = THREE.LinearFilter; x.unpackAlignment = 1; x.needsUpdate = true
        return x
      }
      t = [make(s.ground, THREE.RGBAFormat, THREE.UnsignedByteType), make(s.shapes, THREE.RGBAFormat, THREE.UnsignedByteType), make(s.roads, THREE.RGFormat, THREE.UnsignedByteType), make(s.lines, THREE.RedFormat, THREE.HalfFloatType)]
      this.landPaint.set(s, t)
    }
    return t
  }
  /** The one or two paintings of the ground that are in play. */
  private renderLand(p: Paint, k: Record<Knob, number>, area: NonNullable<Layout['land']>, tw: number, th: number, css: number) {
    this.prepareLand()
    const f = this.landPass!, at = ground
    for (const [s, t] of this.landPaint) if (!at.sheets.includes(s)) { for (const x of t) x.dispose(); this.landPaint.delete(s) }
    // Map position of pixel 0, and per pixel. The map runs down, pixels run up.
    const per = 1 / at.k / css, x0 = at.x - (area.x + area.w / 2) / at.k, y0 = at.y + (th / css - area.y - area.h / 2) / at.k
    const pixel = (x: number, y: number) => [(x - x0) / per, (y0 - y) / per]
    f.set('uSize', [tw, th]); f.set('uArea', [area.x * css, th - (area.y + area.h) * css, area.w * css, area.h * css]); f.set('uTorn', [...area.torn])
    f.set('uGlobe', [x0, per, y0, -per]); f.set('uPx', 1.25 / css); f.set('uClimateReady', this.climateReady ? 1 : 0); f.set('uEdge', k.edge / 2); f.set('uLine', k.line)
    f.set('uHome', pixel(at.home.x, at.home.y)); f.set('uLineY', pixel(0, at.line)[1]); f.set('uMirrored', at.mirror ? 1 : 0)
    for (const s of at.sheets) {
      const scale = 2 ** (s.level / 2) * 1.25, wide = s.rect.x1 - s.rect.x0, tall = s.rect.y1 - s.rect.y0, t = this.landTextures(s)
      f.set('uGround', t[0]); f.set('uShapes', t[1]); f.set('uRoads', t[2]); f.set('uLines', t[3])
      f.set('uMap', [(x0 - s.rect.x0) / wide, (y0 - s.rect.y0) / tall, per / wide, -per / tall]); f.set('uTexels', [s.w, s.h])
      f.set('uWorld', [(x0 - at.home.x) * scale, (at.home.y - y0) * scale, per * scale, per * scale]); f.set('uCss', (wide * scale) / s.w)
      f.set('uReliefM', s.relief); f.set('uReveal', Math.min(p.cover, s.shown)); f.set('uFrom', pixel(s.from.x, s.from.y))
      this.gl.render(f.scene, camera)
    }
  }

  dispose() {
    for (const t of this.landPaint.values()) for (const x of t) x.dispose()
    const shared = new Set<unknown>([noiseVolume(), paperTexture()]) // other painters use them too
    this.target.dispose()
    for (const p of [this.globe, this.splat, this.paper, this.ribbon, this.unrolling, this.landPass]) {
      if (!p) continue
      for (const u of Object.values(p.mat.uniforms)) if (u.value instanceof THREE.Texture && !shared.has(u.value)) u.value.dispose()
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

    const walk = layout.walk
    if (walk || p.flat > 0) this.prepareWalk()
    const g = p.flat > 0 && this.unrolling ? this.unrolling : this.globe, d = this.splat
    g.set('uUnroll', 1 - p.flat); g.set('uNight', p.night); g.set('uSun', unit({ lat: p.sunLat, lon: p.sunLon }))
    g.set('uPlace', [p.lineLat * RAD, p.lineLon * RAD])
    g.set('uStroke', p.stroke); g.set('uMirror', p.mirror); g.set('uInk', p.ink)
    g.set('uWhite', k.white); g.set('uDepth', k.depth); g.set('uEdge', k.edge); g.set('uGap', k.gap)
    g.set('uSpill', k.spill); g.set('uBrush', k.brush); g.set('uLine', k.line * (layout.strip ? 1.7 : 1)); g.set('uShade', k.shade); g.set('uClimateMix', this.climateReady ? k.climate : 0)
    g.set('uGrain', k.grain * (1 - k.paperGrain))
    if (layout.strip) g.set('uStrip', layout.strip)
    d.set('uScreen', [tw, th])
    d.set('uKeep', [layout.keep[0] * dpr * s, layout.keep[1] * dpr * s, layout.keep[2] * dpr * s, (size.y - layout.keep[3] * dpr) * s])

    gl.autoClear = false
    gl.setRenderTarget(this.target)
    const one = (at: { cx: number; cy: number; r: number }, view: { lat: number; lon: number }, wash: { pencil: number; reveal: number; wet: number }, own: Dot[], drop: { lat: number; lon: number }) => {
      const center = [at.cx * dpr * s, (size.y - at.cy * dpr) * s], radius = at.r * dpr * s
      g.set('uCenter', center); g.set('uRadius', radius); g.set('uView', [view.lat * RAD, view.lon * RAD]); g.set('uDrop', unit(drop))
      g.set('uPencil', wash.pencil); g.set('uReveal', wash.reveal); g.set('uWet', wash.wet)
      const where = g.mat.uniforms.uDotAt.value as THREE.Vector3[], look = g.mat.uniforms.uDotLook.value as THREE.Vector2[]
      for (let i = 0; i < DOTS; i++) { const q = own[i]; look[i].set(q ? q.open : 0, q ? q.size : 0); if (q) where[i].set(...unit(q)) }
      d.set('uCenter', center); d.set('uRadius', radius); d.set('uReveal', wash.reveal); d.set('uWet', wash.wet); d.set('uAmount', layout.strip || p.flat > 0 ? 0 : 1 - p.compare)
      gl.render(g.scene, camera)
      gl.render(d.scene, camera)
    }
    const two = layout.second, covered = !!layout.land && p.cover >= 1 && ground.sheets.length > 0
    if (covered) { /* the globe is under the ground now */ } else if (two) {
      // Each globe paints its own side of the sheet.
      const x = Math.round(two.split * dpr * s)
      this.target.scissorTest = true
      this.target.scissor.set(0, 0, x, th); gl.setRenderTarget(this.target)
      one(layout, p, p, dots.filter((q) => !two.dots.includes(q.id)), FIRST_DROP)
      this.target.scissor.set(x, 0, tw - x, th); gl.setRenderTarget(this.target)
      one(two, two, { pencil: p.pencil2, reveal: p.reveal2, wet: p.wet2 }, dots.filter((q) => two.dots.includes(q.id)), two.drop)
      this.target.scissorTest = false; this.target.scissor.set(0, 0, tw, th)
    } else if (!(walk && p.ribbon >= 1)) one(layout, p, p, dots, FIRST_DROP)
    if (layout.land && ground.sheets.length) this.renderLand(p, k, layout.land, tw, th, dpr * s)
    const along = scene.ground
    if (walk && p.ribbon > 0 && along && this.ribbon) {
      const f = this.ribbon
      if (this.groundOf !== along) {
        this.groundOf = along
        ;(f.mat.uniforms.uGround.value as THREE.Texture | null)?.dispose()
        const t = new THREE.DataTexture(along.cells, 2160, 2, THREE.RGBAFormat, THREE.FloatType)
        t.needsUpdate = true
        f.set('uGround', t)
      }
      f.set('uSize', [tw, th]); f.set('uAt', p.lon); f.set('uPpd', walk.ppd * dpr * s); f.set('uBase', (size.y - walk.base * dpr) * s)
      f.set('uPx', 1.6 / (dpr * s)); f.set('uTall', walk.tall * dpr * s); f.set('uLat', along.lat * RAD)
      f.set('uReveal', p.ribbon); f.set('uClimateReady', this.climateReady ? 1 : 0); f.set('uEdge', k.edge / 2); f.set('uLine', k.line)
      const marks = f.mat.uniforms.uMark.value as THREE.Vector3[], shown = dots.filter((q) => q.kind !== 'mirror')
      for (let i = 0; i < DOTS; i++) { const q = shown[i]; if (q) marks[i].set((((((q.lon - p.lon) % 360) + 540) % 360) - 180) * walk.ppd * dpr * s, q.open, q.size); else marks[i].set(0, 0, 0) }
      gl.render(f.scene, camera)
    }
    gl.setRenderTarget(null)

    const paperScale = 2 / Math.max(dpr, 1) / (dpr < 1.5 ? 2 : 1)
    const f = this.paper
    f.set('uTexel', [1 / tw, 1 / th]); f.set('uInvScreen', [1 / size.x, 1 / size.y])
    f.set('uPaperScale', paperScale); f.set('uSmooth', this.low ? 0 : k.smooth); f.set('uBleed', k.bleed)
    f.set('uGrain', k.grain); f.set('uPaperGrain', k.paperGrain); f.set('uTooth', k.tooth)
    gl.render(f.scene, camera)
  }
}
