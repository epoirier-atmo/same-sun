import { type Box, fitBoxes, formatLat, isMirror, lineFromPlace, scaleBar } from '@same-sun/core'
import { useEffect, useRef } from 'react'
import { open, useJourney } from '../journey'
import { goHome, land, milesPerPixel, moved, nudge, retryLand, useLand } from '../land/land'
import { why } from '../live'
import { followers, landArea, room, sheet } from '../scene/layout'
import { paint, useUI } from '../scene/state'
import { useUnits } from './units'

/** Names on the ground. They keep their places as the map moves and give way to more important ones. */
function Names() {
  const u = useUnits(), root = useRef<HTMLDivElement>(null)
  useLand((s) => s.named)
  const size = useRef(new WeakMap<Element, [number, number]>())
  const { focus } = useJourney.getState()
  const names = land.names.filter((n) => !(n.kind === 'town' && n.text === focus?.name)).slice(0, 220)
  useEffect(() => {
    const follow = () => {
      const el = root.current, area = landArea()
      if (!el) return
      const on = paint.cover > 0.6, bottom = sheet.kind === 'tall' ? Math.min(area.h - 62, room().now - 8) : area.y + area.h - (sheet.kind === 'desk' ? 70 : 8), side = sheet.kind === 'desk' ? 62 : 8
      const place = (x: number, y: number) => [area.x + area.w / 2 + (x - land.x) * land.k, area.y + area.h / 2 + (y - land.y) * land.k] as const
      const kids = [...el.children] as HTMLElement[], home = place(land.home.x, land.home.y), line = place(0, land.line)[1]
      const boxes = kids.map((k, i) => {
        let s = size.current.get(k)
        if (!s?.[0]) size.current.set(k, s = [k.offsetWidth, k.offsetHeight])
        const n = i ? names[i - 1] : null, [x, y] = n ? place(n.x, n.y) : home, up = n ? s[1] / 2 : s[1] + 25
        if (!on || x < area.x - 200 || x > area.x + area.w + 200) return []
        const tries = !n ? [0] : n.kind === 'water' ? [0, 20, -20, 34, -34] : [0, 15, -15]
        return tries.map((d): Box => [x - s[0] / 2, y - up + d, x + s[0] / 2, y - up + d + s[1]])
      })
      // The line and the place keep clear of other words.
      const shown = fitBoxes(boxes, [area.x + side, area.y + (sheet.kind === 'desk' ? 70 : 8) + sheet.top, area.x + area.w - (sheet.kind === 'wide' ? 56 : side), bottom], [[home[0] - 22, home[1] - 16, home[0] + 22, home[1] + 16], [area.x, line - 4, area.x + area.w, line + 4]], Math.round((area.w * area.h) / 22000) + 1, 9)
      kids.forEach((k, i) => { const b = boxes[i][shown[i]]; k.style.opacity = b ? '1' : '0'; if (b) k.style.transform = `translate(${b[0].toFixed(1)}px, ${b[1].toFixed(1)}px)` })
    }
    size.current = new WeakMap()
    follow()
    followers.add(follow)
    return () => { followers.delete(follow) }
  })
  return <div className="labels ground" ref={root} aria-hidden="true">
    <span className="home">{focus?.name}</span>
    {names.map((n) => <span key={`${n.kind} ${n.text}`} className={n.kind}>{n.text}{n.height !== undefined && `, ${u.height(n.height)}`}</span>)}
  </div>
}

export function Land() {
  const { focus: p, origin } = useJourney(), u = useUnits(), metric = useUI((s) => s.metric)
  const { state, lost, facts, busy } = useLand()
  const title = useRef<HTMLHeadingElement>(null), bar = useRef<HTMLDivElement>(null), said = useRef<HTMLSpanElement>(null), back = useRef<HTMLButtonElement>(null), panel = useRef<HTMLElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [p?.id])
  useEffect(() => {
    const follow = () => {
      const s = scaleBar(milesPerPixel(), sheet.kind === 'desk' ? 0.16 * sheet.w : 150, metric)
      if (bar.current) bar.current.style.width = `${s.pixels.toFixed(1)}px`
      if (said.current && said.current.textContent !== s.text) said.current.textContent = s.text
      if (back.current) back.current.hidden = !moved()
      panel.current?.style.setProperty('--under', (1 - Math.min(1, paint.cover * 1.6)).toFixed(2))
    }
    follow()
    followers.add(follow)
    return () => { followers.delete(follow) }
  }, [metric])
  if (!p || !origin) return null
  const mirror = isMirror(p, origin), line = mirror ? -origin.lat : origin.lat
  const tall = (m: number) => (m > 305 ? u.about(m) : u.height(m))
  const names = land.names.slice(0, 12).map((n) => n.text).join(', ')
  return <>
    <Names />
    <section className="panel land" ref={panel}>
      <h1 ref={title} tabIndex={-1} className={p.name.length > 12 ? 'long' : ''}>{p.name}</h1>
      <p className="lede">The lay of the land. {mirror ? 'The mirror of your line' : 'Your line'}, <b className={mirror ? '' : 'red'}>{formatLat(line)}</b>, {lineFromPlace(line, p.lat, u.distance)}.</p>
      <div className="says" role="status">
        {state === 'loading' && <p>Painting the ground around {p.name}</p>}
        {state === 'failed' && <p>The map {why()} <button className="inline" onClick={retryLand}>Try again</button></p>}
        {state === 'ready' && facts && <p>{facts.blank ? 'The heights are missing, so the ground is painted flat.' : facts.low === null || facts.top === null ? 'Nothing but water here.' : Math.abs(facts.top - facts.low) < 3 ? `The ground here is almost level, about ${u.height(facts.low)} above the sea.` : `Most of this ground lies between ${tall(facts.low)} and ${tall(facts.top)}. A thin line for every ${u.height(facts.step)}.`}{facts.steeper > 1.5 && facts.low !== null && ` Slopes are painted ${Math.round(facts.steeper)} times steeper than they are, or you would hardly see them.`}</p>}
        {state === 'ready' && facts?.gaps && <p>The height data has a gap here, so part of this ground is painted flat.</p>}
        {lost && !busy && <p>Part of the map {why()} <button className="inline" onClick={retryLand}>Try again</button></p>}
      </div>
      {names && <p className="for-readers">On the map: {names}.</p>}
      <div className="actions"><button className="main" onClick={() => open(p)}>Back to {p.name.length > 16 ? 'the page' : p.name}</button></div>
      <footer><span ref={said} /><div className="bar" ref={bar} />
        <p className="credit"><a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>, data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>. Hills: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noreferrer">Terrain Tiles</a>.</p></footer>
    </section>
    <div className="lens"><button ref={back} hidden onClick={goHome}>Recenter</button><button aria-label="Zoom in" onClick={() => nudge(0, 0, 1.6)}>+</button><button aria-label="Zoom out" onClick={() => nudge(0, 0, 1 / 1.6)}>{'\u2212'}</button></div>
  </>
}
