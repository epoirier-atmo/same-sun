import { type Article, type Climate, farMatches, type Photo, type Place, relatives, type Weather } from '@same-sun/core'
import { barePoint, type Spot, useJourney } from '../journey'
import { getArticle, getPhotos, getWeather, photosOf } from '../live'
import { paintPages, printPhoto } from './pictures'

export interface Printed { photo: Photo; src: string; place: string }
export interface ReportData {
  p: Spot
  made: Date
  climate: { data: Climate; /** Set when it belongs to the nearest town instead. */ from: string | null; miles: number } | null
  weather: { weather: Weather; saved: number } | null
  article: Article | null
  photos: Printed[]
  line: Place[]
  mirror: Place[]
  count: number
  nations: number
  widened: boolean
  used: number
  twin: { place: Place; photo: Printed | null } | null
  stranger: { place: Place; photo: Printed | null } | null
  mirrorUsed: number
  relatives: { greek: string; name: string; what: string; at: Spot }[]
  art: Record<'cover' | 'paper' | 'map' | 'sides', string>
}

/** The line is still being read when a report opens from a link. */
const settled = (signal: AbortSignal) => new Promise<void>((ok, no) => {
  const done = () => { const { all, error } = useJourney.getState(); if (all) ok(); else if (error) no(new Error(error)); else return false; return true }
  if (done()) return
  const stop = useJourney.subscribe(() => { if (done()) stop() })
  signal.addEventListener('abort', () => { stop(); no(signal.reason) }, { once: true })
})
const orNull = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null)

/** Everything the report prints. What cannot be had is null, and the page says so. */
export async function gather(p: Spot, step: (what: string) => void, signal: AbortSignal): Promise<ReportData> {
  const urls: string[] = [], keep = (b: Blob) => { const u = URL.createObjectURL(b); urls.push(u); return u }
  signal.addEventListener('abort', () => urls.forEach((u) => URL.revokeObjectURL(u)), { once: true })
  step('Reading the line')
  await settled(signal)
  const { line, mirror, all, widened, used, mirrorUsed } = useJourney.getState()
  const near = p.bare?.near && p.bare.near.miles <= 25 && p.bare.near.place.climate ? p.bare.near : null
  const climate = p.climate ? { data: p.climate, from: null, miles: 0 } : near ? { data: near.place.climate!, from: near.place.name, miles: near.miles } : null
  // Where big towns are rare, the highlights bring in smaller ones.
  const known = [...new Map([...(all ?? []), ...line].map((q) => [q.id, q])).values()]
  const pair = climate ? farMatches(p, climate.data, known) : { twin: null, stranger: null }
  const ways = relatives(p)

  step('Collecting photos and weather')
  const print = async (photo: Photo | undefined, place: string, w: number, h: number, seed: number) => (photo ? orNull(printPhoto(photo, w, h, seed).then((b) => ({ photo, place, src: keep(b) }))) : null)
  const wide = (a: Photo[]): Photo | undefined => a.find((s) => s.width / s.height >= 1.2) ?? a[0]
  const shotOf = async (m: Place | null, seed: number) => (m ? print(wide((await orNull(photosOf(m, 960, signal)))?.photos ?? []), m.name, 316, 176, seed) : null)
  const [weather, own, twinShot, strangerShot, around, across, through] = await Promise.all([
    orNull(getWeather(p, signal)),
    (async () => {
      const article = await orNull(getArticle(p, signal)), found = (await orNull(getPhotos(p, article, 960, signal))) ?? []
      let hidden: string[] = []
      try { hidden = JSON.parse(localStorage.getItem('same-sun.hidden') ?? '[]') } catch { /* none */ }
      const shown = found.filter((f) => !hidden.includes(f.page)), first = wide(shown), rest = shown.filter((f) => f !== first)
      const sizes: [number, number][] = [[672, 330], [326, 214], [326, 214]]
      const printed = await Promise.all([first, ...rest.slice(0, 2)].map((f, i) => print(f, p.name, ...sizes[i], i + 1)))
      return { article, photos: printed.filter((x) => x !== null) }
    })(),
    shotOf(pair.twin, 4), shotOf(pair.stranger, 5),
    orNull(barePoint(ways.perioikoi)), orNull(barePoint(ways.antoikoi)), orNull(barePoint(ways.antipodes)),
  ])
  signal.throwIfAborted()

  step('Painting the pages')
  await new Promise((r) => setTimeout(r, 30)) // let the message appear first
  const art = await paintPages(p, line, mirror, [ways.perioikoi, ways.antoikoi, ways.antipodes])
  signal.throwIfAborted()
  const names = [['Perioikoi', 'Around the line', 'Same latitude, other side of the planet. Same season, and noon there is midnight here.'], ['Antoikoi', 'Across the equator', 'Same longitude, mirrored latitude. Same time of day, opposite season.'], ['Antipodes', 'Straight through', 'The far end of a line through the center of the Earth. Opposite season and opposite time of day.']]
  return {
    p, made: new Date(), climate, weather, ...own, line, mirror, widened, used, mirrorUsed, count: all?.length ?? 0, nations: new Set(all?.map((q) => q.country)).size,
    twin: pair.twin && { place: pair.twin, photo: twinShot }, stranger: pair.stranger && { place: pair.stranger, photo: strangerShot },
    relatives: [around, across, through].flatMap((at, i) => (at ? [{ greek: names[i][0], name: names[i][1], what: names[i][2], at }] : [])),
    art: { cover: keep(art.cover), paper: keep(art.paper), map: keep(art.map), sides: keep(art.sides) },
  }
}
