import type { Format } from '@same-sun/core'
import { useUI } from '../scene/state'

const n0 = (v: number) => Math.round(v).toLocaleString('en-US')
/** Long distances are round numbers. Nobody needs "552 miles". */
const far = (v: number) => n0(v >= 100 ? Math.round(v / 10) * 10 : v)
export interface Units extends Format { speed: (kmh: number) => string; /** A height to the nearest hundred. */ about: (m: number) => string }
const US: Units = {
  temp: (c) => `${Math.round(c * 1.8 + 32)}°`, gap: (c) => `${Math.round(Math.abs(c) * 1.8)}°`,
  rain: (mm) => `${(mm / 25.4).toFixed(1)} in`, height: (m) => `${n0(m * 3.28084)} ft`, distance: (mi) => `${far(mi)} miles`, speed: (k) => `${n0(k / 1.609344)} mph`, about: (m) => `${n0(Math.round(m * 0.0328084) * 100)} ft`,
}
const METRIC: Units = {
  temp: (c) => `${Math.round(c)}°`, gap: (c) => `${Math.round(Math.abs(c))}°`,
  rain: (mm) => `${n0(mm)} mm`, height: (m) => `${n0(m)} m`, distance: (mi) => `${far(mi * 1.609344)} km`, speed: (k) => `${n0(k)} km/h`, about: (m) => `${n0(Math.round(m / 100) * 100)} m`,
}
export const useUnits = () => (useUI((s) => s.metric) ? METRIC : US)
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
