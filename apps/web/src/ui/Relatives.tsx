import { climateDistance, dayAt, farMatches, formatHours, formatLat, formatLon, type PlaceName, type Point, regionOf, relatives, sunDay } from '@same-sun/core'
import { useEffect, useRef } from 'react'
import { atlas, barePoint, compare, KIN, open, showLine, type Spot, useJourney } from '../journey'
import { useLive } from '../live'
import { followers, project } from '../scene/layout'
import { paint, scene, useUI } from '../scene/state'
import { nearWords } from './Line'
import { useUnits } from './units'

const WHO = [
  { key: 'you', greek: 'You', what: 'Where the line starts.' },
  { key: 'antoikoi', greek: 'Antoikoi', what: 'Across the equator. Same clock, opposite season.' },
  { key: 'perioikoi', greek: 'Perioikoi', what: 'Around the line. Same season, but your noon is their midnight.' },
  { key: 'antipodes', greek: 'Antipodes', what: 'Straight through the Earth. Opposite season, opposite hour.' },
] as const
/** Clock time by the sun alone, which works in the middle of an ocean too. */
const sunClock = (now: Date, lon: number) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(new Date(now.getTime() + (lon / 15) * 3600e3))

interface Kin { at: Spot; town: { place: PlaceName; miles: number } | null }
function Card({ who, p, kin }: { who: (typeof WHO)[number]; p: Point; kin: Kin | null }) {
  const u = useUnits(), now = new Date(), sun = sunDay(p.lat, dayAt(now, null, p.lon)), at = kin?.at
  const go = (t: PlaceName) => void atlas.get(t).then((q) => q && open(q), () => {})
  return <article>
    <h2>{who.greek}</h2>
    <p>{who.what}</p>
    <p className="note">{at?.bare?.sea ? nearWords({ ...at, bare: { sea: at.bare.sea, near: null } }, u.distance).replace(/\.$/, ', ') : ''}{formatLat(p.lat, 1)}, {formatLon(p.lon, 1)}. About {sunClock(now, p.lon)} by the sun, with {sun.kind === 'normal' ? `${formatHours(sun.hours)} of daylight` : sun.kind}.</p>
    {kin?.town && who.key !== 'you' && <p className="note">Nearest town: <button className="inline" onClick={() => go(kin.town!.place)}>{kin.town.place.name}, {regionOf(kin.town.place)}</button>, {kin.town.miles < 1 ? 'right there' : `${u.distance(kin.town.miles)} away`}.</p>}
  </article>
}

export function Relatives() {
  const { origin, all, line } = useJourney()
  const title = useRef<HTMLHeadingElement>(null), names = useRef<(HTMLSpanElement | null)[]>([])
  const kin = origin && relatives(origin)
  const [found] = useLive(origin ? `kin ${origin.id}@${origin.lat},${origin.lon}` : null, () => Promise.all([kin!.antoikoi, kin!.perioikoi, kin!.antipodes].map(async (p): Promise<Kin> => { const [at, town] = await Promise.all([barePoint(p), atlas.nearestTown(p)]); return { at, town } })))
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [])
  useEffect(() => {
    // A name beside each bloom, on whichever globe it is.
    const follow = (at: Parameters<typeof project>[2] & { second?: { cx: number; cy: number; r: number; lat: number; lon: number } }) => {
      const ids = [scene.dots[0]?.id, KIN - 1, KIN, KIN - 2], up = (scene.dots[0]?.lat ?? 0) >= 0
      ids.forEach((id, i) => {
        const el = names.current[i], d = scene.dots.find((q) => q.id === id), globe = i < 2 ? at : at.second
        if (!el) return
        const s = d && globe && project(d.lat, d.lon, globe, i < 2 ? paint : at.second)
        el.style.opacity = d && s && s.z > 0 && d.open > 0.3 && paint.compare > 0.9 && !useUI.getState().tucked ? '1' : '0'
        if (s) el.style.transform = `translate(${s.x.toFixed(1)}px, ${(s.y + ((i % 2 === 0) === up ? -34 : 14)).toFixed(1)}px) translateX(-50%)`
      })
    }
    followers.add(follow as never)
    return () => { followers.delete(follow as never) }
  }, [])
  if (!origin || !kin) return null
  const at = { you: origin, ...kin }, list = found.state === 'ready' ? found.value : []
  const known = [...new Map([...(all ?? []), ...line].map((q) => [q.id, q])).values()]
  const pair = origin.climate ? farMatches(origin, origin.climate, known) : null
  const cards = [0, 1, 2, 3].map((i) => <Card key={i} who={WHO[i]} p={at[WHO[i].key]} kin={i ? list[i - 1] ?? null : null} />)
  const alike = (q: typeof known[number]) => { const d = climateDistance(origin.climate!, q.climate!); return d < 0.6 ? 'almost the same year' : d < 1.2 ? 'a similar year' : 'the closest, though not very close' }
  return <>
    <div className="labels" aria-hidden="true">{WHO.map((w, i) => <span key={w.key} className={i ? '' : 'home'} ref={(el) => { names.current[i] = el }}>{w.greek}</span>)}</div>
    <section className="beside kinfolk">
      <div className="side">{cards.slice(0, 2)}</div>
      <div className="middle">
        <h1 ref={title} tabIndex={-1}>The four relatives</h1>
        <p className="lede">The Greeks named the people who live opposite you, in each of three ways. With you, that makes four.</p>
        <h2>Closest in climate</h2>
        {!pair ? <p className="note">There is no climate record here to compare.</p> : !pair.twin ? <p className="note">{all ? 'No place far away on this line has a climate record.' : 'Reading the line.'}</p> : <>
          <p>Of the places far away on this line, your <b>climate twin</b> is <button className="inline" onClick={() => compare(pair.twin!)}>{pair.twin.name}, {regionOf(pair.twin)}</button>. It has {alike(pair.twin)}.</p>
          <p>{pair.stranger ? <>Your <b>climate stranger</b> is <button className="inline" onClick={() => compare(pair.stranger!)}>{pair.stranger.name}, {regionOf(pair.stranger)}</button>. Same sun, and the least like home.</> : 'There is no stranger. The other far places here have almost the same year.'}</p>
        </>}
        {found.state === 'failed' && <p className="note" role="status">The nearest towns could not be loaded.</p>}
      </div>
      <div className="side">{cards.slice(2)}</div>
      <div className="actions"><button onClick={showLine}>Back to the line</button></div>
    </section>
  </>
}
