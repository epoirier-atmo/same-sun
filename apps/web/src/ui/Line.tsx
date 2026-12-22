import { openYear, useYear, Year } from './Year'
import { climateDistance, formatLat, lineUp, type Place, regionOf } from '@same-sun/core'
import { useDeferredValue, useMemo, useState } from 'react'
import { meetRelatives, open, report, setWidth, walk, startOver, useJourney } from '../journey'
import { Shut } from './Shut'
import { useUnits } from './units'

const MILES_PER_DEGREE = 69
const SHORT = 5

function Row({ p, strong }: { p: Place; strong?: boolean }) {
  return (
    <li><button className={strong ? 'strong' : ''} onClick={() => open(p)}>
      <span>{p.name}{regionOf(p) && regionOf(p) !== p.name ? `, ${regionOf(p)}` : ''}</span><span>{Math.abs(p.lat).toFixed(2)}°</span>
    </button></li>
  )
}

const SORTS = { close: 'Closest to the line', large: 'Largest', east: 'Heading east', unlike: 'Least like here' } as const
function Everyone({ onClose }: { onClose: () => void }) {
  const { all, origin } = useJourney()
  const [sort, setSort] = useState<keyof typeof SORTS>('close')
  const [text, setText] = useState('')
  const [limit, setLimit] = useState(100)
  const wanted = useDeferredValue(text.trim().toLowerCase())
  const rows = useMemo(() => {
    if (!all || !origin) return []
    const east = (p: Place) => (((p.lon - origin.lon) % 360) + 360) % 360
    const unlike = (p: Place) => (p.climate && origin.climate ? -climateDistance(origin.climate, p.climate) : 1)
    const key = { close: (p: Place) => Math.abs(p.lat - origin.lat), large: (p: Place) => -p.population, east, unlike }[sort]
    return all.filter((p) => !wanted || `${p.name} ${p.admin ?? ''} ${p.countryName ?? ''}`.toLowerCase().includes(wanted)).map((p) => [key(p), p] as const).sort((a, b) => a[0] - b[0]).map((r) => r[1])
  }, [all, origin, sort, wanted])
  return (
    <section className="everyone" aria-label="Everyone on this line">
      <div className="head"><h2>Everyone on this line</h2><Shut onClick={onClose} /></div>
      <div className="tools">
        <input value={text} onChange={(e) => { setText(e.target.value); setLimit(100) }} placeholder="Filter by name or country" aria-label="Filter by name or country" />
        <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)} aria-label="Sort by">
          {Object.entries(SORTS).filter(([k]) => k !== 'unlike' || origin?.climate).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      <ul className="rows">{rows.slice(0, limit).map((p) => <Row key={p.id} p={p} />)}</ul>
      {rows.length > limit && <button className="link" onClick={() => setLimit(limit + 200)}>Show more of {rows.length.toLocaleString('en-US')}</button>}
      {!rows.length && <p>Nobody on this line matches.</p>}
    </section>
  )
}

export function Line() {
  const { origin, line, mirror, all, halfWidth, used, widened, mirrorUsed, error } = useJourney()
  const units = useUnits()
  const yearOpen = useYear((s) => s.open)
  const [everyone, setEveryone] = useState(false)
  if (!origin) return null
  const nations = new Set(all?.map((p) => p.country)).size
  const where = !origin.id ? 'This point' : `${origin.name}${regionOf(origin) && regionOf(origin) !== origin.name && origin.country ? `, ${regionOf(origin)}` : ''}`
  const n = all?.length ?? 0
  const crowd = `${n.toLocaleString('en-US')} ${n === 1 ? 'city or town' : 'cities and towns'} in ${nations} ${nations === 1 ? 'country' : 'countries'}`
  const name = <button className="inline" title="Read about it" onClick={() => open(origin)}>{where}</button>
  return (
    <section className={`panel line${yearOpen ? ' turning' : ''}`} key={origin.id || origin.name}>
      <button className="brand" onClick={startOver} title="Start over">Same Sun</button>
      <h1>{formatLat(origin.lat)}</h1>
      {origin.bare && <p className="lede">{nearWords(origin, units.distance)}</p>}
      <p className="lede">
        {!all ? <>&nbsp;<br />&nbsp;</>
          : !n ? <>{name} has no city or town over 15,000 people near its line.</>
            : widened ? <>{name} has only {crowd} anywhere near its line.</>
              : <>{name} shares its sun with {crowd}.</>}
      </p>
      <nav className="more" aria-label="More about this line">
        <button className="main" onClick={() => void walk()}>Walk the line</button>
        <button onClick={meetRelatives}>Meet the relatives</button>
        {!yearOpen && <button onClick={openYear}>Turn the year</button>}
        <button onClick={report}>Make a report</button>
      </nav>
      {yearOpen && <Year origin={origin} />}
      {error && <p className="note" role="alert">{error}</p>}
      {widened && <p className="note">Few people live this close to the line, so the search was widened to {units.distance(used * MILES_PER_DEGREE)} on each side. Their daylight is not quite the same.</p>}
      {everyone && all ? <Everyone onClose={() => setEveryone(false)} /> : line.length > 0 && <div className="appear">
        <ul className="rows">{lineUp(origin, line, used, SHORT).map((p, i) => <Row key={p.id} p={p} strong={i === 0} />)}</ul>
        {n > SHORT && <button className="link" onClick={() => setEveryone(true)}>See all {n.toLocaleString('en-US')}</button>}
        {mirror.length > 0 && <>
          <h2>In the mirror, {formatLat(-origin.lat)}</h2>
          {Math.abs(origin.lat) < used && <p className="note">The mirror line is only {units.distance(Math.abs(origin.lat) * 2 * MILES_PER_DEGREE)} away, so the two nearly overlap.</p>}
          {mirrorUsed > halfWidth && <p className="note">Searched up to {units.distance(mirrorUsed * MILES_PER_DEGREE)} from the mirror line to find anyone.</p>}
          <ul className="rows">{[...mirror].sort((a, b) => b.population - a.population).slice(0, 2).map((p) => <Row key={p.id} p={p} />)}</ul>
        </>}
      </div>}
      <label className="width">
        <span>Within {units.distance(halfWidth * MILES_PER_DEGREE)} of the line</span>
        <input type="range" min={0.1} max={1.5} step={0.1} value={halfWidth} onChange={(e) => setWidth(+e.target.value)} style={{ '--fill': `${((halfWidth - 0.1) / 1.4) * 100}%` } as React.CSSProperties} />
      </label>
    </section>
  )
}

export function nearWords(o: NonNullable<ReturnType<typeof useJourney.getState>['origin']>, distance: (m: number) => string) {
  const { sea = null, near = null } = o.bare ?? {}
  const away = near && (near.miles < 1 ? 'less than a mile' : distance(near.miles))
  const town = near && `${near.place.name}, ${regionOf(near.place)}`
  if (sea) return `In the ${sea.replace(/^the /i, '')}${town ? `, ${away} from ${town}` : ''}.`
  return town ? `${away![0].toUpperCase()}${away!.slice(1)} from ${town}.` : 'No town within 100 miles.'
}
