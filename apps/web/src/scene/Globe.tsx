import { Gesture } from '@same-sun/core'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector2 } from 'three'
import { useJourney } from '../journey'
import { halt, land, pan, tendLand, zoomAt } from '../land/land'
import { followers, landArea, layoutFor, measureSheet, room, sheet } from './layout'
import { Painter } from './Painter'
import { paint, scene, tale, useUI } from './state'
import { calm, letGo } from './timelines'

/** GPU time per frame, where the browser allows measuring it. */
class GpuTimer {
  private ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
  private pending: WebGLQuery[] = []
  private open: WebGLQuery | null = null
  ms: number | null = null
  constructor(private gl: WebGL2RenderingContext) { this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') }
  begin() {
    if (!this.ext || this.pending.length > 4) return
    this.open = this.gl.createQuery()
    if (this.open) this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.open)
  }
  end() {
    if (!this.ext) return
    if (this.open) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.pending.push(this.open); this.open = null }
    const q = this.pending[0]
    if (q && this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) {
      const v = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6
      if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) this.ms = this.ms === null ? v : this.ms * 0.9 + v * 0.1
      this.gl.deleteQuery(q)
      this.pending.shift()
    }
  }
}

export function Globe({ onReady }: { onReady: () => void }) {
  const { gl, size } = useThree()
  const quality = useUI((s) => s.quality)
  const painter = useMemo(() => new Painter(gl, quality === 'low'), [gl, quality])
  useEffect(() => () => painter.dispose(), [painter])
  // The shaders for walking the line are compiled while nobody is waiting for them.
  useEffect(() => useJourney.subscribe((s) => { if (s.view === 'made') setTimeout(() => painter.prepareWalk(), 1500); else if (s.view === 'line' && s.line.length) setTimeout(() => painter.prepareWalk(), 6500) }), [painter])
  const last = useRef('')
  const timer = useMemo(() => new GpuTimer(gl.getContext() as WebGL2RenderingContext), [gl])
  const spin = useRef({ held: false, vx: 0, vy: 0, idle: 9 })
  const clock = useRef({ t: 0, n: 0, worst: 0, slow: 0 })

  useEffect(() => { painter.loaded.then(onReady, () => useUI.setState({ failed: true })) }, [painter, onReady])

  useEffect(() => {
    const el = gl.domElement
    const s = spin.current
    const g = new Gesture()
    const per = () => 57.3 / layoutFor(size.width, size.height).r
    const onLand = () => land.on && paint.cover > 0.5
    const walking = () => paint.walk > 0.5
    // Names float over the globe, so a finger that lands on one can still turn it.
    const ours = (e: Event) => e.target === el || !!(e.target as Element).closest?.('.labels, .post')
    const down = (e: PointerEvent) => {
      if (!ours(e) || (e.pointerType === 'mouse' && e.button !== 0)) return
      letGo(); halt(); s.held = true; s.vx = s.vy = 0
      g.down(e.pointerId, e.clientX, e.clientY, e.timeStamp)
      if (e.target === el) el.setPointerCapture(e.pointerId)
    }
    const move = (e: PointerEvent) => {
      if (!g.held) return
      const { dx, dy, scale } = g.move(e.pointerId, e.clientX, e.clientY, e.timeStamp), deg = per()
      if (land.on) { if (onLand()) { pan(dx, dy); if (scale !== 1) zoomAt(g.middle.x, g.middle.y, scale) } return }
      paint.lon -= dx * deg
      if (walking()) return
      paint.lat = Math.max(-80, Math.min(80, paint.lat + dy * deg))
      paint.zoom = Math.max(0.7, Math.min(4, paint.zoom * scale))
    }
    const up = (e: PointerEvent) => {
      if (!g.held) return
      const { vx, vy } = g.up(e.pointerId, e.timeStamp)
      if (g.held) return
      if (land.on) { s.held = false; s.vx = s.vy = 0; if (onLand()) { land.vx = Math.max(-2500, Math.min(2500, vx)); land.vy = Math.max(-2500, Math.min(2500, vy)) } return }
      const deg = per(), most = (v: number) => Math.max(-150, Math.min(150, v)) // degrees a second, about 45 degrees in all
      s.held = false; s.idle = 0; s.vx = most(-vx * deg); s.vy = walking() ? 0 : most(vy * deg)
    }
    const stop = () => { g.cancel(); s.held = false; s.idle = 0; s.vx = s.vy = 0 }
    // Letting go over a name after a drag is not a click on it.
    const click = (e: MouseEvent) => { if (g.traveled > 8 && ours(e)) { e.stopPropagation(); e.preventDefault() } g.traveled = 0 }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      letGo()
      if (land.on) { if (onLand()) { halt(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))) } return }
      if (paint.walk > 0.5) { paint.lon += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 57.3 / layoutFor(size.width, size.height).r; return }
      paint.zoom = Math.max(0.7, Math.min(4, paint.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))))
    }
    // Safari has its own ideas about pinching: the page, or all the tabs. Not over the paint.
    const mine = (e: Event) => { if (ours(e) || land.on) e.preventDefault() }
    const two = (e: TouchEvent) => { if (e.touches.length > 1 && (ours(e) || land.on) && e.cancelable) e.preventDefault() }
    for (const n of ['gesturestart', 'gesturechange']) document.addEventListener(n, mine, { passive: false })
    document.addEventListener('touchmove', two, { passive: false })
    el.addEventListener('wheel', wheel, { passive: false })
    addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up)
    addEventListener('pointercancel', stop); addEventListener('blur', stop); addEventListener('click', click, true)
    return () => {
      for (const n of ['gesturestart', 'gesturechange']) document.removeEventListener(n, mine)
      document.removeEventListener('touchmove', two)
      el.removeEventListener('wheel', wheel)
      removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up)
      removeEventListener('pointercancel', stop); removeEventListener('blur', stop); removeEventListener('click', click, true)
    }
  }, [gl, size])

  useEffect(() => {
    const measure = () => measureSheet(size.width, size.height)
    measure()
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [size])
  const cut = useRef('')
  /** The globe keeps to its own part of a phone, so everything else belongs to the scrolling words. */
  const makeRoom = (dt: number) => {
    const most = document.documentElement.scrollHeight > innerHeight + 1 ? Math.max(0, scrollY) : 0
    if (sheet.glide) { sheet.y += (most - sheet.y) * (calm() ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(most - sheet.y) < 1) sheet.glide = false }
    else sheet.y = most
    const words = paint.line + paint.place + paint.compare + paint.land + paint.made + (tale.on ? paint.walk : 0)
    let width = '', height = '', mask = '', tucked = false, leaving = false
    if (sheet.kind === 'tall') {
      const { now, open } = room()
      if (paint.land < 0.5) { tucked = open < 0.12; leaving = open < 0.88 }
      if (words > 0.02) { height = `${now.toFixed(1)}px`; mask = `linear-gradient(#000 ${(now - 14).toFixed(1)}px, transparent ${now.toFixed(1)}px)` }
    } else if (sheet.kind === 'wide' && words > 0.02) {
      const now = sheet.w * (1 - 0.5 * (words - paint.land) - 0.38 * paint.land)
      width = `${now.toFixed(1)}px`; mask = `linear-gradient(90deg, #000 ${(now - 18).toFixed(1)}px, transparent ${now.toFixed(1)}px)`
    }
    if (width + height !== cut.current) {
      cut.current = width + height
      // A box of that size, not a clip-path: iPhones would still give touches on the hidden part to the globe.
      const el = gl.domElement.closest<HTMLElement>('.stage')
      if (el) { el.style.width = width; el.style.height = height; el.style.maskImage = mask; el.style.webkitMaskImage = mask }
    }
    const ui = useUI.getState()
    if (ui.tucked !== tucked || ui.leaving !== leaving) useUI.setState({ tucked, leaving })
  }

  useFrame((_, dt) => {
    makeRoom(dt)
    const ui = useUI.getState()
    const s = spin.current
    const step = Math.min(dt, 0.05)
    tendLand(step, s.held, landArea())
    if (!s.held) {
      s.idle += step
      paint.lon += s.vx * step; paint.lat = Math.max(-80, Math.min(80, paint.lat + s.vy * step))
      const drag = Math.exp(-step * 3.2)
      s.vx *= drag; s.vy *= drag
      if (ui.auto && !calm()) paint.lon -= ui.knobs.drift * step * Math.min(1, Math.max(0, s.idle - 1.5) / 2) * paint.opening
    }
    // Blooms open as the brush passes them. They share the line's own progress.
    for (const d of scene.dots) {
      if (d.kind === 'home') d.open = paint.bloom
      else {
        const along = ((((d.lon - paint.lineLon) % 360) + 360) % 360) / 360
        const passed = (d.kind === 'mirror' ? paint.mirror : paint.stroke) * 1.02 > along
        d.open = passed ? Math.min(1, d.open + step / 0.8) : 0
      }
      const full = d.id === scene.focus ? 1 : d.kind === 'home' ? 0.8 : d.kind === 'line' ? 0.42 : 0.34
      d.size += (full - d.size) * Math.min(1, step * 5)
      if (Math.abs(full - d.size) < 0.002) d.size = full
    }
    const layout = layoutFor(size.width, size.height)
    if (ui.close !== (paint.zoom > 1.15)) useUI.setState({ close: paint.zoom > 1.15 })
    // A still picture is not painted twice. Saves battery.
    const knobs = tale.on ? { ...ui.knobs, climate: ui.knobs.climate * tale.climate } : ui.knobs
    const look = [Object.values(paint), Object.values(knobs), JSON.stringify(layout), scene.dots.map((d) => [d.id, d.open, d.size]), scene.ground?.lat, paint.land > 0 && sheet.y, land.x, land.y, land.k, land.version, land.sheets.map((q) => q.shown), size.width, size.height, gl.getPixelRatio(), painter.version, quality].join()
    if (look !== last.current) {
      last.current = look
      timer.begin()
      painter.render(paint, scene.dots, knobs, layout)
      timer.end()
      for (const f of followers) f(layout)
    }

    const c = clock.current
    c.t += dt; c.n++; c.worst = Math.max(c.worst, dt)
    if (c.t >= 0.5) {
      const fps = c.n / c.t
      const b = gl.getDrawingBufferSize(new Vector2())
      useUI.setState({ stats: { fps, worst: c.worst * 1000, gpu: timer.ms, size: `${b.x} x ${b.y}` } })
      // Step the paint resolution down if the frame rate will not hold.
      c.slow = fps < (quality === 'low' ? 28 : 50) && document.hasFocus() ? c.slow + 1 : 0
      if (c.slow >= 4 && ui.knobs.scale > 0.6) { ui.set('scale', Math.round((ui.knobs.scale - 0.15) * 100) / 100); c.slow = 0 }
      else if (c.slow >= 4 && quality === 'high' && !ui.qualityChosen) { ui.set('scale', 1); useUI.setState({ quality: 'low' }); c.slow = 0 }
      c.t = c.n = c.worst = 0
    }
  }, 1)
  return null
}
