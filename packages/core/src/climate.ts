/** Twelve monthly means, January first. */
export interface Climate { tempC: number[]; rainMm: number[] }

const rms = (a: number[], b: number[]) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0) / a.length)
const root = (a: number[]) => a.map((v) => Math.sqrt(Math.max(0, v)))
const shift = (a: number[]) => a.map((_, i) => a[(i + 6) % 12])

/**
 * How different two climates feel through the year. 0 is identical.
 * 1 is roughly 8 °C apart in every month, or 0 against 36 mm of rain in every month.
 * Rain is compared by square root: 0 to 40 mm matters more than 200 to 240.
 */
export function climateDistance(a: Climate, b: Climate, flipSeasons = false): number {
  const t = flipSeasons ? shift(b.tempC) : b.tempC
  const r = flipSeasons ? shift(b.rainMm) : b.rainMm
  return Math.hypot(rms(a.tempC, t) / 8, rms(root(a.rainMm), root(r)) / 6)
}

export interface Match<T> { place: T; distance: number }
/** The places whose year is most and least like the origin's. */
export function twinAndStranger<T extends { climate: Climate | null }>(origin: Climate, places: T[]) {
  let twin: Match<T> | null = null, stranger: Match<T> | null = null
  for (const place of places) {
    if (!place.climate) continue
    const distance = climateDistance(origin, place.climate)
    if (distance < (twin?.distance ?? Infinity)) twin = { place, distance }
    if (distance > (stranger?.distance ?? -1)) stranger = { place, distance }
  }
  return { twin, stranger } as { twin: Match<T> | null; stranger: Match<T> | null }
}
