import { dayAt, FAR, formatHours, formatLat, formatLon, KOPPEN, lineUp, listWords, longHours, miles, placedFrom, type Place, polarDays, regionOf, sunDay, type Weather, weatherWords, whyWords, yearExtremes, yearly, yearWords } from '@same-sun/core'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type Spot, showLine, useJourney } from '../journey'
import { CompareChart, DayChart, NoonSun, YearChart } from '../ui/Charts'
import { nearWords } from '../ui/Line'
import { License } from '../ui/Photos'
import { Shut } from '../ui/Shut'
import { MONTHS, type Units, useUnits } from '../ui/units'
import { download } from './download'
import { gather, type Printed, type ReportData } from './gather'
import { onStrip, PAGE, SIDES } from './pictures'
import css from './report.css?inline'

const longDate = (d: Date, timeZone?: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone }).format(d)
const BY = 'https://creativecommons.org/licenses/by/4.0/', SA = 'https://creativecommons.org/licenses/by-sa/4.0/'
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>

function Page({ art, n, name, children }: { art: string; n?: number; name: string; children: ReactNode }) {
  return <section className={`page${n ? '' : ' cover'}`}><img className="art" src={art} alt="" />{children}{n && <footer><span>Same Sun. {name}</span><span>{n}</span></footer>}</section>
}
const Shot = ({ p, className }: { p: Printed; className?: string }) => (
  <figure className={`print ${className ?? ''}`}><img src={p.src} alt={p.photo.caption ?? p.photo.title} /><figcaption>Photo: {p.photo.author}</figcaption></figure>
)

function Forecast({ weather, saved, made, u }: { weather: Weather; saved: number; made: Date; u: Units }) {
  const local = new Intl.DateTimeFormat('en-US', { timeZone: weather.timeZone, weekday: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(saved))
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: weather.timeZone }).format(made), days = weather.days.filter((d) => d.date >= today).slice(0, 7)
  const { now } = weather
  return <>
    <p>{u.temp(now.tempC)} and {weatherWords(now.code)}, with wind at {u.speed(now.windKmh)}. Recorded {local}, local time.</p>
    {days.length > 0 && <ul className="days">{days.map((d) => <li key={d.date}><span>{new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${d.date}T12:00Z`))}</span><b>{u.temp(d.highC)}</b><span>{u.temp(d.lowC)}</span><i>{weatherWords(d.code)}</i></li>)}</ul>}
  </>
}

/** Numbers beside the blooms. Close neighbors take opposite sides of the line. */
function Marks({ home, line }: { home: Spot; line: Place[] }) {
  const last: Record<string, number> = {}
  const spots = line.map((p, i) => ({ n: i + 1, ...onStrip(home, p) })).sort((a, b) => a.row - b.row || a.x - b.x).map((s) => {
    const side = [-13, 25, -27, 39].find((d) => s.x - (last[`${s.row}${d}`] ?? -99) > 19) ?? -13
    last[`${s.row}${side}`] = s.x
    return { ...s, y: s.y + side }
  })
  const h = onStrip(home, home)
  return <svg className="marks" viewBox={`0 0 ${PAGE.w} ${PAGE.h}`} aria-hidden="true">
    {spots.map((s) => <text key={s.n} x={s.x} y={s.y} textAnchor="middle">{s.n}</text>)}
    <text x={h.x} y={h.y - 44} textAnchor={h.x < 140 ? 'start' : 'middle'} className="home">{home.id ? home.name : 'You'}</text>
  </svg>
}

function Match({ title, m, d, u }: { title: string; m: NonNullable<ReportData['twin']>; d: ReportData; u: Units }) {
  const { place: b } = m, a = { ...d.p, name: d.p.id ? d.p.name : 'your point' }
  // With a borrowed record, the borrowed town is what is being compared.
  const from = { ...a, climate: d.climate!.data, ...(d.climate!.from && { name: d.climate!.from, elevationM: null }) }
  return <article className="match">
    <h2>{title}: {b.name}, {regionOf(b)}</h2>
    <div>
      {m.photo ? <Shot p={m.photo} /> : <p className="note">No freely licensed photo could be loaded.</p>}
      <p>{b.name} is {placedFrom(b, a, u)}</p>
      <p>{whyWords(from, b, u)}</p>
    </div>
    <div><p className="head">Average temperature</p><CompareChart a={{ name: from.name, climate: from.climate }} b={{ name: b.name, climate: b.climate! }} /></div>
  </article>
}

function Pages({ d, u }: { d: ReportData; u: Units }) {
  const { p, made } = d, name = p.id ? p.name : 'This point', footer = p.name
  const zone = p.timeZone ?? d.weather?.weather.timeZone ?? null, day = dayAt(made, zone, p.lon), sun = sunDay(p.lat, day)
  const date = longDate(new Date(Date.UTC(day.year, day.month - 1, day.day)), 'UTC')
  const { longest, shortest } = yearExtremes(p.lat, day.year), polar = polarDays(p.lat, day.year)
  const top = lineUp(p, d.line, d.used, 5).map((q) => q.name.replaceAll(' ', '\u00a0')) // names stay on one line
  const region = p.countryName?.includes(p.admin ?? '-') || p.admin === p.name ? null : p.admin
  const climate = d.climate && yearly(d.climate.data), town = d.climate?.from
  const facts: [string, string][] = [
    ['Position', `${formatLat(p.lat)}, ${formatLon(p.lon)}`],
    ...(p.bare?.sea ? [] : [['Height above the sea', p.elevationM !== null ? u.height(p.elevationM) : p.bare && d.weather?.weather.elevationM != null ? `About ${u.height(d.weather.weather.elevationM)}` : 'Not listed'] as [string, string]]),
    ...(p.country && !p.bare ? [['Population', p.knownPopulation === null ? 'Not listed' : p.knownPopulation.toLocaleString('en-US')] as [string, string]] : []),
    ...(p.bare ? [] : [['Climate', p.koppen ? KOPPEN[p.koppen] : 'No data'] as [string, string]]),
  ]
  const turns = ([[3, 20, 'March 20'], [6, 21, 'June 21'], [9, 22, 'September 22'], [12, 21, 'December 21']] as const).map(([month, dd, label]) => ({ label, s: sunDay(p.lat, { year: day.year, month, day: dd }) }))
  const [wide, ...small] = d.photos
  // A bare point has little to show, so its weather moves up to the first page and nothing stays blank.
  const sparse = !wide && !d.article && !d.climate
  let n = 1
  const weather = <><h2>When this was made</h2>{d.weather ? <Forecast {...d.weather} made={made} u={u} /> : <p className="note">The weather could not be loaded when this was made.</p>}</>
  const every = [...d.photos, d.twin?.photo, d.stranger?.photo].filter((x) => !!x)
  return <>
    <Page art={d.art.cover} name={footer}>
      <h1 className={p.name.length > 16 ? 'long' : ''}>{p.name}</h1>
      <p className="sub">A field report from {formatLat(p.lat)}</p>
      <p className="under">{top.length ? `${d.widened ? 'Under nearly the same sun as' : 'Under the same sun as'} ${listWords(top)}` : 'No towns are listed on this line'}</p>
      <footer><span>Same Sun</span><span>{date}</span></footer>
    </Page>

    <Page art={d.art.paper} n={++n} name={footer}>
      <h1>The place</h1>
      <p className="lead">{p.bare ? nearWords(p, u.distance) : `${[region, p.countryName].filter(Boolean).join(', ') || p.kind}.`}</p>
      {wide ? <Shot p={wide} className="wide" /> : <p className="note">No freely licensed photo could be loaded when this was made.</p>}
      {small.length > 0 && <div className="pair">{small.map((s) => <Shot key={s.src} p={s} />)}</div>}
      <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {p.pointNote && <p className="note">{p.kind} covering a wide area. Facts are for one point: {p.pointNote}.</p>}
      {d.article ? <p className="story">{d.article.text} <small>From <Out to={d.article.url}>{d.article.title} on Wikipedia</Out>.</small></p> : <p className="note">No description could be found or loaded when this was made.</p>}
      {sparse && <><p>There is no climate record for this point, or for a town within {u.distance(25)}.</p>{weather}</>}
    </Page>

    {!sparse && <Page art={d.art.paper} n={++n} name={footer}>
      <h1>Climate and weather</h1>
      {d.climate ? <>
        <p className="lead">{town ? `The nearest town with a record is ${town}, ${d.climate.miles < 1 ? 'less than a mile' : u.distance(d.climate.miles)} away. ` : ''}An average year, from 1991 to 2020: {u.temp(climate!.meanC)} and {u.rain(climate!.rainMm)} of rain and melted snow.</p>
        <div className="big"><YearChart climate={d.climate.data} color="var(--line)" /></div>
        <p>{yearWords(d.climate.data, u).join(' ')}</p>
      </> : <p className="lead">There is no climate record for this point, or for a town within {u.distance(25)}.</p>}
      {weather}
    </Page>}

    <Page art={d.art.paper} n={++n} name={footer}>
      <h1>The sun</h1>
      <p className="lead">{sun.kind === 'normal' ? `On ${date}, ${name} gets ${longHours(sun.hours)} of daylight.` : `On ${date}, the ${sun.kind} here.`} It is the same everywhere else on this line.</p>
      <h2>Hours of daylight through the year</h2>
      <DayChart lat={p.lat} day={day} />
      <p>{polar.up || polar.down ? `The sun stays up around the clock for ${polar.up} days of the year, and stays down for ${polar.down}.` : `The longest day is ${longHours(longest.hours)}, in ${MONTHS[longest.month - 1]}. The shortest is ${longHours(shortest.hours)}, in ${MONTHS[shortest.month - 1]}.`} The faint line is the mirrored latitude, {formatLat(-p.lat)}.</p>
      <div className="noon">
        <div><h2>The noon sun</h2><NoonSun lat={p.lat} day={day} /></div>
        <table><thead><tr><th>Date</th><th>Daylight</th><th>Noon sun</th></tr></thead><tbody>
          {turns.map(({ label, s }) => <tr key={label}><td>{label}</td><td>{s.kind === 'normal' ? formatHours(s.hours) : `The ${s.kind}`}</td><td>{s.noonHeight >= 1 ? `${Math.round(s.noonHeight)}° high` : s.noonHeight > -1 ? 'On the horizon' : 'Below the horizon'}</td></tr>)}
        </tbody></table>
      </div>
    </Page>

    <Page art={d.art.map} n={++n} name={footer}>
      <h1>The line</h1>
      <p className="lead">{d.count ? `${d.count.toLocaleString('en-US')} ${d.count === 1 ? 'town' : 'towns'} over 15,000 people, in ${d.nations} ${d.nations === 1 ? 'country' : 'countries'}, lie within ${u.distance(d.used * 69)} of the line.` : `No town over 15,000 people is listed within ${u.distance(d.used * 69)} of the line.`}</p>
      <Marks home={p} line={d.line} />
      {d.line.length > 0 && <p className="along">Highlights, heading east{d.widened ? '. The search was widened, so their daylight is not quite the same.' : d.line.some((q) => q.knownPopulation !== null && q.knownPopulation < 15000) ? ', with some smaller towns among them.' : '.'}</p>}
      <ol>{d.line.map((q) => <li key={q.id}><b>{q.name}</b>, {regionOf(q)}<br /><span>{u.distance(miles(p, q))} away{q.elevationM !== null && `, ${u.height(q.elevationM)} high`}{q.climate && `, ${u.temp(yearly(q.climate).meanC)} average`}</span></li>)}</ol>
    </Page>

    {d.climate && <Page art={d.art.paper} n={++n} name={footer}>
      <h1>Twin and stranger</h1>
      {d.twin ? <>
        <p className="lead">Of the places close to this line and at least {u.distance(FAR)} away, {d.stranger ? 'one has the most similar year and one the least' : 'this one has the most similar year'}.</p>
        <Match title="The twin" m={d.twin} d={d} u={u} />
        {d.stranger ? <Match title="The stranger" m={d.stranger} d={d} u={u} /> : <p>There is no stranger. The other far places here have almost the same year as the twin.</p>}
      </> : <p className="lead">No place far away on this line has a climate record to compare.</p>}
    </Page>}

    <Page art={d.art.sides} n={++n} name={footer}>
      <h1>The mirror and the relatives</h1>
      <p className="lead">Greek geographers named the people who live opposite you, in three different ways.</p>
      <p className="side-name" style={{ left: SIDES.x[0], top: SIDES.y + SIDES.r + 22 }}>This side</p><p className="side-name" style={{ left: SIDES.x[1], top: SIDES.y + SIDES.r + 22 }}>The far side</p>
      <svg className="marks" viewBox={`0 0 ${PAGE.w} ${PAGE.h}`} aria-hidden="true">{SIDES.x.flatMap((x, i) => [p.lat, -p.lat].map((lat, j) => <text key={`${i}${j}`} x={x} y={SIDES.y - SIDES.r * Math.sin(lat * Math.PI / 180) + ((lat || 1 - j) > 0 ? -13 : 24)} textAnchor="middle">{[['You', 'Antoikoi'], ['Perioikoi', 'Antipodes']][i][j]}</text>))}</svg>
      <div className="kin">
        {d.relatives.map((r) => <div key={r.greek}><h2>{r.greek}</h2><p><b>{r.name}.</b> {r.what}</p><p>{formatLat(r.at.lat)}, {formatLon(r.at.lon)}.<br />{nearWords(r.at, u.distance)}</p></div>)}
        {d.relatives.length < 3 && <p className="note">Some of the map could not be loaded, so not every relative is listed.</p>}
      </div>
      <h2>On the mirrored line, {formatLat(-p.lat)}</h2>
      {d.mirror.length ? <><p>{Math.abs(p.lat) < 5 ? 'This close to the equator the two lines have almost the same days.' : 'The same sun, half a year apart. Their longest day falls near your shortest.'}{d.mirrorUsed > 0.5 && ` These places are up to ${d.mirrorUsed}° from the mirrored line.`}</p>
        <ul className="mirror">{d.mirror.slice(0, 12).map((q) => <li key={q.id}><b>{q.name}</b>, {regionOf(q)}{q.climate && <span>, {u.temp(yearly(q.climate).meanC)} average</span>}</li>)}</ul></>
        : <p>No towns are listed there.</p>}
    </Page>

    <Page art={d.art.paper} n={++n} name={footer}>
      <h1>Sources and photo credits</h1>
      <h2>Photos</h2>
      {every.length ? <ul className="credits">{every.map((s) => <li key={s.src}><b>{s.place}.</b> <Out to={s.photo.page}>{s.photo.title}</Out>, by {s.photo.author}. <License p={s.photo} />.</li>)}</ul> : <p>There are no photos in this report.</p>}
      {every.length > 0 && <p className="note">From Wikimedia Commons. Photos are cropped, and given a painted, torn edge.</p>}
      <h2>Sources</h2>
      <ul className="credits">
        {d.article && <li><b>Description.</b> <Out to={d.article.url}>{d.article.title}</Out>, Wikipedia, shortened. <Out to={SA}>CC BY-SA 4.0</Out>.</li>}
        <li><b>Places.</b> <Out to="https://www.geonames.org/">GeoNames</Out>. <Out to={BY}>CC BY 4.0</Out>. Natural features from <Out to="https://www.naturalearthdata.com/">Natural Earth</Out>, public domain.</li>
        <li><b>Climate, 1991 to 2020.</b> <Out to="https://www.gloh2o.org/koppen/">Beck and others, Scientific Data 10, 724 (2023)</Out>. <Out to={BY}>CC BY 4.0</Out>. Read from a map at the position of each place, so it can differ from a local weather station.</li>
        {d.weather && <li><b>Weather.</b> <Out to="https://open-meteo.com/">Open-Meteo.com</Out>. <Out to={BY}>CC BY 4.0</Out>.</li>}
        <li><b>Painted maps.</b> Coastlines from Natural Earth. Elevation from <Out to="https://www.ncei.noaa.gov/products/etopo-global-relief-model">NOAA, ETOPO 2022</Out>.</li>
        <li><b>Sun and daylight.</b> Calculated with the <Out to="https://gml.noaa.gov/grad/solcalc/">NOAA solar calculator</Out> formulas.</li>
        <li><b>Lettering.</b> Averia Serif Libre by Dan Sayers and Alegreya Sans by Juan Pablo del Peral. SIL Open Font License 1.1.</li>
      </ul>
      <p className="note">Made with Same Sun, a free, non-commercial project, on {date}. None of these sources endorse it.</p>
    </Page>
  </>
}

export function Report() {
  const origin = useJourney((s) => s.origin), u = useUnits()
  const [data, setData] = useState<ReportData | null>(null), [step, setStep] = useState('Getting out the paper'), [error, setError] = useState(false), [attempt, retry] = useState(0)
  const [saving, setSaving] = useState<'no' | 'yes' | 'failed'>('no'), [zoom, setZoom] = useState(1)
  const pages = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null)
  const key = origin && `${origin.id}@${origin.lat},${origin.lon}`
  useEffect(() => {
    if (!origin) return
    const stop = new AbortController()
    setData(null); setError(false)
    gather(origin, setStep, stop.signal).then(setData, (e: unknown) => { if (!stop.signal.aborted) { console.error(e); setError(true) } })
    return () => stop.abort()
  }, [key, attempt])
  useEffect(() => {
    const fit = () => setZoom(Math.min(1, (innerWidth - 16) / PAGE.w))
    fit(); addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  // The PDF is named after the page title.
  const title = `Same Sun, ${origin?.name ?? ''}`
  useEffect(() => { const was = document.title; document.title = title; return () => { document.title = was } }, [title])
  useEffect(() => { bar.current?.focus() }, [])
  if (!origin) return null
  const save = () => { setSaving('yes'); download(pages.current!, css, title).then(() => setSaving('no'), (e: unknown) => { console.error(e); setSaving('failed') }) }
  return <div className="desk">
    <style>{css}</style>
    <div className="bar" ref={bar} tabIndex={-1}>
      <button className="main" disabled={!data} onClick={() => print()}>Print or save as PDF</button>
      <button disabled={!data || saving === 'yes'} onClick={save}>{saving === 'yes' ? 'Saving' : 'Download as a web page'}</button>
      <p className="note" role="status">{saving === 'failed' ? 'The file could not be made. Please try again.' : data ? 'In the print dialog, choose Letter paper and no margins.' : ''}</p>
      <Shut onClick={showLine} />
    </div>
    {data ? <div className="report" ref={pages} style={{ zoom }}><Pages d={data} u={u} /></div>
      : error ? <p className="making" role="alert">The report could not be made. <button className="inline" onClick={() => retry((n) => n + 1)}>Try again</button></p> : <p className="making" role="status">{step}</p>}
  </div>
}
