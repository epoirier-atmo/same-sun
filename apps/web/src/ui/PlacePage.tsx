import { dayAt, formatHours, formatLat, formatLon, KOPPEN, polarDays, sunDay, yearExtremes } from '@same-sun/core'
import { useEffect, useRef, useState } from 'react'
import { biggestGap, choose, open, type Spot, showLine, startOver, useJourney } from '../journey'
import { LOW_SUN, NoonSun, YearChart } from './Charts'
import { nearWords } from './Line'
import { MONTHS, useUnits } from './units'

function useMinute() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 20_000); return () => clearInterval(t) }, [])
  return now
}

/** The point of the whole app, in two sentences made only from data. */
function SameSun({ p, origin, now }: { p: Spot; origin: Spot; now: Date }) {
  const u = useUnits()
  const here = sunDay(p.lat, dayAt(now, p.timeZone, p.lon)).hours, there = sunDay(origin.lat, dayAt(now, p.timeZone, p.lon)).hours
  const min = Math.round((here - there) * 60), gap = biggestGap(p, origin)
  const mirror = p.lat * origin.lat < 0 && Math.abs(p.lat - origin.lat) > Math.abs(p.lat + origin.lat)
  const light = mirror ? `The seasons are flipped here. ${origin.name} gets ${formatHours(there)} of daylight today, and this place gets ${formatHours(here)}.`
    : Math.abs(min) <= 1 ? `The same daylight as ${origin.name} today, to within a minute.`
      : `Today’s daylight is within ${formatHours(Math.abs(min) / 60).replace('0 h ', '').replace(/ m$/, ' minutes')} of ${origin.name}’s.`
  return <p className="lede">{light}{gap && Math.abs(gap.here - gap.there) >= 1 && ` But in ${MONTHS[gap.month]} it averages ${u.temp(gap.here)} here and ${u.temp(gap.there)} there.`}</p>
}

export function PlacePage() {
  const { focus: p, origin, error } = useJourney()
  const u = useUnits()
  const now = useMinute()
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [p?.id])
  if (!p || !origin) return null
  const day = dayAt(now, p.timeZone, p.lon), sun = sunDay(p.lat, day), { longest, shortest } = yearExtremes(p.lat, day.year)
  const isHome = p.id === origin.id
  const isMirror = !isHome && Math.abs(p.lat - origin.lat) > Math.abs(p.lat + origin.lat)
  const town = p.country !== '' && !p.bare
  const facts: [string, string][] = [
    ['Elevation', p.elevationM === null ? 'Not listed' : u.height(p.elevationM)],
    ...(town ? [['Population', p.knownPopulation === null ? 'Not listed' : p.knownPopulation.toLocaleString('en-US')] as [string, string]] : []),
    ['Climate', p.koppen ? KOPPEN[p.koppen] : 'No data'],
    ['Yearly rain', p.climate ? u.rain(p.climate.rainMm.reduce((a, b) => a + b)) : 'No data'],
  ]
  const clock = p.timeZone && new Intl.DateTimeFormat('en-US', { timeZone: p.timeZone, weekday: 'long', hour: 'numeric', minute: '2-digit', timeZoneName: 'shortGeneric' }).format(now)
  const light = sun.kind === 'normal' ? `${formatHours(sun.hours)} of daylight` : `The ${sun.kind} today`
  const polar = polarDays(p.lat, day.year)
  const region = p.countryName?.includes(p.admin ?? '-') || p.admin === p.name ? null : p.admin
  return (
    <section className="panel place" key={p.id || p.name}>
      <h1 ref={title} tabIndex={-1} className={p.name.length > 16 ? 'long' : ''}>{p.name}</h1>
      <p className="where">
        {p.bare ? nearWords(p, u.distance) : <>{[region, p.countryName].filter(Boolean).join(', ') || p.kind}. {formatLat(p.lat)}, {formatLon(p.lon)}</>}
        {clock && <><br />{clock}</>}
      </p>
      {p.pointNote && <p className="note">{p.kind} covering a wide area. Facts are for one point: {p.pointNote}.</p>}
      {!isHome && <SameSun p={p} origin={origin} now={now} />}
      {error && <p className="note" role="alert">{error}</p>}
      {p.bare ? <p className="note">There are no climate or height records for a bare point.{p.bare.near && <> The nearest town has them: <button className="inline" onClick={() => void choose(p.bare!.near!.place)}>{p.bare.near.place.name}</button>.</>}</p>
        : <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <div className="charts">
        {!p.bare && <div><h2>The year here</h2>{p.climate ? <YearChart climate={p.climate} color={isMirror ? 'var(--ink)' : 'var(--line)'} /> : <p className="note">The climate map has no value for this place.</p>}</div>}
        <div><h2>The noon sun</h2><NoonSun lat={p.lat} day={day} /><p className="caption">{sun.noonHeight > 0.8 && sun.noonHeight < LOW_SUN && <><b>{Math.round(sun.noonHeight)}° today</b><br /></>}{light}</p></div>
      </div>
      <p className="note">{polar.up || polar.down
        ? `The sun stays up around the clock for ${polar.up} days of the year, and stays down for ${polar.down}.`
        : `Longest day: ${formatHours(longest.hours)} in ${MONTHS[longest.month - 1]}. Shortest: ${formatHours(shortest.hours)} in ${MONTHS[shortest.month - 1]}.`}</p>
      <div className="actions">
        <button className="main" onClick={showLine}>{isHome ? 'Show who shares this sun' : `Back to ${origin.bare ? 'the line' : `${origin.name}’s line`}`}</button>
        {!isHome && <button onClick={() => open(origin)}>{origin.bare ? 'About the point' : `About ${origin.name}`}</button>}
        <button className="plain" onClick={startOver}>Search again</button>
      </div>
    </section>
  )
}
