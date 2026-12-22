// Sentences for the comparison and the report. Every one is a template filled
// with data. If the data is missing, the sentence is left out.
import { type Climate, climateDistance, twinAndStranger } from './climate.ts'
import { miles, type Point } from './geo.ts'

/** How to print a measured value. The interface supplies US or metric. */
export interface Format { temp: (c: number) => string; gap: (c: number) => string; rain: (mm: number) => string; height: (m: number) => string; distance: (miles: number) => string }
export interface Described extends Point { name: string; climate: Climate | null; elevationM: number | null }

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const MILES_PER_DEGREE = 69
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
export const yearly = (c: Climate) => ({ meanC: sum(c.tempC) / 12, rainMm: sum(c.rainMm) })

export const listWords = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** "Nearly 12,000" reads better than "11,807". The word says which way it was rounded. */
export function roundish(v: number): { word: 'Nearly' | 'Over' | 'Exactly'; value: number } {
  const step = v >= 5000 ? 1000 : v >= 1000 ? 500 : v >= 200 ? 100 : 10, value = Math.round(v / step) * step
  return { word: Math.abs(value - v) < 0.5 ? 'Exactly' : value > v ? 'Nearly' : 'Over', value }
}

/** Across the equator, and closer to the other's mirror line than to its own. */
export const isMirror = (a: Point, b: Point) => a.lat * b.lat < 0 && Math.abs(a.lat - b.lat) > Math.abs(a.lat + b.lat)

export type Contrast =
  | { kind: 'height'; meters: number }
  | { kind: 'warmth'; gapC: number; month: number }
  | { kind: 'rain'; times: number; wetter: 'a' | 'b' }
  | { kind: 'alike' }
  | { kind: 'distance'; miles: number }
/** The one difference worth a headline. */
export function contrast(a: Described, b: Described): Contrast {
  if (a.elevationM !== null && b.elevationM !== null && Math.abs(a.elevationM - b.elevationM) >= 1000) return { kind: 'height', meters: Math.abs(a.elevationM - b.elevationM) }
  if (!a.climate || !b.climate) return { kind: 'distance', miles: miles(a, b) }
  const gaps = a.climate.tempC.map((t, m) => Math.abs(t - b.climate!.tempC[m])), gapC = Math.max(...gaps)
  if (gapC >= 6) return { kind: 'warmth', gapC, month: gaps.indexOf(gapC) }
  const ra = yearly(a.climate).rainMm, rb = yearly(b.climate).rainMm, times = Math.max(ra, rb) / Math.max(1, Math.min(ra, rb))
  if (times >= 1.75) return { kind: 'rain', times, wetter: ra > rb ? 'a' : 'b' }
  return climateDistance(a.climate, b.climate) < 0.6 ? { kind: 'alike' } : { kind: 'distance', miles: miles(a, b) }
}

/** "8,300 miles from Gainesville, on almost exactly the same line." */
export function placedFrom(b: Point, a: Point & { name: string }, f: Format): string {
  const start = `${f.distance(miles(a, b))} from ${a.name}, `
  if (isMirror(a, b)) {
    const off = Math.abs(a.lat + b.lat) * MILES_PER_DEGREE
    return `${start}across the equator, ${off < 4 ? 'on almost exactly the mirrored line' : `${f.distance(off)} from the mirrored line`}.`
  }
  const off = (b.lat - a.lat) * MILES_PER_DEGREE
  return `${start}${Math.abs(off) < 4 ? 'on almost exactly the same line' : `${f.distance(Math.abs(off))} ${off > 0 ? 'north' : 'south'} of its line`}.`
}

const months = (from: number, length: number) => `${MONTH_NAMES[from % 12]} to ${MONTH_NAMES[(from + length - 1) % 12]}`
/** A plain summary of an average year. */
export function yearWords(c: Climate, f: Format): string[] {
  const { rainMm: total } = yearly(c), hi = Math.max(...c.tempC), lo = Math.min(...c.tempC), out: string[] = []
  const warm = MONTH_NAMES[c.tempC.indexOf(hi)], cold = MONTH_NAMES[c.tempC.indexOf(lo)]
  out.push(hi - lo < 3 ? `The temperature hardly changes: every month averages between ${f.temp(lo)} and ${f.temp(hi)}.`
    : `${warm} is the warmest month, averaging ${f.temp(hi)}. ${cold} is the coldest at ${f.temp(lo)}, a swing of ${f.gap(hi - lo)} over the year.`)
  if (total < 1) { out.push('Almost no rain falls all year.'); return out }
  const threes = c.rainMm.map((_, m) => c.rainMm[m] + c.rainMm[(m + 1) % 12] + c.rainMm[(m + 2) % 12]), most = Math.max(...threes), share = most / total
  const all = `An average year brings ${f.rain(total)} of rain and melted snow`
  out.push(share >= 0.45 ? `${all}, and ${Math.round(share * 100)}% of it falls from ${months(threes.indexOf(most), 3)}.` : share <= 0.32 ? `${all}, spread evenly over the months.` : `${all}. The wettest stretch is ${months(threes.indexOf(most), 3)}.`)
  const dry = c.rainMm.filter((r) => r < 25.4).length
  if (dry) out.push(dry === 12 ? `No month gets more than ${f.rain(25.4)}.` : `${dry === 1 ? 'One month gets' : `${dry} months get`} less than ${f.rain(25.4)}.`)
  return out
}

/** Why two places under the same sun feel different. Says only what the numbers support. */
export interface Sea { west: number; east: number }
export function whyWords(a: Described, b: Described, f: Format, sea?: { a: Sea | null; b: Sea | null }): string {
  if (!a.climate || !b.climate) return ''
  const ya = yearly(a.climate), yb = yearly(b.climate), warmer = yb.meanC - ya.meanC, drier = ya.rainMm - yb.rainMm
  const swing = (c: Climate) => Math.max(...c.tempC) - Math.min(...c.tempC)
  const said: string[] = []
  said.push(Math.abs(warmer) < 1 ? `Over a year, ${b.name} is about as warm as ${a.name}` : `Over a year, ${b.name} is ${f.gap(warmer)} ${warmer > 0 ? 'warmer' : 'cooler'} than ${a.name}`)
  const near = Math.abs(drier) < 0.15 * Math.max(ya.rainMm, yb.rainMm)
  said[0] += near ? ', with about the same amount of rain.' : `, with ${f.rain(yb.rainMm)} of rain against ${f.rain(ya.rainMm)}.`
  if (a.elevationM !== null && b.elevationM !== null) {
    const up = b.elevationM - a.elevationM
    // Air cools about 6.5 °C for every kilometer of height.
    if (Math.abs(up) >= 500) {
      const expected = (-up / 1000) * 6.5
      said.push(`It sits ${f.height(Math.abs(up))} ${up > 0 ? 'higher' : 'lower'}, and height alone would usually make it about ${f.gap(expected)} ${up > 0 ? 'cooler' : 'warmer'}.`)
    } else if (Math.abs(warmer) >= 3) said.push('Both sit at a similar height, so height does not explain the difference. Nearness to the sea, winds and mountains are the usual reasons.')
  }
  const more = swing(b.climate) - swing(a.climate)
  if (Math.abs(more) >= 6) said.push(`Its seasons are ${more > 0 ? 'sharper' : 'gentler'}: ${f.gap(swing(b.climate))} between the coldest and warmest month, against ${f.gap(swing(a.climate))}. ${more > 0 ? 'That is typical far from the sea.' : 'That is typical near the sea, or close to the equator.'}`)
  if (sea?.a && sea.b) {
    const near = (s: Sea) => Math.min(s.west, s.east), da = near(sea.a), db = near(sea.b), shore = (s: Sea) => (s.west < s.east ? 'west' : 'east')
    const at = (p: Described, d: number, s: Sea) => (d < 15 ? `${p.name} is on the sea` : `${p.name} is ${f.distance(d)} from the sea, to its ${shore(s)}`)
    if (Math.max(da, db) >= 150 && Math.abs(da - db) >= 100) said.push(`Along the line, ${at(b, db, sea.b)}, and ${at(a, da, sea.a)}. The sea keeps winters mild and summers cool, and brings most of the rain.`)
    else if (da < 150 && db < 150 && shore(sea.a) !== shore(sea.b)) said.push(`Both are near the sea, but on opposite sides of a continent: ${a.name} has it to the ${shore(sea.a)}, ${b.name} to the ${shore(sea.b)}. Currents and winds differ from one coast to the other.`)
  }
  // The belts of sinking air around 15 to 35 degrees, and the summer monsoon.
  for (const [p, y] of [[a, ya], [b, yb]] as const) if (Math.abs(p.lat) >= 15 && Math.abs(p.lat) <= 35 && y.rainMm < 250) { said.push(`${p.name} lies in the desert belt, where dry air sinks for most of the year.`); break }
  const summer = (p: Described) => { const r = p.climate!.rainMm, m = p.lat >= 0 ? [5, 6, 7, 8] : [11, 0, 1, 2]; return sum(m.map((i) => r[i])) / Math.max(1, sum(r)) }
  const wet = summer(a) > summer(b) ? a : b, other = wet === a ? b : a
  if (yearly(wet.climate!).rainMm >= 250 && summer(wet) >= 0.7 && summer(other) < 0.55) said.push(`${Math.round(summer(wet) * 100)}% of the rain in ${wet.name} falls in the four summer months.`)
  return said.join(' ')
}

/** Hours in a sentence: "10 hours 14 minutes". */
export function longHours(hours: number): string {
  const m = Math.round(hours * 60), h = Math.floor(m / 60), rest = m % 60
  return [h && `${h} ${h === 1 ? 'hour' : 'hours'}`, (rest || !h) && `${rest} ${rest === 1 ? 'minute' : 'minutes'}`].filter(Boolean).join(' ')
}

export interface Daylight { hours: number; kind: string; noonHeight: number }
/** One line for two places on the same day. */
export function todayWords(a: { name: string; sun: Daylight }, b: { name: string; sun: Daylight }): string {
  const long = longHours
  const height = (s: Daylight) => Math.round(s.noonHeight)
  if (a.sun.kind !== 'normal' && a.sun.kind === b.sun.kind) return `Today the ${a.sun.kind} in either place.`
  const each = (p: { name: string; sun: Daylight }) => (p.sun.kind === 'normal' ? `${p.name} gets ${long(p.sun.hours)}${p === a ? ' of daylight' : ''}` : `the ${p.sun.kind} in ${p.name}`)
  if (Math.abs(a.sun.hours - b.sun.hours) * 60 > 2) return `Today ${each(a)}, and ${each(b)}.`
  return `Today both get ${long(a.sun.hours)} of daylight, and a noon sun ${height(a.sun) === height(b.sun) ? `${height(a.sun)}°` : 'almost equally'} high.`
}

/** Twin and stranger should surprise, so the neighborhood does not count. */
export const FAR = 1000
/** Twin and stranger for a report. No stranger if it is hardly stranger than the twin. */
export function farMatches<T extends Point & { climate: Climate | null }>(o: Point, year: Climate, places: T[]) {
  const { twin, stranger } = twinAndStranger(year, farFrom(o, places))
  return { twin: twin?.place ?? null, stranger: twin && stranger && stranger.distance - twin.distance > 0.3 ? stranger.place : null }
}
export const farFrom = <T extends Point>(o: Point, places: T[], least = FAR) => places.filter((p) => miles(o, p) >= least)
