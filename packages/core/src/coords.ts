import type { Point } from './geo.ts'

const PART = String.raw`([+-]?\d+(?:\.\d+)?)\s*°?\s*`
const PLAIN = new RegExp(`^${PART}([NS])?\\s*[,;\\s]\\s*${PART}([EW])?$`, 'i')

/** Reads "29.65, -82.32" or "29.65° N, 82.32° W". Null when it is not a coordinate. */
export function parseCoordinates(text: string): Point | null {
  const m = PLAIN.exec(text.trim())
  if (!m) return null
  const [, a, ns, b, ew] = m
  if ((ns && Number(a) < 0) || (ew && Number(b) < 0)) return null
  const lat = Number(a) * (ns?.toUpperCase() === 'S' ? -1 : 1)
  const lon = Number(b) * (ew?.toUpperCase() === 'W' ? -1 : 1)
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null
}
