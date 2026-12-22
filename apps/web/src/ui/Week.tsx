import { type Weather, weatherWords } from '@same-sun/core'
import { type Live, why } from '../live'
import { useUnits } from './units'

const dayName = (date: string) => new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00Z`))
const hoursOld = (saved: number) => (Date.now() - saved) / 3600e3

/** What it is like right now, unless the answer is too old to say. */
export function Now({ live }: { live: Live<{ weather: Weather; saved: number }> }) {
  const u = useUnits()
  if (live.state !== 'ready' || hoursOld(live.value.saved) > 1.5) return null
  const { now } = live.value.weather, feels = u.temp(now.feelsC)
  return <>{u.temp(now.tempC)} and {weatherWords(now.code)} now{feels !== u.temp(now.tempC) && `, feels like ${feels}`}.</>
}
export function Week({ live, again }: { live: Live<{ weather: Weather; saved: number }>; again: () => void }) {
  const u = useUnits()
  if (live.state === 'failed') return <section className="week"><h2>The week ahead</h2><p className="note" role="status">The forecast {why()} <button className="inline" onClick={again}>Try again</button></p></section>
  const ready = live.state === 'ready' ? live.value : null
  const today = ready && new Intl.DateTimeFormat('en-CA', { timeZone: ready.weather.timeZone }).format(new Date())
  const days = ready?.weather.days.filter((d) => d.date >= today!) ?? [], old = ready ? Math.round(hoursOld(ready.saved)) : 0
  return (
    <section className="week">
      <h2>The week ahead</h2>
      {!ready ? <p className="note wait" role="status">Asking for the forecast</p> : !days.length ? <p className="note">The forecast has no days to show for this place.</p> : <ul>
        {days.map((d) => <li key={d.date}><span>{d.date === today ? 'Today' : dayName(d.date)}</span><b>{u.temp(d.highC)}</b><span>{u.temp(d.lowC)}</span><i>{weatherWords(d.code)}</i>{d.rainChance !== null && d.rainChance >= 10 && <i>{d.rainChance}% {weatherWords(d.code).includes('snow') ? 'snow' : 'rain'}</i>}</li>)}
      </ul>}
      {ready && old < 2 && <p className="note wind">Wind now {u.speed(ready.weather.now.windKmh)}.</p>}
      <p className="credit">{old >= 1 && `Saved ${old} ${old === 1 ? 'hour' : 'hours'} ago. `}Weather data by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo.com</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>).</p>
    </section>
  )
}
