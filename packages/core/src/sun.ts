// NOAA solar equations (gml.noaa.gov/grad/solcalc), after Meeus.
const RAD = Math.PI / 180
const DAY = 86_400_000
const sin = (d: number) => Math.sin(d * RAD)
const cos = (d: number) => Math.cos(d * RAD)
const tan = (d: number) => Math.tan(d * RAD)
const mod = (a: number, n: number) => ((a % n) + n) % n

/** Sun's center this far below the horizon at sunrise: refraction plus half its width. */
const HORIZON = -0.833

export interface SunPosition {
  /** Latitude where the sun is overhead, degrees. */
  declination: number
  /** Minutes a sundial runs ahead of the clock. */
  equationOfTime: number
}
export function sunPosition(at: Date): SunPosition {
  const t = (at.getTime() / DAY + 2440587.5 - 2451545) / 36525
  const meanLon = mod(280.46646 + t * (36000.76983 + t * 0.0003032), 360)
  const anomaly = 357.52911 + t * (35999.05029 - 0.0001537 * t)
  const ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
  const center = sin(anomaly) * (1.914602 - t * (0.004817 + 0.000014 * t)) + sin(2 * anomaly) * (0.019993 - 0.000101 * t) + sin(3 * anomaly) * 0.000289
  const node = 125.04 - 1934.136 * t
  const lon = meanLon + center - 0.00569 - 0.00478 * sin(node)
  const tilt = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * cos(node)
  const y = tan(tilt / 2) ** 2
  const eot = y * sin(2 * meanLon) - 2 * ecc * sin(anomaly) + 4 * ecc * y * sin(anomaly) * cos(2 * meanLon) - 0.5 * y * y * sin(4 * meanLon) - 1.25 * ecc * ecc * sin(2 * anomaly)
  return { declination: Math.asin(sin(tilt) * sin(lon)) / RAD, equationOfTime: (4 * eot) / RAD }
}

/** Where the sun is straight overhead. Drives the day and night edge. */
export function subsolarPoint(at: Date) {
  const { declination, equationOfTime } = sunPosition(at)
  const minutes = (at.getTime() % DAY) / 60_000
  return { lat: declination, lon: mod(180 - (minutes + equationOfTime) / 4 + 180, 360) - 180 }
}

const middayUTC = (year: number, month: number, day: number) => new Date(Date.UTC(year, month - 1, day, 12))

export interface CalendarDay { year: number; month: number; day: number }
export interface SunDay {
  /** Hours of daylight, 0 to 24. */
  hours: number
  kind: 'normal' | 'sun never sets' | 'sun never rises'
  /** Height of the noon sun above the horizon. Below zero in polar night. */
  noonHeight: number
}
/**
 * Day length and noon sun for a latitude. Takes no longitude on purpose: that
 * is the whole idea of the app. The sun's own drift during the day changes the
 * answer by under a minute away from the polar circles.
 */
export function sunDay(lat: number, d: CalendarDay): SunDay {
  const { declination } = sunPosition(middayUTC(d.year, d.month, d.day))
  const c = (sin(HORIZON) - sin(lat) * sin(declination)) / (cos(lat) * cos(declination))
  const noonHeight = 90 - Math.abs(lat - declination)
  if (c <= -1) return { hours: 24, kind: 'sun never sets', noonHeight }
  if (c >= 1) return { hours: 0, kind: 'sun never rises', noonHeight }
  return { hours: (2 * Math.acos(c)) / RAD / 15, kind: 'normal', noonHeight }
}

/** Sunrise, solar noon and sunset as instants. Null when the sun does not cross the horizon. */
export function sunTimes(lat: number, lon: number, d: CalendarDay) {
  const start = Date.UTC(d.year, d.month - 1, d.day)
  const noonGuess = start + (720 - 4 * lon) * 60_000
  const noon = noonGuess - sunPosition(new Date(noonGuess)).equationOfTime * 60_000
  const edge = (side: 1 | -1) => {
    let t = noon
    for (let i = 0; i < 4; i++) {
      const p = sunPosition(new Date(t))
      const c = (sin(HORIZON) - sin(lat) * sin(p.declination)) / (cos(lat) * cos(p.declination))
      if (Math.abs(c) > 1) return null
      t = noonGuess - p.equationOfTime * 60_000 + (side * 4 * Math.acos(c) * 60_000) / RAD
    }
    return new Date(t)
  }
  return { sunrise: edge(-1), noon: new Date(noon), sunset: edge(1) }
}

/** Longest and shortest day of a year at a latitude. The first such day where several tie. */
export function yearExtremes(lat: number, year: number) {
  let longest: (SunDay & CalendarDay) | null = null, shortest: (SunDay & CalendarDay) | null = null
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY) {
    const u = new Date(t), d = { year, month: u.getUTCMonth() + 1, day: u.getUTCDate() }
    const s = { ...sunDay(lat, d), ...d }
    if (!longest || s.hours > longest.hours) longest = s
    if (!shortest || s.hours < shortest.hours) shortest = s
  }
  return { longest: longest!, shortest: shortest! }
}

/** Highest and lowest noon sun of a year. In the tropics the highest is not on the longest day. */
export function noonRange(lat: number, year: number) {
  let highest = { month: 1, noonHeight: -90 }, lowest = { month: 1, noonHeight: 90 }
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY) {
    const u = new Date(t), month = u.getUTCMonth() + 1
    const { noonHeight } = sunDay(lat, { year, month, day: u.getUTCDate() })
    if (noonHeight > highest.noonHeight) highest = { month, noonHeight }
    if (noonHeight < lowest.noonHeight) lowest = { month, noonHeight }
  }
  return { highest, lowest }
}

/** Days of the year when the sun stays up, and when it stays down. Both 0 outside the polar circles. */
export function polarDays(lat: number, year: number) {
  let up = 0, down = 0
  for (let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += DAY) {
    const u = new Date(t), { kind } = sunDay(lat, { year, month: u.getUTCMonth() + 1, day: u.getUTCDate() })
    if (kind === 'sun never sets') up++
    if (kind === 'sun never rises') down++
  }
  return { up, down }
}
