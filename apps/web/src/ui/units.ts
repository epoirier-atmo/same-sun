import { useUI } from '../scene/state'

const n0 = (v: number) => Math.round(v).toLocaleString('en-US')
/** Long distances are round numbers. Nobody needs "552 miles". */
const far = (v: number) => n0(v >= 100 ? Math.round(v / 10) * 10 : v)
export interface Units { temp: (c: number) => string; gap: (c: number) => string; rain: (mm: number) => string; height: (m: number) => string; distance: (miles: number) => string; speed: (kmh: number) => string }
const US: Units = {
  temp: (c) => `${Math.round(c * 1.8 + 32)}°`, gap: (c) => `${Math.round(Math.abs(c) * 1.8)}°`,
  rain: (mm) => `${(mm / 25.4).toFixed(1)} in`, height: (m) => `${n0(m * 3.28084)} ft`, distance: (mi) => `${far(mi)} miles`, speed: (k) => `${n0(k / 1.609344)} mph`,
}
const METRIC: Units = {
  temp: (c) => `${Math.round(c)}°`, gap: (c) => `${Math.round(Math.abs(c))}°`,
  rain: (mm) => `${n0(mm)} mm`, height: (m) => `${n0(m)} m`, distance: (mi) => `${far(mi * 1.609344)} km`, speed: (k) => `${n0(k)} km/h`,
}
export const useUnits = () => (useUI((s) => s.metric) ? METRIC : US)
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
