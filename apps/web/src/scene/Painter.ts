import * as THREE from 'three'
import common from '../shaders/common.glsl?raw'
import globeFrag from '../shaders/globe.frag.glsl?raw'
import paperFrag from '../shaders/paper.frag.glsl?raw'
import photoFrag from '../shaders/photo.frag.glsl?raw'
import prepFrag from '../shaders/photoPrep.frag.glsl?raw'
import splatFrag from '../shaders/splat.frag.glsl?raw'
import splatVert from '../shaders/splat.vert.glsl?raw'
import { type Knob, type Paint, place } from './state'
import { noiseVolume, paperTexture, splatGeometry } from './textures'

const RAD = Math.PI / 180
const FULL = `precision highp float; in vec3 position; out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`

export interface Rect { x: number; y: number; w: number; h: number }
/** CSS pixels, origin top left. */
export interface Layout { cx: number; cy: number; r: number; photo: Rect | null }

const tri = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
const camera = new THREE.Camera()

class Pass {
  readonly mat: THREE.RawShaderMaterial
  readonly scene = new THREE.Scene()
  constructor(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, opts: Partial<THREE.ShaderMaterialParameters> = {}, geometry: THREE.BufferGeometry = tri) {
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: FULL, depthTest: false, depthWrite: false, ...opts,
      fragmentShader, uniforms,
    })
    const mesh = new THREE.Mesh(geometry, this.mat)
    mesh.frustumCulled = false
    this.scene.add(mesh)
  }
  set(name: string, v: unknown) {
    const u = this.mat.uniforms[name]
    if (u.value?.set && Array.isArray(v)) u.value.set(...v)
    else u.value = v
  }
}
const u = (names: string, vec2 = '') => ({
  ...Object.fromEntries(names.split(' ').filter(Boolean).map((n) => [n, { value: 0 as unknown }])),
  ...Object.fromEntries(vec2.split(' ').filter(Boolean).map((n) => [n, { value: new THREE.Vector2() as unknown }])),
})

export class Painter {
  private target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, generateMipmaps: false })
  private globe: Pass
  private splat: Pass
  private paper: Pass
  private photo: Pass
  private photoReady = false
  readonly loaded: Promise<unknown>

  constructor(private gl: THREE.WebGLRenderer) {
    const uNoise = { value: noiseVolume() }
    const uPaper = { value: paperTexture() }
    const loader = new THREE.TextureLoader()
    const map = async (url: string, clampX = false) => {
      const t = await loader.loadAsync(url)
      t.colorSpace = THREE.NoColorSpace
      t.wrapS = clampX ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping
      t.minFilter = THREE.LinearMipmapLinearFilter
      t.anisotropy = 8
      gl.initTexture(t)
      return t
    }
    this.globe = new Pass(common + globeFrag, {
      ...u('uCoast uGround uClimate uClimateMix uRadius uPencil uReveal uWet uStroke uMirror uBloom uWhite uDepth uEdge uGrain uGap uSpill uBrush uLine uShade', 'uCenter uView uPlace'),
      uNoise,
    })
    this.splat = new Pass(common + splatFrag, { ...u('uRadius uReveal uWet uAmount', 'uCenter uScreen'), uNoise }, {
      vertexShader: splatVert, transparent: true, blending: THREE.CustomBlending,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      side: THREE.DoubleSide,
    }, splatGeometry())
    this.paper = new Pass(common + paperFrag, { ...u('uPaperScale uSmooth uBleed uGrain uPaperGrain uTooth', 'uTexel uInvScreen'), uPaint: { value: this.target.texture }, uPaper, uNoise })
    this.photo = new Pass(common + photoFrag, {
      ...u('uPhoto uPainted uPaperScale uTooth uSketch uWash uFocus uWet uFadeIn uEdge uSeed', 'uInvScreen uSize uOrigin'), uPaper, uNoise,
    }, { transparent: true })
    this.loaded = Promise.all([
      map('/coast.png').then((t) => this.globe.set('uCoast', t)),
      map('/ground.png').then((t) => this.globe.set('uGround', t)),
      map('/climate.png').then((t) => this.globe.set('uClimate', t)),
      map('/sample-photo.jpg', true).then((t) => this.preparePhoto(t)),
    ])
  }

  /** Paints a loose version of the photo and sketches its outlines, once. */
  private preparePhoto(src: THREE.Texture) {
    const img = src.image as HTMLImageElement
    const w = 640, h = Math.round((640 * img.height) / img.width)
    const make = () => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false })
    const a = make(), b = make()
    const prep = new Pass(common + prepFrag, u('uSrc uSketch', 'uTexel'))
    prep.set('uTexel', [1 / w, 1 / h])
    const steps: [THREE.Texture, THREE.WebGLRenderTarget, number][] = [[src, a, 1], [a.texture, b, 0], [b.texture, a, 0]]
    for (const [from, to, sketch] of steps) {
      prep.set('uSrc', from)
      prep.set('uSketch', sketch)
      this.gl.setRenderTarget(to)
      this.gl.render(prep.scene, camera)
    }
    this.gl.setRenderTarget(null)
    b.dispose()
    prep.mat.dispose()
    this.photo.set('uPhoto', src)
    this.photo.set('uPainted', a.texture)
    this.photoReady = true
  }

  render(p: Paint, k: Record<Knob, number>, layout: Layout) {
    const { gl } = this
    const size = gl.getDrawingBufferSize(new THREE.Vector2())
    const dpr = gl.getPixelRatio()
    const tw = Math.max(2, Math.round(size.x * k.scale)), th = Math.max(2, Math.round(size.y * k.scale))
    if (this.target.width !== tw || this.target.height !== th) this.target.setSize(tw, th)
    const s = tw / size.x
    const center = [layout.cx * dpr * s, (size.y - layout.cy * dpr) * s]
    const radius = layout.r * dpr * s

    const g = this.globe
    g.set('uCenter', center); g.set('uRadius', radius)
    g.set('uView', [p.lat * RAD, p.lon * RAD]); g.set('uPlace', [place.lat, place.lon])
    g.set('uPencil', p.pencil); g.set('uReveal', p.reveal); g.set('uWet', p.wet)
    g.set('uStroke', p.stroke); g.set('uMirror', p.mirror); g.set('uBloom', p.bloom)
    g.set('uWhite', k.white); g.set('uDepth', k.depth); g.set('uEdge', k.edge); g.set('uGap', k.gap)
    g.set('uSpill', k.spill); g.set('uBrush', k.brush); g.set('uLine', k.line); g.set('uShade', k.shade); g.set('uClimateMix', k.climate)
    g.set('uGrain', k.grain * (1 - k.paperGrain))
    const d = this.splat
    d.set('uCenter', center); d.set('uScreen', [tw, th]); d.set('uRadius', radius)
    d.set('uReveal', p.reveal); d.set('uWet', p.wet); d.set('uAmount', 1)

    gl.autoClear = false
    gl.setRenderTarget(this.target)
    gl.render(g.scene, camera)
    gl.render(d.scene, camera)
    gl.setRenderTarget(null)

    const paperScale = 2 / Math.max(dpr, 1) / (dpr < 1.5 ? 2 : 1)
    const f = this.paper
    f.set('uTexel', [1 / tw, 1 / th]); f.set('uInvScreen', [1 / size.x, 1 / size.y])
    f.set('uPaperScale', paperScale); f.set('uSmooth', k.smooth); f.set('uBleed', k.bleed)
    f.set('uGrain', k.grain); f.set('uPaperGrain', k.paperGrain); f.set('uTooth', k.tooth)
    gl.render(f.scene, camera)

    if (this.photoReady && layout.photo && p.photoFade > 0) {
      const q = this.photo, r = layout.photo
      q.set('uInvScreen', [1 / size.x, 1 / size.y]); q.set('uSize', [r.w * dpr, r.h * dpr])
      q.set('uOrigin', [r.x * dpr, size.y - (r.y + r.h) * dpr])
      q.set('uPaperScale', paperScale); q.set('uTooth', k.tooth); q.set('uEdge', k.edge); q.set('uSeed', 1)
      q.set('uSketch', p.sketch); q.set('uWash', p.wash); q.set('uFocus', p.focus); q.set('uWet', p.photoWet); q.set('uFadeIn', p.photoFade)
      const m = r.w * 0.16
      gl.setScissorTest(true)
      gl.setScissor(r.x - m, innerHeight - (r.y + r.h) - m, r.w + 2 * m, r.h + 2 * m)
      gl.render(q.scene, camera)
      gl.setScissorTest(false)
    }
  }
}
