// Open-Meteo forecast, https://open-meteo.com/en/docs (read Dec 22, 2026).
// Free for non-commercial use, under 10,000 calls a day, data CC BY 4.0.
import type { Point } from './geo.ts'

export interface Weather {
  now: { tempC: number; feelsC: number; windKmh: number; code: number; day: boolean }
  days: { date: string; code: number; highC: number; lowC: number; rainChance: number | null }[]
  timeZone: string
  /** Height of the exact point, from a 90 m terrain model. */
  elevationM: number | null
}

export const weatherUrl = (p: Point) => `https://api.open-meteo.com/v1/forecast?${new URLSearchParams({
  latitude: p.lat.toFixed(3), longitude: p.lon.toFixed(3), timezone: 'auto', forecast_days: '7',
  current: 'temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day',
  daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
})}`

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
/** Null when the answer lacks something the page needs. Never fills a gap with a guess. */
export function readWeather(json: unknown): Weather | null {
  const j = json as { current?: Record<string, unknown>; daily?: Record<string, unknown[]>; timezone?: unknown; elevation?: unknown } | null
  const c = j?.current, d = j?.daily
  if (!c || !d || !num(c.temperature_2m) || !num(c.apparent_temperature) || !num(c.weather_code) || !num(c.wind_speed_10m) || typeof j.timezone !== 'string') return null
  const days = (d.time ?? []).flatMap((date, i) => {
    const code = d.weather_code?.[i], highC = d.temperature_2m_max?.[i], lowC = d.temperature_2m_min?.[i], chance = d.precipitation_probability_max?.[i]
    return typeof date === 'string' && num(code) && num(highC) && num(lowC) ? [{ date, code, highC, lowC, rainChance: num(chance) ? chance : null }] : []
  })
  return { now: { tempC: c.temperature_2m, feelsC: c.apparent_temperature, windKmh: c.wind_speed_10m, code: c.weather_code, day: c.is_day === 1 }, days, timeZone: j.timezone, elevationM: num(j.elevation) ? j.elevation : null }
}

const WMO: [codes: number[], words: string][] = [
  [[0], 'clear'], [[1], 'mostly clear'], [[2], 'partly cloudy'], [[3], 'overcast'], [[45, 48], 'fog'],
  [[51, 53, 55], 'drizzle'], [[56, 57], 'freezing drizzle'], [[61], 'light rain'], [[63], 'rain'], [[65], 'heavy rain'], [[66, 67], 'freezing rain'],
  [[71], 'light snow'], [[73, 77], 'snow'], [[75], 'heavy snow'], [[80, 81], 'showers'], [[82], 'heavy showers'], [[85, 86], 'snow showers'], [[95], 'thunderstorms'], [[96, 99], 'thunderstorms with hail'],
]
export const weatherWords = (code: number) => WMO.find(([c]) => c.includes(code))?.[1] ?? 'conditions unknown'
