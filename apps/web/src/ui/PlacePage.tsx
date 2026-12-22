import { dayAt, formatHours, formatLat, formatLon, KOPPEN, polarDays, sunDay, yearExtremes } from '@same-sun/core'
import { useEffect, useRef, useState } from 'react'
import { getArticle, getPhotos, getWeather, useLive, why } from '../live'
import { useUI } from '../scene/state'
import { biggestGap, choose, compare, hasGround, lookDown, report, type Spot, showLine, startOver, useJourney, walk } from '../journey'
import { LOW_SUN, NoonSun, YearChart } from './Charts'
import { nearWords } from './Line'
import { Photos } from './Photos'
import { MONTHS, useUnits } from './units'
import { Now, Week } from './Week'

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
  // Climate, sun and facts are already here. These three arrive when they arrive.
  const key = p ? `${p.id}@${p.lat},${p.lon}` : null, width = useUI((s) => s.quality) === 'low' ? 500 : 960
  const [weather, askWeather] = useLive(key, (s) => getWeather(p!, s))
  const [article, askArticle] = useLive(key, (s) => getArticle(p!, s))
  const found = article.state === 'ready' ? article.value : null
  const [photos, askPhotos] = useLive(article.state === 'loading' ? null : `${key} ${width} ${article.state}`, (s) => getPhotos(p!, found, width, s))
  if (!p || !origin) return null
  const timeZone = p.timeZone ?? (weather.state === 'ready' ? weather.value.weather.timeZone : null)
  const day = dayAt(now, timeZone, p.lon), sun = sunDay(p.lat, day), { longest, shortest } = yearExtremes(p.lat, day.year)
  const isHome = p.id === origin.id
  const isMirror = !isHome && Math.abs(p.lat - origin.lat) > Math.abs(p.lat + origin.lat)
  const town = p.country !== '' && !p.bare
  const facts: [string, string][] = [
    ['Elevation', p.elevationM === null ? 'Not listed' : u.height(p.elevationM)],
    ...(town ? [['Population', p.knownPopulation === null ? 'Not listed' : p.knownPopulation.toLocaleString('en-US')] as [string, string]] : []),
    ['Climate', p.koppen ? KOPPEN[p.koppen] : 'No data'],
    ['Yearly rain', p.climate ? u.rain(p.climate.rainMm.reduce((a, b) => a + b)) : 'No data'],
  ]
  const clock = timeZone && new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'long', hour: 'numeric', minute: '2-digit', timeZoneName: 'shortGeneric' }).format(now)
  const light = sun.kind === 'normal' ? `${formatHours(sun.hours)} of daylight` : `The ${sun.kind} today`
  const polar = polarDays(p.lat, day.year)
  const near = p.bare?.near && p.bare.near.miles <= 25 && p.bare.near.place.climate ? p.bare.near : null
  const ground = p.bare && !p.bare.sea && weather.state === 'ready' ? weather.value.weather.elevationM : null
  const region = p.countryName?.includes(p.admin ?? '-') || p.admin === p.name ? null : p.admin
  return (
    <section className="panel place" key={key}>
      <h1 ref={title} tabIndex={-1} className={p.name.length > 16 ? 'long' : ''}>{p.name}</h1>
      <p className="where">
        {p.bare ? nearWords(p, u.distance) : <>{[region, p.countryName].filter(Boolean).join(', ') || p.kind}. {formatLat(p.lat)}, {formatLon(p.lon)}</>}
        {p.bare && p.id > 0 && <> {formatLat(p.lat)}, {formatLon(p.lon)}</>}
        {clock && <><br />{clock}. </>}<Now live={weather} />
      </p>
      <Photos live={photos} near={!found} again={() => { if (article.state === 'failed') askArticle(); askPhotos() }} />
      {hasGround(p) && <p className="down"><button onClick={() => lookDown(p)}>See the lay of the land</button></p>}
      {p.pointNote && <p className="note">{p.kind} covering a wide area. Facts are for one point: {p.pointNote}.</p>}
      {!isHome && <SameSun p={p} origin={origin} now={now} />}
      {error && <p className="note" role="alert">{error}</p>}
      {p.bare ? <p className="note">{ground !== null && <>About {u.height(ground)} above sea level. </>}There are no climate records for {p.id ? 'a single landmark' : 'a bare point'}.{p.bare.near && <> The nearest town has its own page: <button className="inline" onClick={() => void choose(p.bare!.near!.place)}>{p.bare.near.place.name}</button>.</>}</p>
        : <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      <div className="charts">
        {near && <div><h2>The year in {near.place.name}</h2><YearChart climate={near.place.climate!} color={isMirror ? 'var(--ink)' : 'var(--line)'} /><p className="note">The nearest town with a record, {near.miles < 1 ? 'less than a mile' : u.distance(near.miles)} away. Height can make a difference.</p></div>}
        {!p.bare && <div><h2>The year here</h2>{p.climate ? <YearChart climate={p.climate} color={isMirror ? 'var(--ink)' : 'var(--line)'} /> : <p className="note">The climate map has no value for this place.</p>}</div>}
        <div><h2>The noon sun</h2><NoonSun lat={p.lat} day={day} /><p className="caption">{sun.noonHeight > 0.8 && sun.noonHeight < LOW_SUN && <><b>{Math.round(sun.noonHeight)}° today</b><br /></>}{light}</p></div>
      </div>
      <p className="note">{polar.up || polar.down
        ? `The sun stays up around the clock for ${polar.up} days of the year, and stays down for ${polar.down}.`
        : `Longest day: ${formatHours(longest.hours)} in ${MONTHS[longest.month - 1]}. Shortest: ${formatHours(shortest.hours)} in ${MONTHS[shortest.month - 1]}.`}</p>
      {found ? <p className="story">{found.text} <span className="credit">From <a href={found.url} target="_blank" rel="noreferrer">{found.title} on Wikipedia</a>, <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.</span></p>
        : article.state === 'failed' ? <p className="note" role="status">The description {why()} <button className="inline" onClick={askArticle}>Try again</button></p>
          : article.state === 'loading' ? <p className="note wait" role="status">Looking for a description</p>
            : p.id > 0 && <p className="note">Wikipedia has no article that clearly matches this place.</p>}
      <Week live={weather} again={askWeather} />
      <div className="actions">
        {isHome ? <>
          <button className="main" onClick={showLine}>Show who shares this sun</button>
          <button onClick={() => void walk()}>Walk the line</button>
          {hasGround(p) && <button className="wider" onClick={() => lookDown(p)}>Lay of the land</button>}
          <button onClick={report}>Make a report</button>
        </> : <>
          <button className="main" onClick={() => compare(p)}>Compare with {origin.id ? origin.name : 'the point'}</button>
          <button onClick={showLine}>Back to the line</button>
          {hasGround(p) && <button className="wider" onClick={() => lookDown(p)}>Lay of the land</button>}
        </>}
        <button className="plain" onClick={startOver}>Search again</button>
      </div>
    </section>
  )
}
