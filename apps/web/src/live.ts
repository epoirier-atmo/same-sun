// Weather, articles and photos, asked for from the browser and kept there.
// Saved answers are a bonus: everything here also works without them.
import { type Article, articleImagesUrl, articleSearchUrl, articleUrl, choosePhotos, CONTACT, landmarkUrl, nearbyPhotosUrl, type Photo, photosUrl, pickArticle, type PlaceName, type Point, readArticleImages, readLandmarks, readPhotos, readWeather, photoOrder, readSights, retryAfter, sightRadius, sightsUrl, tolerance, type Weather, weatherUrl, WIKI_ID } from '@same-sun/core'
import { useEffect, useState } from 'react'

const HOUR = 3600e3, MONTH = 30 * 24 * HOUR
const ANSWERS = 'same-sun-live-1', PHOTOS = 'same-sun-photos-1'
const MOST = { [ANSWERS]: 600, [PHOTOS]: 400 }
const box = async (name: string) => { try { return await caches.open(name) } catch { return null } }
async function keep(name: keyof typeof MOST, url: string, r: Response) {
  try {
    const c = await box(name)
    if (!c) return
    await c.put(url, r)
    const keys = await c.keys()
    if (keys.length > MOST[name]) await Promise.all(keys.slice(0, 50).map((k) => c.delete(k))) // oldest first
  } catch { /* no room: carry on without */ }
}
export async function forgetSaved() {
  memory.clear()
  try { await Promise.all([ANSWERS, PHOTOS, 'same-sun-ground-1'].map((n) => caches.delete(n))) } catch { /* nothing was saved */ }
}

const sleep = (s: number, signal?: AbortSignal) => new Promise<void>((ok, no) => {
  const t = setTimeout(ok, s * 1000)
  signal?.addEventListener('abort', () => { clearTimeout(t); no(signal.reason) }, { once: true })
})

/** Wikimedia asks for one request at a time, and to be left alone when it says so. */
class Lane {
  private free: number
  private waiting: (() => void)[] = []
  private closedUntil = 0
  constructor(width: number) { this.free = width }
  async get(url: string, headers: Record<string, string>, signal?: AbortSignal): Promise<Response> {
    if (this.free > 0) this.free--
    else await new Promise<void>((go) => this.waiting.push(go))
    try {
      for (let attempt = 0; ; attempt++) {
        signal?.throwIfAborted()
        if (Date.now() < this.closedUntil) throw new Error('asked to wait')
        const limit = AbortSignal.timeout(15_000)
        const r = await fetch(url, { headers, signal: signal ? AbortSignal.any([signal, limit]) : limit })
        if (r.ok) return r
        const wait = retryAfter(r.status, r.headers.get('retry-after'), attempt)
        if (wait === null) {
          const long = Number(r.headers.get('retry-after'))
          if (r.status === 429) this.closedUntil = Date.now() + (long > 0 ? long : 60) * 1000
          throw new Error(`answered ${r.status}`)
        }
        await sleep(wait, signal)
      }
    } finally {
      const next = this.waiting.shift()
      if (next) next(); else this.free++
    }
  }
}
const wikimedia = new Lane(1), images = new Lane(2), weather = new Lane(2)

interface Answer { json: unknown; saved: number }
const memory = new Map<string, Answer>()
/** A saved answer while it is young enough, then a new one, then the old one if there is no connection. */
async function ask(url: string, maxAge: number, lane: Lane, headers: Record<string, string>, signal?: AbortSignal): Promise<Answer> {
  let kept = memory.get(url)
  if (!kept) {
    try {
      const r = await (await box(ANSWERS))?.match(url)
      if (r) kept = { json: await r.json(), saved: Number(r.headers.get('x-saved')) }
    } catch { /* unreadable: ask again */ }
  }
  if (kept && Date.now() - kept.saved < maxAge) return kept
  try {
    const json = await (await lane.get(url, headers, signal)).json() as { error?: unknown }
    if (json.error) throw new Error('the service answered with an error')
    const fresh = { json, saved: Date.now() }
    if (memory.size > 200) memory.clear()
    memory.set(url, fresh)
    void keep(ANSWERS, url, new Response(JSON.stringify(json), { headers: { 'content-type': 'application/json', 'x-saved': String(fresh.saved) } }))
    return fresh
  } catch (e) {
    if (kept && !signal?.aborted) return kept
    throw e
  }
}
const wiki = (url: string, signal?: AbortSignal, maxAge = MONTH) => ask(url, maxAge, wikimedia, { 'Api-User-Agent': CONTACT }, signal).then((a) => a.json)

export async function getWeather(p: Point, signal?: AbortSignal): Promise<{ weather: Weather; saved: number }> {
  const a = await ask(weatherUrl(p), HOUR / 2, weather, {}, signal), w = readWeather(a.json)
  if (!w || Date.now() - a.saved > 24 * HOUR) throw new Error('no usable forecast')
  return { weather: w, saved: a.saved }
}
export async function getArticle(p: PlaceName, signal?: AbortSignal): Promise<Article | null> {
  if (!p.id) return null
  return pickArticle(p, await wiki(articleUrl(p), signal)) ?? (p.id >= WIKI_ID ? null : pickArticle(p, await wiki(articleSearchUrl(p), signal), true))
}
export async function getPhotos(p: PlaceName, article: Article | null, width: 500 | 960, signal?: AbortSignal): Promise<Photo[]> {
  const lists: Photo[][] = []
  const inArticle = article ? readArticleImages(await wiki(articleImagesUrl(article.pageId), signal), article.lead) : []
  // Well known sights say more about a town than whatever its article happens to picture. The page can do without them.
  const sights = sightRadius(p) ? await wiki(sightsUrl(p), signal).then(readSights, () => []) : []
  const files = photoOrder(inArticle, sights, article?.lead ?? null)
  if (files.length) lists.push(readPhotos(await wiki(photosUrl(files, width), signal), files))
  // Photos taken nearby fill the gaps, except for deserts and ranges, where one point says little.
  if (choosePhotos(lists).length < 8 && tolerance(p) < 1000) {
    try { lists.push(readPhotos(await wiki(nearbyPhotosUrl(p, width), signal))) } catch (e) { if (!lists.flat().length) throw e }
  }
  return choosePhotos(lists)
}
/** Photos of a place seen from elsewhere: a comparison, or the report. */
export async function photosOf(p: PlaceName, width: 500 | 960, signal?: AbortSignal) {
  const article = await getArticle(p, signal)
  return { article, photos: await getPhotos(p, article, width, signal) }
}
export const getLandmarks = async (text: string, signal?: AbortSignal) => readLandmarks(await wiki(landmarkUrl(text), signal))

export async function getImage(url: string, signal?: AbortSignal): Promise<Blob> {
  const saved = await (await box(PHOTOS))?.match(url).catch(() => undefined)
  if (saved) return saved.blob()
  const r = await images.get(url, {}, signal)
  void keep(PHOTOS, url, r.clone())
  return r.blob()
}

/** Why something is missing, without guessing. */
export const why = () => (navigator.onLine ? 'could not be loaded right now.' : 'could not be loaded without a connection.')

export type Live<T> = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; value: T }
/** Loads when `key` changes, drops answers nobody waits for, and tries again when the connection returns. */
export function useLive<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): [Live<T>, () => void] {
  const [got, setGot] = useState<{ key: string | null; live: Live<T> }>({ key: null, live: { state: 'loading' } })
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (key === null) return
    const stop = new AbortController()
    const put = (live: Live<T>) => { if (!stop.signal.aborted) setGot({ key, live }) }
    load(stop.signal).then((value) => put({ state: 'ready', value }), () => put({ state: 'failed' }))
    return () => stop.abort()
  }, [key, turn])
  const live: Live<T> = got.key === key ? got.live : { state: 'loading' }
  const again = () => { setGot({ key: null, live: { state: 'loading' } }); setTurn((t) => t + 1) }
  const failed = live.state === 'failed'
  useEffect(() => { if (!failed) return; addEventListener('online', again); return () => removeEventListener('online', again) }, [failed])
  return [live, again]
}
