import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector2 } from 'three'
import { useJourney } from '../journey'
import { followers, layoutFor } from './layout'
import { Painter } from './Painter'
import { paint, scene, useUI } from './state'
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
  useEffect(() => useJourney.subscribe((s) => { if (s.view === 'line' && s.line.length) setTimeout(() => painter.prepareWalk(), 6500) }), [painter])
  const last = useRef('')
  const timer = useMemo(() => new GpuTimer(gl.getContext() as WebGL2RenderingContext), [gl])
  const spin = useRef({ held: false, vx: 0, vy: 0, idle: 9 })
  const clock = useRef({ t: 0, n: 0, worst: 0, slow: 0 })

  useEffect(() => { painter.loaded.then(onReady, () => useUI.setState({ failed: true })) }, [painter, onReady])

  useEffect(() => {
    const el = gl.domElement
    const s = spin.current
    let last = [0, 0, 0]
    const down = (e: PointerEvent) => { letGo(); s.held = true; s.vx = s.vy = 0; last = [e.clientX, e.clientY, e.timeStamp]; el.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      if (!s.held) return
      const per = 57.3 / layoutFor(size.width, size.height).r
      const dx = -(e.clientX - last[0]) * per, dy = paint.walk > 0.5 ? 0 : (e.clientY - last[1]) * per
      const dt = Math.max(1, e.timeStamp - last[2]) / 1000
      paint.lon += dx; paint.lat = Math.max(-80, Math.min(80, paint.lat + dy))
      s.vx = s.vx * 0.6 + (dx / dt) * 0.4; s.vy = s.vy * 0.6 + (dy / dt) * 0.4
      last = [e.clientX, e.clientY, e.timeStamp]
    }
    const up = () => { s.held = false; s.idle = 0 }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      letGo()
      if (paint.walk > 0.5) { paint.lon += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * 57.3 / layoutFor(size.width, size.height).r; return }
      paint.zoom = Math.max(0.7, Math.min(4, paint.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up)
    }
  }, [gl, size])

  useFrame((_, dt) => {
    const ui = useUI.getState()
    const s = spin.current
    const step = Math.min(dt, 0.05)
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
    const look = [Object.values(paint), Object.values(ui.knobs), JSON.stringify(layout), scene.dots.map((d) => [d.id, d.open, d.size]), scene.ground?.lat, size.width, size.height, gl.getPixelRatio(), painter.version, quality].join()
    if (look !== last.current) {
      last.current = look
      timer.begin()
      painter.render(paint, scene.dots, ui.knobs, layout)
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
