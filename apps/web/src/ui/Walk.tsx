import { formatLat, formatLon, lineFacts, offset, type Place, regionOf } from '@same-sun/core'
import { useEffect, useMemo, useRef } from 'react'
import { crossed } from '../ground'
import { atlas, open, showLine, useJourney } from '../journey'
import { useLive } from '../live'
import { followers, layoutFor } from '../scene/layout'
import { paint, scene } from '../scene/state'
import { step } from '../scene/timelines'
import { useUnits } from './units'

/** The highest ground in a stretch, for a name to float above. */
function crest(from: number, to: number) {
  const c = scene.ground?.cells
  let top = 0
  if (c) for (let i = Math.floor((from + 180) * 12); i <= (to + 180) * 12; i++) { const k = (((i % 4320) + 4320) % 4320) * 4; top = Math.max(top, c[k], c[k + 1] * 1.16, c[k + 2] * 1.32) }
  return top
}

export function Walk() {
  const { origin, line } = useJourney(), u = useUnits()
  const root = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null), heading = useRef<HTMLSpanElement>(null), posts = useRef(new Map<number, HTMLButtonElement>()), regions = useRef(new Map<number, HTMLSpanElement>())
  const [names] = useLive(origin ? `names ${origin.lat}` : null, () => crossed(origin!.lat))
  const stretches = names.state === 'ready' ? names.value : []
  const places = useMemo(() => (origin ? [origin as Place, ...[...line].sort((a, b) => b.population - a.population)] : []), [origin, line])
  const facts = useMemo(() => scene.ground && lineFacts(scene.ground.line), [origin])
  const span = () => innerWidth / layoutFor(innerWidth, innerHeight).walk!.ppd
  const go = (dir: 1 | -1) => step(dir * span() * 0.6)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    let last = ''
    const follow = () => {
      const w = innerWidth, at = layoutFor(w, innerHeight).walk
      // The words wait for bare paper: over the unrolling map they could not be read.
      if (root.current) root.current.style.opacity = String(Math.max(0, Math.min(1, paint.ribbon * 4 - 2.6)))
      const shown = at && paint.ribbon > 0.75, half = at ? w / at.ppd / 2 : 0
      // Towns stand below the line on stems, the best known first.
      const taken: [number, number][] = [], seen: Place[] = []
      for (const p of places) {
        const el = posts.current.get(p.id)
        if (!el) continue
        const x = at ? w / 2 + offset(paint.lon, p) * at.ppd : 0, wide = el.offsetWidth / 2 + 6
        const fits = shown && x > wide && x < w - wide && !taken.some(([a, b]) => x - wide < b && x + wide > a)
        if (shown && Math.abs(x - w / 2) < w / 2) seen.push(p)
        if (fits) { taken.push([x - wide, x + wide]); el.style.transform = `translate(${x.toFixed(1)}px, ${at.base}px) translateX(-50%)` }
        el.style.visibility = fits ? 'visible' : 'hidden'
      }
      // Deserts and ranges float over their highest ground, oceans over the water.
      const put: [number, number, number, number][] = []
      stretches.forEach((s, i) => {
        const el = regions.current.get(i)
        if (!el) return
        let fits = false
        if (shown) {
          const middle = (s.west + s.east) / 2, o = offset(paint.lon, { lon: middle }), a = Math.max(-half, o - (s.east - s.west) / 2), b = Math.min(half, o + (s.east - s.west) / 2)
          const wide = el.offsetWidth, x = w / 2 + ((a + b) / 2) * at.ppd, room = (b - a) * at.ppd
          if (room > wide * (s.sea ? 1.1 : 0.75) && x - wide / 2 > 8 && x + wide / 2 < w - 8) {
            const reach = (wide / 2 + 8) / at.ppd, y = Math.max(innerHeight * 0.19, at.base - Math.max(s.sea ? 26 : 40, crest(paint.lon + (a + b) / 2 - reach, paint.lon + (a + b) / 2 + reach) * at.tall + 22) - el.offsetHeight)
            const box: [number, number, number, number] = [x - wide / 2 - 12, y - 2, x + wide / 2 + 12, y + el.offsetHeight + 2]
            fits = !put.some((q) => box[0] < q[2] && q[0] < box[2] && box[1] < q[3] && q[1] < box[3])
            if (fits) { put.push(box); el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateX(-50%)` }
          }
        }
        el.style.opacity = fits ? '1' : '0'
      })
      const order = seen.filter(regionOf).sort((a, b) => offset(paint.lon, a) - offset(paint.lon, b)), a = order[0], b = order.at(-1)
      const text = !a || !b || a === b || regionOf(a) === regionOf(b) ? `near ${formatLon(((((paint.lon + 180) % 360) + 360) % 360) - 180, 0)}` : `from ${regionOf(a)} to ${regionOf(b)}`
      if (text !== last && heading.current) heading.current.textContent = last = text
    }
    follow()
    followers.add(follow)
    return () => { followers.delete(follow) }
  }, [places, stretches])
  if (!origin) return null
  const pick = (p: Place) => void atlas.get(p).then((q) => open(q ?? p), () => {})
  return (
    <section className="walk" ref={root} style={{ opacity: 0 }}>
      <header>
        <div><h1 ref={title} tabIndex={-1}>Walk the line</h1><p>{formatLat(origin.lat)}, heading east <span ref={heading} />. Heights are exaggerated.</p></div>
        <div className="actions"><button onClick={() => go(-1)}>West</button><button className="main" onClick={() => go(1)}>Keep walking east</button></div>
      </header>
      {stretches.map((s, i) => <span key={`${s.name}${i}`} className={`region${s.sea ? ' sea' : ''}`} ref={(el) => { if (el) regions.current.set(i, el); else regions.current.delete(i) }}>{s.name}</span>)}
      {places.map((p) => <button key={p.id} className="post" onClick={() => (p.id === origin.id ? open(origin) : pick(p))} ref={(el) => { if (el) posts.current.set(p.id, el); else posts.current.delete(p.id) }}><b>{p.id ? p.name : 'You'}</b>{p.elevationM !== null && <span>{u.height(p.elevationM)}</span>}</button>)}
      <footer><button className="link" onClick={showLine}>Back to the line</button>
        {facts && <p>{facts.water > 0.995 ? 'All of this line is water.' : facts.water < 0.005 ? 'All of this line is land.' : `${Math.round(facts.water * 100)}% of this line is water.`}{facts.highest && facts.highest.meters > 0 && ` Its highest ground is about ${u.about(facts.highest.meters)}, near ${formatLon(facts.highest.lon, 0)}.`}</p>}</footer>
    </section>
  )
}
