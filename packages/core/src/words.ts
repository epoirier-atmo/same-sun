import type { Point } from './geo.ts'
import { wrapLon } from './geo.ts'

/** Köppen-Geiger classes in everyday words. */
export const KOPPEN: Record<string, string> = {
  Af: 'Tropical rainforest', Am: 'Tropical monsoon', Aw: 'Tropical savanna',
  BWh: 'Hot desert', BWk: 'Cold desert', BSh: 'Hot, semi-dry', BSk: 'Cold, semi-dry',
  Csa: 'Mediterranean, hot summers', Csb: 'Mediterranean, warm summers', Csc: 'Mediterranean, cool summers',
  Cwa: 'Subtropical, dry winters', Cwb: 'Mild highland, dry winters', Cwc: 'Cool highland, dry winters',
  Cfa: 'Humid subtropical', Cfb: 'Mild and damp all year', Cfc: 'Cool and damp all year',
  Dsa: 'Snowy winters, hot dry summers', Dsb: 'Snowy winters, warm dry summers', Dsc: 'Long winters, cool dry summers', Dsd: 'Severe winters, cool dry summers',
  Dwa: 'Dry cold winters, hot summers', Dwb: 'Dry cold winters, warm summers', Dwc: 'Long dry winters, cool summers', Dwd: 'Severe dry winters, cool summers',
  Dfa: 'Snowy winters, hot summers', Dfb: 'Snowy winters, warm summers', Dfc: 'Subarctic', Dfd: 'Subarctic, severe winters',
  ET: 'Tundra', EF: 'Ice cap',
}

export const formatLat = (lat: number, digits = 2) => `${Math.abs(lat).toFixed(digits)}°${Number(lat.toFixed(digits)) === 0 ? '' : lat > 0 ? ' N' : ' S'}`
export const formatLon = (lon: number, digits = 2) => `${Math.abs(lon).toFixed(digits)}°${Number(lon.toFixed(digits)) === 0 ? '' : lon > 0 ? ' E' : ' W'}`
export function formatHours(hours: number) {
  const m = Math.round(hours * 60)
  return `${Math.floor(m / 60)} h ${m % 60} m`
}

/**
 * The short list. First the place that shares the line most strikingly: same
 * latitude, far around the planet. Then the best known of the rest. After the
 * first, the closest latitudes come first.
 */
export function lineUp<T extends Point & { population: number; capital?: boolean }>(origin: Point, places: T[], halfWidth: number, count = places.length): T[] {
  const off = (p: Point) => Math.abs(p.lat - origin.lat)
  const striking = (p: Point) => Math.abs(wrapLon(p.lon - origin.lon)) / 180 + Math.max(0, 1 - off(p) / halfWidth)
  const lead = places.reduce<T | null>((a, b) => (!a || striking(b) > striking(a) ? b : a), null)
  if (!lead) return []
  const known = (p: T) => Math.max(p.population, p.capital ? 1e6 : 0)
  const rest = places.filter((p) => p !== lead).sort((a, b) => known(b) - known(a)).slice(0, count - 1)
  return [lead, ...rest.sort((a, b) => off(a) - off(b))]
}

const SPELLED_BY_STATE = new Set(['US', 'CA', 'AU'])
/** What to print after a name in a list. Big federations read better by state. */
export function regionOf(p: { country: string; countryName: string | null; admin: string | null }): string {
  if (p.admin && (SPELLED_BY_STATE.has(p.country) || p.admin === 'Tibet')) return p.admin
  return p.countryName ?? p.admin ?? ''
}

/** The calendar day somewhere. Without a time zone, longitude is close enough. */
export function dayAt(now: Date, timeZone: string | null, lon: number) {
  if (timeZone) {
    const part = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(now).map((p) => [p.type, Number(p.value)]))
    return { year: part.year, month: part.month, day: part.day }
  }
  const t = new Date(now.getTime() + (lon / 15) * 3_600_000)
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() }
}
