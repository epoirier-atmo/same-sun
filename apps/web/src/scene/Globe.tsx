import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { Vector2 } from 'three'
import { type Layout, Painter } from './Painter'
import { paint, still, useUI } from './state'
import { hurry } from './timelines'

function layoutFor(w: number, h: number): Layout {
  if (still === 'a') return { cx: 542, cy: 540, r: 443, photo: null }
  if (still === 'c') return { cx: 542, cy: 540, r: 399, photo: null }
  if (still === 'photo') return { cx: -2000, cy: 0, r: 100, photo: { x: 160, y: 120, w: 800, h: 800 * (683 / 1024) } }
  const slot = document.getElementById('photo-slot')?.getBoundingClientRect()
  const photo = slot && slot.width > 0 ? { x: slot.x, y: slot.y, w: slot.width, h: slot.height } : null
  const room = photo ? photo.x : w
  const left = useUI.getState().debug ? 324 : 0 // make room for the debug panel
  const r = Math.min(h * 0.415, (room - left) * 0.42)
  return { cx: (room + left) * 0.5, cy: h * 0.5, r, photo }
}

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
  const painter = useMemo(() => new Painter(gl), [gl])
  const timer = useMemo(() => new GpuTimer(gl.getContext() as WebGL2RenderingContext), [gl])
  const spin = useRef({ held: false, vx: 0, vy: 0, idle: 9 })
  const clock = useRef({ t: 0, n: 0, worst: 0, slow: 0 })

  useEffect(() => { painter.loaded.then(onReady) }, [painter, onReady])

  useEffect(() => {
    const el = gl.domElement
    const s = spin.current
    let last = [0, 0, 0]
    const down = (e: PointerEvent) => { hurry(); s.held = true; s.vx = s.vy = 0; last = [e.clientX, e.clientY, e.timeStamp]; el.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      if (!s.held) return
      const per = 57.3 / layoutFor(size.width, size.height).r
      const dx = -(e.clientX - last[0]) * per, dy = (e.clientY - last[1]) * per
      const dt = Math.max(1, e.timeStamp - last[2]) / 1000
      paint.lon += dx; paint.lat = Math.max(-80, Math.min(80, paint.lat + dy))
      s.vx = s.vx * 0.6 + (dx / dt) * 0.4; s.vy = s.vy * 0.6 + (dy / dt) * 0.4
      last = [e.clientX, e.clientY, e.timeStamp]
    }
    const up = () => { s.held = false; s.idle = 0 }
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up)
    return () => {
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
      if (ui.auto) paint.lon -= ui.knobs.drift * step * Math.min(1, Math.max(0, s.idle - 1.5) / 2)
    }
    timer.begin()
    painter.render(paint, ui.knobs, layoutFor(size.width, size.height))
    timer.end()

    const c = clock.current
    c.t += dt; c.n++; c.worst = Math.max(c.worst, dt)
    if (c.t >= 0.5) {
      const fps = c.n / c.t
      const b = gl.getDrawingBufferSize(new Vector2())
      useUI.setState({ stats: { fps, worst: c.worst * 1000, gpu: timer.ms, size: `${b.x} x ${b.y}` } })
      // Step the paint resolution down if the frame rate will not hold.
      c.slow = fps < 50 && document.hasFocus() ? c.slow + 1 : 0
      if (c.slow >= 4 && ui.knobs.scale > 0.6) { ui.set('scale', Math.round((ui.knobs.scale - 0.15) * 100) / 100); c.slow = 0 }
      c.t = c.n = c.worst = 0
    }
  }, 1)
  return null
}
