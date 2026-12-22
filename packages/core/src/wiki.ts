// Wikipedia and Wikimedia Commons through the Action API. Rules read Dec 22, 2026:
// mediawiki.org/wiki/Wikimedia_APIs/Rate_limits, API:Etiquette, API:Cross-site_requests,
// and Common_thumbnail_sizes. One request at a time, origin=*, Api-User-Agent.
import { plain, type PlaceName } from './atlas.ts'
import { miles, type Point } from './geo.ts'

export const CONTACT = 'same-sun/1.0 (https://github.com/epoirier-atmo/same-sun)'
const api = (host: string, params: Record<string, string>) => `https://${host}/w/api.php?${new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })}`
const WIKIPEDIA = 'en.wikipedia.org', COMMONS = 'commons.wikimedia.org'

/** Landmarks found on Wikipedia have no GeoNames number, so theirs start here. */
export const WIKI_ID = 1e10

export interface Article extends Point { pageId: number; title: string; description: string | null; text: string; url: string; lead: string | null }
export interface Photo { title: string; page: string; src: string; width: number; height: number; author: string; license: string; licenseUrl: string | null; caption: string | null }

interface RawPage { pageid?: number; title: string; missing?: boolean; index?: number; coordinates?: { lat: number; lon: number }[]; extract?: string; description?: string; pageimage?: string; fullurl?: string; canonicalurl?: string; pageprops?: Record<string, unknown> }
const pagesOf = (json: unknown) => (json as { query?: { pages?: RawPage[] } } | null)?.query?.pages ?? []
const ABOUT = { action: 'query', prop: 'coordinates|extracts|pageimages|description|info|pageprops', inprop: 'url', exintro: '1', explaintext: '1', exsentences: '3', exlimit: 'max', piprop: 'name', pilimit: 'max', colimit: 'max', ppprop: 'disambiguation' }

/** Titles the article is likely to have, such as "Gainesville, Florida". */
export function articleUrl(p: PlaceName): string {
  if (p.id >= WIKI_ID) return api(WIKIPEDIA, { ...ABOUT, pageids: String(p.id - WIKI_ID) })
  const titles = new Set([p.admin && `${p.name}, ${p.admin}`, p.countryName && `${p.name}, ${p.countryName}`, p.name].filter((t): t is string => !!t).map((t) => t.replaceAll('|', ' ')))
  return api(WIKIPEDIA, { ...ABOUT, titles: [...titles].join('|'), redirects: '1' })
}
export const articleSearchUrl = (p: PlaceName) => api(WIKIPEDIA, { ...ABOUT, generator: 'search', gsrlimit: '5', gsrsearch: [`"${p.name.replaceAll('"', '')}"`, p.admin, p.countryName].filter(Boolean).join(' ') })

const WIDE = new Set(['Desert', 'Mountains', 'Plateau', 'Plain', 'Basin', 'Lowland', 'Region', 'Tundra', 'Islands', 'Coast', 'Foothills', 'Peninsula'])
/** How far an article's own coordinates may be from ours and still mean the same place. */
export const tolerance = (p: PlaceName) => (WIDE.has(p.kind) ? 1000 : p.country ? 15 : p.kind === 'Mountain' || p.kind === 'Peak' ? 10 : 200)

/** Removes what is left of pronunciations and scripts after Wikipedia flattens them. */
export const tidyText = (t: string) => t.replace(/\s*\((?=[^()]*(?:\[|[ˈˌ]|:\s*[^\x00-\u024f]))[^()]*\)/g, '').replace(/\(\s*[,;\s]*\)/g, '').replace(/\s+([,.;])/g, '$1').replace(/\s+/g, ' ').trim()

/**
 * The article that is about this place, or null. An article must carry
 * coordinates close to ours: a wrong description is worse than none.
 */
export function pickArticle(p: PlaceName, json: unknown, searched = false): Article | null {
  const name = plain(p.name), fits: { a: Article; d: number }[] = []
  for (const q of pagesOf(json)) {
    const at = q.coordinates?.[0], text = tidyText(q.extract ?? ''), url = q.canonicalurl ?? q.fullurl
    if (q.missing || !q.pageid || !at || !text || !url || (q.pageprops && 'disambiguation' in q.pageprops)) continue
    if (searched && plain(q.title.replace(/[,(].*$/, '')) !== name) continue
    const d = miles(p, at)
    if (d <= tolerance(p)) fits.push({ d, a: { pageId: q.pageid, title: q.title, lat: at.lat, lon: at.lon, description: q.description || null, text, url, lead: q.pageimage ?? null } })
  }
  return fits.sort((a, b) => a.d - b.d)[0]?.a ?? null
}

// ---- landmark search -------------------------------------------------------
export const landmarkUrl = (text: string) => api(WIKIPEDIA, { action: 'query', generator: 'prefixsearch', gpssearch: text, gpslimit: '8', redirects: '1', prop: 'coordinates|description|pageprops', colimit: 'max', ppprop: 'disambiguation' })
/** Things on Wikipedia with a position, in its own order. `admin` holds its short description. */
export function readLandmarks(json: unknown): PlaceName[] {
  return pagesOf(json).filter((q) => q.pageid && q.coordinates?.[0] && !(q.pageprops && 'disambiguation' in q.pageprops)).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .map((q) => ({ id: WIKI_ID + q.pageid!, name: q.title, kind: 'Landmark', country: '', countryName: null, admin: q.description || null, lat: q.coordinates![0].lat, lon: q.coordinates![0].lon }))
}
/** Adds landmarks to local results, leaving out places already listed. An exact name goes first. */
export function mergeLandmarks(text: string, places: PlaceName[], marks: PlaceName[], limit = 8): PlaceName[] {
  const base = (n: string) => plain(n.replace(/[,(].*$/, ''))
  const fresh = marks.filter((m) => !places.some((p) => base(p.name) === base(m.name) && miles(p, m) < Math.max(tolerance(p), 30))).slice(0, 3)
  const wanted = plain(text), exact = places.some((p) => plain(p.name) === wanted) ? [] : fresh.filter((m) => plain(m.name) === wanted)
  const rest = fresh.filter((m) => !exact.includes(m))
  return [...exact, ...places.slice(0, limit - fresh.length), ...rest]
}

// ---- sights ----------------------------------------------------------------
// Read Dec 22, 2026: Help:CirrusSearch (nearcoord) and API:Search (srqiprofile).
/** How far to look for sights, in km. Zero where one point says little or the place is a sight itself. */
export const sightRadius = (p: PlaceName & { population?: number }) => (!p.country || p.id >= WIKI_ID || p.id <= 0 ? 0 : (p.population ?? 0) >= 100_000 ? 12 : (p.population ?? 0) >= 15_000 ? 8 : 4)
/** Articles about things near a town, the most read first. */
export const sightsUrl = (p: PlaceName & { population?: number }) => api(WIKIPEDIA, { action: 'query', generator: 'search', gsrsearch: `nearcoord:${sightRadius(p)}km,${p.lat},${p.lon}`, gsrqiprofile: 'popular_inclinks_pv', gsrlimit: '40', prop: 'pageimages|description', piprop: 'name', pilimit: 'max' })
const SIGHT = /\b(museums?|palace|monaster(y|ies)|temple|pagoda|shrine|mosque|church|cathedral|basilica|chapel|abbey|synagogue|fort(ress)?|fortification|citadel|castle|walls?|gate|towers?|bridge|stadium|arena|ballpark|parks?|gardens?|squares?|plaza|beach|islands?|lakes?|mountains?|hill|volcano|rivers?|waterfalls?|falls|caves?|sinkhole|canyon|bay|preserve|reserve|protected|market|souk|bazaar|theat(re|er)|opera|monuments?|memorial|statue|tombs?|mausoleum|zoo|aquarium|skyscrapers?|building|ruins|archaeological|histor(ic|ical)|heritage|landmark|waterfront|harbou?r|promenade|boulevard|street|old town|quarter|observatory|tramway|cable car|lighthouse|pier|tourist|spring|forest)\b/i
const NOT_A_SIGHT = /\b(attack|bomb(ing|er)|shooting|killing|murders?|massacre|assassination|riots?|battle(ship)?|war|raid|siege|coup|revolution|uprising|incident|crash|crush|disaster|explosion|fire|earthquake|prison|jail|cemetery|crematorium|concentration|camp|military|navy|army|police|schools?|academy|college(?! football)|hospital|company|newspaper|championship|cup|festival|organi[sz]ation|diocese|ministry|parliament|legislature|artifact|defunct|demolished|former country|kingdom|empire|person|plan|station)\b/i
/** Lead photos of the best known sights. Popular also means crimes and battles, so an article has to describe something to look at. */
export function readSights(json: unknown, count = 7): string[] {
  const good = pagesOf(json).filter((q) => q.pageimage && /\.jpe?g$/i.test(q.pageimage) && SIGHT.test(q.description ?? '') && !NOT_A_SIGHT.test(`${q.title} ${q.description}`))
  return [...new Set(good.sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((q) => q.pageimage!.replaceAll('_', ' ')))].slice(0, count)
}
/** The article's lead photo, then the sights, then the rest of the article. */
export const photoOrder = (inArticle: string[], sights: string[], lead: string | null) => {
  const first = lead?.replaceAll('_', ' ')
  return [...new Set([...inArticle.filter((f) => f === first), ...sights, ...inArticle])].slice(0, 40)
}

// ---- photos ----------------------------------------------------------------
export const articleImagesUrl = (pageId: number) => api(WIKIPEDIA, { action: 'parse', pageid: String(pageId), prop: 'images' })
/** Photo files in reading order, lead image first. */
export function readArticleImages(json: unknown, lead: string | null): string[] {
  const all = (json as { parse?: { images?: string[] } } | null)?.parse?.images ?? []
  const clean = (f: string) => f.replaceAll('_', ' ')
  return [...new Set([lead, ...all].filter((f): f is string => !!f && /\.jpe?g$/i.test(f)).map(clean))].slice(0, 30)
}
const INFO = { action: 'query', prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiextmetadatalanguage: 'en', iiextmetadatafilter: 'Artist|Attribution|LicenseShortName|LicenseUrl|ImageDescription' }
export const photosUrl = (files: string[], width: 500 | 960) => api(COMMONS, { ...INFO, iiurlwidth: String(width), titles: files.map((f) => `File:${f}`).join('|') })
export const nearbyPhotosUrl = (p: Point, width: 500 | 960) => api(COMMONS, { ...INFO, iiurlwidth: String(width), generator: 'geosearch', ggscoord: `${p.lat}|${p.lon}`, ggsradius: '5000', ggsnamespace: '6', ggslimit: '40' })

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** Plain text from Commons metadata. The result is only ever shown as text, never as HTML. */
export const textOf = (html: string) => html.replace(/<(\w+)[^>]*display:\s*none[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ')
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (m, d, x, n) => (d ? String.fromCodePoint(Math.min(+d, 0x10ffff)) : x ? String.fromCodePoint(Math.min(parseInt(x, 16), 0x10ffff)) : (ENTITY[n] ?? m))).replace(/\s+/g, ' ').trim()

/** The name alone, without wiki prefixes or upload remarks. */
const tidyName = (s: string) => s.replace(/^(?:[a-z-]{2,8}:)?(?:user|benutzer|utilisateur|usuario)\s*:\s*/i, '').replace(/\s*\((?:original|talk)\b.*$/i, '')

// Words are matched whole, so "Mapo Bridge" and "Flagstaff" are safe.
const NOT_A_VIEW = /\b(maps?|cartes?|karte|mapa|plan de|archives nationales|flags?|logo|seal|coat of arms|crest|emblem|diagram|chart|graph|locator|satellite|landsat|modis|nasa|sentinel|real color|iss\d*|from space|portrait|signature|stamp|banknote|coins?|poster|cover|manuscript|document|screenshot|mugshot|headshot|mapillary|floor ?plan|site plan|x-ray|specimen|newspaper|passport)\b/i
const OPEN = /^(cc[ -]?by|cc0|cc[ -]?pd|public domain|pd\b|no restrictions|attribution\b|copyrighted free use|gfdl|gnu free|fal\b|free art|ogl|open government|kogl)/i

interface RawFile { title: string; index?: number; missing?: boolean; imageinfo?: { width: number; height: number; mime: string; thumburl?: string; thumbwidth?: number; thumbheight?: number; descriptionurl: string; extmetadata?: Record<string, { value: unknown }> }[] }
const web = (u: string) => { try { const v = new URL(u.startsWith('//') ? `https:${u}` : u); return v.protocol === 'https:' || v.protocol === 'http:' ? v.href : null } catch { return null } }

/** Photographs that show the place and can be credited properly. Everything else is dropped. */
export function readPhotos(json: unknown, order: string[] = []): Photo[] {
  const files = ((json as { query?: { pages?: RawFile[] } } | null)?.query?.pages ?? []), name = (t: string) => t.replace(/^File:/, '')
  const rank = (f: RawFile) => { const i = order.indexOf(name(f.title)); return i < 0 ? 1e6 + (f.index ?? 0) : i }
  return [...files].sort((a, b) => rank(a) - rank(b)).flatMap((f) => {
    const i = f.imageinfo?.[0], meta = (k: string) => textOf(String(i?.extmetadata?.[k]?.value ?? ''))
    if (!i || i.mime !== 'image/jpeg' || i.width < 700 || i.height < 460) return []
    const shape = i.width / i.height, page = web(i.descriptionurl), src = i.thumburl && web(i.thumburl)
    if (shape < 0.7 || shape > 2.6 || !page || !src) return []
    const title = name(f.title).replace(/\.\w+$/, ''), caption = meta('ImageDescription')
    if (NOT_A_VIEW.test(title.replaceAll('_', ' ')) || NOT_A_VIEW.test(caption.slice(0, 80))) return []
    const license = meta('LicenseShortName'), free = /^(cc0|public domain|pd\b|no restrictions)/i.test(license)
    const author = (tidyName(meta('Artist')) || meta('Attribution')).slice(0, 80)
    if (/\b(iss|nasa|esa|copernicus|landsat)\b/i.test(author)) return []
    // No license, or nobody to name where the license asks for it: do not show it.
    if (!OPEN.test(license) || (!author && !free)) return []
    return [{ title, page, src, width: i.thumbwidth ?? i.width, height: i.thumbheight ?? i.height, author: author || 'Unknown author', license, licenseUrl: web(meta('LicenseUrl')), caption: caption ? (caption.length > 140 ? `${caption.slice(0, 137).trimEnd()}...` : caption) : null }]
  })
}
/** Up to eight, without near copies: at most two by one author when there is a choice. */
export function choosePhotos(lists: Photo[][], count = 8): Photo[] {
  const all = lists.flat().filter((p, i, a) => a.findIndex((q) => q.page === p.page) === i), out: Photo[] = []
  for (const cap of [2, count]) for (const p of all) if (out.length < count && !out.includes(p) && out.filter((q) => q.author === p.author).length < cap) out.push(p)
  return out
}

/** Seconds to wait before asking again, or null when it is not worth it. The rules ask for at least five without a header. */
export function retryAfter(status: number, header: string | null, attempt: number, now = Date.now()): number | null {
  if (status !== 429 && status !== 503) return null
  const seconds = header === null || header.trim() === '' ? 5 * 2 ** attempt : /^\d+$/.test(header.trim()) ? Number(header) : (Date.parse(header) - now) / 1000
  return attempt < 2 && Number.isFinite(seconds) && seconds <= 30 ? Math.max(1, Math.ceil(seconds)) : null
}
