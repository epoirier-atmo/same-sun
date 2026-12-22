import { useEffect, useRef } from 'react'
import { followers, project, room, sheet } from '../scene/layout'
import { type Dot, paint, scene, useUI } from '../scene/state'
import { open, atlas, useJourney } from '../journey'

const pickDot = (d: Dot) => { const { origin } = useJourney.getState(); if (d.kind === 'home') { if (origin) open(origin) } else void atlas.get(d).then((p) => p && open(p), () => {}) }
type Box = [number, number, number, number]
const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]

/** Names beside the blooms. They follow the globe, and give way to each other. */
export function Labels() {
  const view = useJourney((s) => s.view)
  useJourney((s) => s.line); useJourney((s) => s.focus); useJourney((s) => s.origin)
  const items = useRef(new Map<number, { el: HTMLButtonElement; w: number; h: number; side: number }>())
  const dots = [...scene.dots]

  useEffect(() => {
    const follow = (at: Parameters<typeof project>[2]) => {
      const taken: Box[] = []
      const order = [...scene.dots].sort((a, b) => rank(b) - rank(a))
      const small = sheet.kind !== 'desk', words = paint.line + paint.place
      const low = sheet.kind === 'tall' ? room().now - 6 : 1e5, right = sheet.kind === 'wide' ? sheet.w * (1 - 0.5 * words) : sheet.w
      let shown = 0
      for (const d of order) {
        const it = items.current.get(d.id)
        if (!it) continue
        const s = project(d.lat, d.lon, at)
        const wanted = !useUI.getState().tucked && d.open > 0.3 && s.z > 0.1 && (view === 'line' ? !small || shown < 4 : d.id === scene.focus)
        let place: Box | null = null
        if (wanted) {
          if (!it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight }
          const { w, h } = it, up = 16 + d.size * 8
          const sides: Box[] = ([[14, -up - h], [-14 - w, -up - h], [14, up], [-14 - w, up], [-w / 2, -up - h - 14]] as const).map(([dx, dy]) => [s.x + dx, s.y + dy, s.x + dx + w, s.y + dy + h])
          const fits = (b: Box) => b[0] > 4 && b[2] < right - 4 && b[1] > 4 && b[3] < low && !taken.some((t) => hit(b, t))
          // Keep the side it had, so labels do not hop about.
          const side = fits(sides[it.side]) ? it.side : sides.findIndex(fits)
          if (side >= 0) { it.side = side; place = sides[side] }
        }
        it.el.style.opacity = place ? '1' : '0'
        it.el.style.pointerEvents = place ? 'auto' : 'none'
        it.el.tabIndex = place ? 0 : -1
        if (place) { it.el.style.transform = `translate(${place[0].toFixed(1)}px, ${place[1].toFixed(1)}px)`; taken.push([place[0] - 3, place[1] - 3, place[2] + 3, place[3] + 3]); shown++ }
      }
    }
    followers.add(follow)
    return () => { followers.delete(follow) }
  }, [view])

  if (view !== 'line' && view !== 'place') return null
  return (
    <div className="labels">
      {dots.map((d) => (
        <button
          key={d.id} className={d.kind === 'home' ? 'home' : ''} onClick={() => pickDot(d)}
          ref={(el) => { if (!el) { items.current.delete(d.id); return } if (items.current.get(d.id)?.el !== el) items.current.set(d.id, { el, w: 0, h: 0, side: 0 }) }}
        >{d.name}</button>
      ))}
    </div>
  )
}
const rank = (d: Dot) => (d.id === scene.focus ? 3 : d.kind === 'home' ? 2 : d.kind === 'line' ? 1 : 0)
