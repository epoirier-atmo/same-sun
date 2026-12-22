import { formatLat, longHours, subsolarPoint, sunDay } from '@same-sun/core'
import { useEffect, useRef, useState } from 'react'
import { create } from 'zustand'
import type { Spot } from '../journey'
import { paint } from '../scene/state'
import { calm, nightfall } from '../scene/timelines'
import { MONTHS } from './units'

export const useYear = create<{ open: boolean }>(() => ({ open: false }))
export const openYear = () => useYear.setState({ open: true })

const DAY = 86_400_000
const length = (year: number) => (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / DAY
/** The same clock time on another day of the year. */
const on = (day: number, now: Date) => new Date(Date.UTC(now.getUTCFullYear(), 0, 1 + day) + (now.getTime() % DAY))
const today = (now: Date) => Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 1)) / DAY)

export function Year({ origin }: { origin: Spot }) {
  const [now, setNow] = useState(() => new Date()), [picked, setPicked] = useState<number | null>(null), [playing, setPlaying] = useState(false)
  const day = picked ?? today(now), at = on(day, now), slider = useRef<HTMLInputElement>(null)
  useEffect(() => {
    slider.current?.focus({ preventScroll: true })
    nightfall(true)
    const t = setInterval(() => setNow(new Date()), 30_000)
    return () => { clearInterval(t); nightfall(false) }
  }, [])
  const sun = subsolarPoint(at)
  useEffect(() => { paint.sunLat = sun.lat; paint.sunLon = sun.lon }, [sun.lat, sun.lon])
  useEffect(() => {
    if (!playing) return
    let id = 0, last = performance.now(), d = day
    const days = length(now.getUTCFullYear())
    const go = (t: number) => { d = (d + ((t - last) / 1000) * 24) % days; last = t; setPicked(Math.floor(d)); id = requestAnimationFrame(go) }
    id = requestAnimationFrame(go)
    return () => cancelAnimationFrame(id)
  }, [playing])
  const date = { year: at.getUTCFullYear(), month: at.getUTCMonth() + 1, day: at.getUTCDate() }, here = sunDay(origin.lat, date), there = sunDay(-origin.lat, date)
  const say = (s: typeof here) => (s.kind === 'normal' ? longHours(s.hours) : `the ${s.kind}`)
  const label = `${MONTHS[date.month - 1]} ${date.day}`
  return (
    <section className="year" aria-label="Turn the year">
      <div className="top"><h2>{label}</h2>
        {!calm() && <button className="link" onClick={() => setPlaying(!playing)}>{playing ? 'Pause' : 'Play the year'}</button>}
        {picked !== null && <button className="link" onClick={() => { setPlaying(false); setPicked(null); setNow(new Date()) }}>Today</button>}
        <button className="link" onClick={() => useYear.setState({ open: false })}>Close</button></div>
      <input ref={slider} type="range" aria-label="Day of the year" aria-valuetext={label} min={0} max={length(date.year) - 1} value={day} onChange={(e) => { setPlaying(false); setPicked(+e.target.value) }} />
      <div className="months" aria-hidden="true">{MONTHS.map((m) => <span key={m}>{m[0]}</span>)}</div>
      <p><b>{here.kind === 'normal' ? `Everyone on this line gets ${say(here)} of daylight` : `On this line, ${say(here)}`}</b>{here.noonHeight > 0 && `, and a noon sun ${Math.round(here.noonHeight)}° high`}. {Math.abs(origin.lat) > 1 && <>In the mirror, at {formatLat(-origin.lat)}: {say(there)}.</>} <span className="note">The dark side is where it is night at this time of day.</span></p>
    </section>
  )
}
