import { type Climate, formatHours, noonRange, sunDay } from '@same-sun/core'
import { useState } from 'react'
import { MONTHS, useUnits } from './units'

/** One set of filters for every chart: ragged edges, and pigment that pools. */
export function PaintFilters() {
  return (
    <svg width="0" height="0" className="hidden-svg" aria-hidden="true"><defs>
      <filter id="brush" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035 0.05" numOctaves="3" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="4.5" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <filter id="wash" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed="9" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" result="s" />
        <feTurbulence type="fractalNoise" baseFrequency="0.03 0.05" numOctaves="4" seed="21" />
        <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.3 0 0 0 -0.5" result="light" />
        <feComposite in="light" in2="s" operator="in" result="pale" />
        <feMerge><feMergeNode in="s" /><feMergeNode in="pale" /></feMerge>
      </filter>
    </defs></svg>
  )
}

const X = (m: number) => 22 + m * 39.6
function smooth(p: [number, number][]) {
  let d = `M${p[0]}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], e = p[Math.min(p.length - 1, i + 2)]
    d += `C${b[0] + (c[0] - a[0]) / 6},${b[1] + (c[1] - a[1]) / 6} ${c[0] - (e[0] - b[0]) / 6},${c[1] - (e[1] - b[1]) / 6} ${c}`
  }
  return d
}
const BLUES = ['#6fa9c2', '#5f9cba', '#4f8fb0', '#4a86a8', '#7cb2c7']

export function YearChart({ climate, color }: { climate: Climate; color: string }) {
  const u = useUnits()
  const [m, setM] = useState<number | null>(null)
  const { tempC, rainMm } = climate
  const hi = Math.max(...tempC), lo = Math.min(...tempC), wet = Math.max(...rainMm)
  const iHi = tempC.indexOf(hi), iLo = tempC.indexOf(lo), iWet = rainMm.indexOf(wet)
  // A flat year should look flat, and a dry one dry.
  const span = Math.max(hi - lo, 12), mid = (hi + lo) / 2
  const y = (t: number) => 78 - ((t - mid) / span) * 92
  const near = (i: number) => (i < 2 ? 'start' : i > 9 ? 'end' : 'middle')
  const flat = hi - lo < 1.5
  // Shorter bars where the coldest month is also a wet one, so their labels keep apart.
  const top = Math.max(wet, 60), tall = !flat && Math.abs(iLo - iWet) <= 3 ? 58 : 78, h = (r: number) => (r / top) * tall
  return (
    <figure>
      <svg viewBox="0 -14 480 299" role="img" aria-label={`Average temperature from ${u.temp(lo)} in ${MONTHS[iLo]} to ${u.temp(hi)} in ${MONTHS[iHi]}. Wettest month: ${MONTHS[iWet]}, ${u.rain(wet)}.`} onMouseLeave={() => setM(null)}>
        <g filter="url(#wash)">{rainMm.map((r, i) => <rect key={i} x={X(i) - 11} y={248 - h(r)} width="22" height={h(r)} fill={BLUES[(i * 3) % 5]} opacity={m === null || m === i ? 1 : 0.5} />)}</g>
        <g filter="url(#brush)" fill="none">
          <path d="M2 249H476" stroke="var(--ink)" strokeWidth="2.4" strokeDasharray="46 1 90 2 60 1" />
          <path d={smooth(tempC.map((t, i) => [X(i), y(t)]))} stroke={color} strokeWidth="4.2" strokeLinecap="round" />
        </g>
        {m === null ? <>
          <text x={X(iHi)} y={y(hi) - 14} textAnchor={near(iHi)}>{u.temp(hi)} in {MONTHS[iHi]}</text>
          {!flat && <text x={X(iLo)} y={y(lo) + 30} textAnchor={near(iLo)}>{u.temp(lo)} in {MONTHS[iLo]}</text>}
          <text x={X(iWet)} y={248 - h(wet) - 8} textAnchor={near(iWet)}>{u.rain(wet)}</text>
        </> : <>
          <circle cx={X(m)} cy={y(tempC[m])} r="6" fill={color} />
          <text x={X(m)} y={y(tempC[m]) - 14} textAnchor={near(m)}>{u.temp(tempC[m])} in {MONTHS[m]}</text>
          <text x={X(m)} y={248 - h(rainMm[m]) - 8} textAnchor={near(m)}>{u.rain(rainMm[m])}</text>
        </>}
        {MONTHS.map((n, i) => <text key={n} x={X(i)} y="276" textAnchor="middle">{n[0]}</text>)}
        {MONTHS.map((n, i) => <rect key={n} x={X(i) - 19.8} y="0" width="39.6" height="285" fill="transparent" onMouseEnter={() => setM(i)} onClick={() => setM(i)} />)}
      </svg>
      <table className="for-readers"><caption>Monthly averages</caption><tbody>
        {MONTHS.map((n, i) => <tr key={n}><th scope="row">{n}</th><td>{u.temp(tempC[i])}</td><td>{u.rain(rainMm[i])}</td></tr>)}
      </tbody></table>
    </figure>
  )
}

interface Side { name: string; climate: Climate }
/** Two years on one sheet. The first is your line, so it gets the red. */
export function CompareChart({ a, b }: { a: Side; b: Side }) {
  const u = useUnits()
  const all = [...a.climate.tempC, ...b.climate.tempC], hi = Math.max(...all), lo = Math.min(...all), span = Math.max(hi - lo, 12), mid = (hi + lo) / 2
  const y = (t: number) => 118 - ((t - mid) / span) * 118
  const top = Math.max(...a.climate.rainMm, ...b.climate.rainMm, 60), h = (r: number) => (r / top) * 92
  const peak = (s: Side) => { const t = Math.max(...s.climate.tempC); return { t, m: s.climate.tempC.indexOf(t) } }
  const pa = peak(a), pb = peak(b), aFirst = pa.t >= pb.t
  // A name goes above its curve if that curve is on top there. Two close peaks take opposite sides.
  const upper = (s: Side, o: Side, m: number) => s.climate.tempC[m] >= o.climate.tempC[m], crowd = Math.abs(pa.m - pb.m) < 5
  const aAbove = crowd ? aFirst : upper(a, b, pa.m), bAbove = crowd ? !aFirst : upper(b, a, pb.m)
  // Clear of both curves, whichever is on top in that month.
  const ends = (m: number) => [Math.max(a.climate.tempC[m], b.climate.tempC[m]), Math.min(a.climate.tempC[m], b.climate.tempC[m])]
  const near = (i: number) => (i < 3 ? 'start' : i > 8 ? 'end' : 'middle')
  const name = (s: Side, p: { t: number; m: number }, above: boolean) => <text x={X(p.m)} y={y(ends(p.m)[above ? 0 : 1]) + (above ? -14 : 32)} textAnchor={near(p.m)}>{u.temp(p.t)} {s.name}</text>
  const curve = (s: Side, color: string) => <path d={smooth(s.climate.tempC.map((t, i) => [X(i), y(t)]))} stroke={color} strokeWidth="4" strokeLinecap="round" />
  const bars = (s: Side, dx: number, fill: (i: number) => string) => s.climate.rainMm.map((r, i) => <rect key={i} x={X(i) + dx} y={372 - h(r)} width="14.5" height={h(r)} fill={fill(i)} />)
  // Set from the right, by the usual width of a letter.
  const short = (n: string) => (n.length > 17 ? `${n.slice(0, 16).trim()}…` : n), wide = (n: string) => 26 + n.length * 8.6
  const na = short(a.name), nb = short(b.name), xb = 474 - wide(nb), key: [string, number, string][] = [[na, xb - 20 - wide(na), BLUES[0]], [nb, xb, '#2b3a57']]
  return (
    <figure className="versus">
      <svg viewBox="0 0 480 404" role="img" aria-label={`Average temperature and rain by month in ${a.name} and ${b.name}.`}>
        <g filter="url(#wash)">{bars(a, -15.5, (i) => BLUES[(i * 3) % 5])}{bars(b, 0.5, () => '#2b3a57')}</g>
        <g filter="url(#brush)" fill="none">
          <path d="M2 216H476" stroke="var(--ink)" strokeWidth="2" strokeDasharray="60 1 90 2" />
          <path d="M2 373H476" stroke="var(--ink)" strokeWidth="2.4" strokeDasharray="46 1 90 2 60 1" />
          {curve(b, 'var(--ink)')}{curve(a, 'var(--line)')}
        </g>
        {name(a, pa, aAbove)}{name(b, pb, bAbove)}
        <text x="2" y="250" className="head">Rain</text>
        {key.map(([n, x, fill]) => <g key={fill}><rect x={x} y="238" width="20" height="12" fill={fill} /><text x={x + 26} y="250">{n}</text></g>)}
        {MONTHS.map((n, i) => <text key={n} x={X(i)} y="397" textAnchor="middle">{n[0]}</text>)}
      </svg>
      <table className="for-readers"><caption>Monthly averages, {a.name} and {b.name}</caption><tbody>
        {MONTHS.map((n, i) => <tr key={n}><th scope="row">{n}</th>{[a, b].map((s) => <td key={s.name}>{s.name} {u.temp(s.climate.tempC[i])}, {u.rain(s.climate.rainMm[i])}</td>)}</tr>)}
      </tbody></table>
    </figure>
  )
}

/** Hours of daylight through a year, and the mirror line's year behind it. */
export function DayChart({ lat, day }: { lat: number; day: { year: number; month: number; day: number } }) {
  const at = (l: number) => Array.from({ length: 74 }, (_, i) => { const d = new Date(Date.UTC(day.year, 0, 1 + i * 5)); return [30 + (i / 73) * 620, 226 - (sunDay(l, { year: day.year, month: d.getUTCMonth() + 1, day: d.getUTCDate() }).hours / 24) * 206] as [number, number] })
  const line = (l: number) => `M${at(l).map((p) => p.map((v) => v.toFixed(1)).join()).join('L')}`
  const t = (Date.UTC(day.year, day.month - 1, day.day) - Date.UTC(day.year, 0, 1)) / 86_400_000 / 365, { hours: now, kind } = sunDay(lat, day)
  const x = 30 + t * 620, y = 226 - (now / 24) * 206
  return (
    <figure className="wide">
      <svg viewBox="0 0 660 256" role="img" aria-label="Hours of daylight through the year">
        {[0, 6, 12, 18, 24].map((h) => <g key={h}><path d={`M30 ${226 - (h / 24) * 206}H652`} stroke="#26334d" strokeOpacity={h ? 0.16 : 0} /><text x="22" y={231 - (h / 24) * 206} textAnchor="end">{h}</text></g>)}
        <g filter="url(#brush)" fill="none">
          <path d="M30 227H652" stroke="var(--ink)" strokeWidth="2.2" />
          <path d={line(-lat)} stroke="var(--line)" strokeOpacity="0.38" strokeWidth="1.8" strokeDasharray="9 3" />
          <path d={line(lat)} stroke="var(--line)" strokeWidth="4" />
        </g>
        <circle cx={x} cy={y} r="9" fill="#c9a05a" filter="url(#wash)" />
        <text x={x + (t > 0.8 ? -14 : 14)} y={y + (now > 12 || now < 4 ? -14 : 27)} textAnchor={t > 0.8 ? 'end' : 'start'} fontWeight="700">Today, {kind === 'normal' ? formatHours(now) : `the ${kind}`}</text>
        {MONTHS.map((n, i) => <text key={n} x={56 + i * 51.7} y="250" textAnchor="middle">{n.slice(0, 3)}</text>)}
      </svg>
    </figure>
  )
}

/** Below this the arc has no room for its label, so the caption carries it. */
export const LOW_SUN = 30
export function NoonSun({ lat, day }: { lat: number; day: { year: number; month: number; day: number } }) {
  const now = sunDay(lat, day), { highest, lowest } = noonRange(lat, day.year)
  const middle = 90 - Math.abs(lat)
  const arc = (deg: number) => `M18 200A108 ${Math.max(1, (deg / 90) * 172)} 0 0 1 234 200`
  const top = (deg: number) => 200 - (Math.max(0, deg) / 90) * 172
  const up = now.noonHeight > 0.8
  const others = [highest.noonHeight, ...(highest.noonHeight - middle > 6 ? [middle] : []), lowest.noonHeight].filter((d) => d > 0.8 && Math.abs(d - now.noonHeight) > 3)
  const crowded = Math.abs(highest.noonHeight - now.noonHeight) < 12
  return (
    <figure>
      <svg viewBox="0 -14 252 299" role="img" aria-label={`At noon today the sun is ${Math.round(now.noonHeight)}° ${up ? 'above' : 'from'} the horizon. Highest of the year: ${Math.round(highest.noonHeight)}° in ${MONTHS[highest.month - 1]}.`}>
        <g filter="url(#brush)" fill="none" strokeWidth="4">
          {others.map((d, i) => <path key={i} d={arc(d)} stroke={i ? '#dcc088' : '#c9a05a'} strokeDasharray="30 1.5 52 1" />)}
          {up && <path d={arc(now.noonHeight)} stroke="var(--line)" strokeWidth="4.6" />}
          <path d="M4 201H248" stroke="var(--ink)" strokeWidth="2.4" />
        </g>
        {up && <circle cx="126" cy={top(now.noonHeight)} r="16" fill="#c9a05a" filter="url(#wash)" />}
        {!crowded && <text x="126" y={top(highest.noonHeight) - 12} textAnchor="middle">{Math.round(highest.noonHeight)}° in {MONTHS[highest.month - 1]}</text>}
        {now.noonHeight >= LOW_SUN && <text x="126" y={top(now.noonHeight) + 46} textAnchor="middle" fontWeight="700">{Math.round(now.noonHeight)}° today</text>}
      </svg>
    </figure>
  )
}
