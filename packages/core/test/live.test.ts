// Hand-written answers in the shape the APIs return. No real data is stored here.
import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { articleUrl, choosePhotos, mergeLandmarks, type Photo, pickArticle, type PlaceName, readArticleImages, readLandmarks, readPhotos, readWeather, retryAfter, textOf, tidyText, weatherUrl, weatherWords, WIKI_ID, photoOrder, readSights, sightRadius } from '../src/index.ts'

const town = (name: string, lat: number, lon: number, more: Partial<PlaceName> = {}): PlaceName => ({ id: 1, name, kind: 'Town', country: 'US', countryName: 'United States', admin: 'Florida', lat, lon, ...more })
const page = (title: string, lat: number | null, lon = 0, more = {}) => ({ pageid: 5, title, extract: `${title} is a place.`, canonicalurl: 'https://en.wikipedia.org/wiki/X', ...(lat !== null && { coordinates: [{ lat, lon }] }), ...more })
const answer = (...pages: object[]) => ({ query: { pages } })

describe('articles', () => {
  const home = town('Gainesville', 29.65, -82.32)
  test('asks with the state and country, and identifies itself without an email', () => {
    const u = new URL(articleUrl(home))
    assert.equal(u.searchParams.get('titles'), 'Gainesville, Florida|Gainesville, United States|Gainesville'); assert.equal(u.searchParams.get('origin'), '*')
    assert.equal(new URL(articleUrl({ ...home, id: WIKI_ID + 77 })).searchParams.get('pageids'), '77')
  })
  test('takes the article at the right spot, never a namesake or a list', () => {
    const j = answer(page('Gainesville', null, 0, { pageprops: { disambiguation: '' } }), page('Gainesville, Georgia', 34.3, -83.8), page('Gainesville, Florida', 29.652, -82.325))
    assert.equal(pickArticle(home, j)!.title, 'Gainesville, Florida')
    assert.equal(pickArticle(home, answer(page('Gainesville, Georgia', 34.3, -83.8))), null)
    assert.equal(pickArticle(home, answer(page('Gainesville', null))), null, 'no coordinates, no match')
  })
  test('the other Puyang is not accepted', () => assert.equal(pickArticle(town('Puyang', 29.457, 119.889, { country: 'CN' }), answer(page('Puyang', 35.76, 115.03))), null))
  test('a desert may be described from another corner of it', () => {
    const sahara = town('Sahara', 20.4, 24.6, { kind: 'Desert', country: '' })
    assert.ok(pickArticle(sahara, answer(page('Sahara', 23, 13))))
  })
  test('search results must carry the same name', () => {
    assert.equal(pickArticle(home, answer(page('University of Florida', 29.65, -82.34)), true), null)
    assert.ok(pickArticle(home, answer(page('Gainesville (city)', 29.65, -82.34)), true))
  })
  test('broken answers give nothing', () => { for (const j of [null, {}, { error: {} }, answer({ title: 'X', missing: true })]) assert.equal(pickArticle(home, j), null) })
  test('leftovers of pronunciations are removed, real asides stay', () => {
    assert.equal(tidyText('Suva (Fijian: [ˈsuβa]  SOO-vuh) is a city.'), 'Suva is a city.')
    assert.equal(tidyText('The Sahara (, ) is a desert of 9,200,000 square kilometres (3,600,000 sq mi).'), 'The Sahara is a desert of 9,200,000 square kilometres (3,600,000 sq mi).')
  })
})

describe('landmarks', () => {
  const marks = readLandmarks(answer({ pageid: 2, title: 'Machu Picchu', index: 1, description: 'Inca citadel in Peru', coordinates: [{ lat: -13.163, lon: -72.545 }] }, { pageid: 3, title: 'Machu Picchu (book)', index: 2 }))
  const below = town('Machupicchu', -13.155, -72.525, { country: 'PE' })
  test('only things with a position count', () => assert.deepEqual(marks.map((m) => m.name), ['Machu Picchu']))
  test('an exact name goes first', () => assert.deepEqual(mergeLandmarks('machu picchu', [below], marks).map((p) => p.name), ['Machu Picchu', 'Machupicchu']))
  test('a city already listed is not repeated', () => {
    const paris = town('Paris', 48.853, 2.349, { country: 'FR' }), again = { ...marks[0], id: WIKI_ID + 9, name: 'Paris', lat: 48.857, lon: 2.352 }
    assert.deepEqual(mergeLandmarks('Paris', [paris], [again]), [paris])
  })
  test('never more than the limit', () => assert.equal(mergeLandmarks('m', Array.from({ length: 8 }, (_, i) => town(`M${i}`, i, i)), marks).length, 8))
})

describe('photos', () => {
  const file = (title: string, meta: Record<string, string> = {}, more = {}) => ({
    title: `File:${title}`, imageinfo: [{ width: 2000, height: 1300, mime: 'image/jpeg', thumburl: 'https://thumb.wikimedia.org/a.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/' + encodeURIComponent(title), ...more,
      extmetadata: Object.fromEntries(Object.entries({ Artist: '<a href="//x">Ana &amp; Li</a>', LicenseShortName: 'CC BY-SA 4.0', LicenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0', ...meta }).map(([k, value]) => [k, { value }])) }],
  })
  const kept = (...f: object[]) => readPhotos(answer(...f)).map((p) => p.title)
  test('credit is complete and plain text', () => {
    const [p] = readPhotos(answer(file('Lake.jpg')))
    assert.equal(p.author, 'Ana & Li'); assert.equal(p.license, 'CC BY-SA 4.0'); assert.match(p.licenseUrl!, /by-sa/); assert.match(p.page, /commons/)
  })
  test('names lose wiki prefixes and remarks', () => {
    assert.equal(readPhotos(answer(file('F.jpg', { Artist: 'en:User:Amir (original: I created this work entirely by myself.)' })))[0].author, 'Amir')
    assert.equal(readPhotos(answer(file('G.jpg', { Artist: 'Luca Galuzzi (Lucag)' })))[0].author, 'Luca Galuzzi (Lucag)')
  })
  test('no photo without a license, or without a name the license asks for', () => {
    assert.deepEqual(kept(file('A.jpg', { LicenseShortName: '' }), file('B.jpg', { LicenseShortName: 'Fair use' }), file('C.jpg', { Artist: '' })), [])
    assert.equal(readPhotos(answer(file('D.jpg', { Artist: '', LicenseShortName: 'Public domain' })))[0].author, 'Unknown author')
  })
  test('maps, flags, satellites, tiny files and strips are left out', () => {
    assert.deepEqual(kept(file('Map of Lhasa.jpg'), file('Flag of Fiji.jpg'), file('Sahara_real_color.jpg'), file('Tiny.jpg', {}, { width: 400, height: 300 }), file('Strip.jpg', {}, { width: 9000, height: 900 }), file('Mapo Bridge.jpg'), file('Flagstaff street.jpg')), ['Mapo Bridge', 'Flagstaff street'])
  })
  test('views from orbit and old maps are left out', () => assert.deepEqual(kept(file('Circles in Thin Ice.jpg', { Artist: 'Image provided by the ISS Crew' }), file('Archives nationales - Louisiane - 1724.jpg'), file('Missouri river.jpg', { Artist: 'Vanessa' })), ['Missouri river']))
  test('links that are not web links are dropped', () => assert.equal(readPhotos(answer(file('E.jpg', { LicenseUrl: 'javascript:alert(1)' })))[0].licenseUrl, null))
  test('order follows the article, lead image first', () => {
    const order = readArticleImages({ parse: { images: ['B.jpg', 'icon.svg', 'A_1.JPG'] } }, 'Lead_photo.jpg')
    assert.deepEqual(order, ['Lead photo.jpg', 'B.jpg', 'A 1.JPG'])
    assert.deepEqual(readPhotos(answer(file('B.jpg'), file('Lead photo.jpg')), order).map((p) => p.title), ['Lead photo', 'B'])
  })
  test('hidden and styled markup leaves no trace', () => assert.equal(textOf('<div>Unknown author<span style="display: none;">Unknown author</span></div>&nbsp;&#39;x&#39;'), "Unknown author 'x'"))
  test('one author does not fill the page when others are there', () => {
    const p = (author: string, n: number): Photo => ({ title: '', page: `${author}${n}`, src: '', width: 1, height: 1, author, license: '', licenseUrl: null, caption: null })
    const got = choosePhotos([[p('a', 1), p('a', 2), p('a', 3), p('b', 1)], [p('c', 1), p('a', 1)]], 4)
    assert.deepEqual(got.map((x) => x.page), ['a1', 'a2', 'b1', 'c1'])
    assert.equal(choosePhotos([[p('a', 1), p('a', 2), p('a', 3)]], 8).length, 3)
  })
})

describe('weather', () => {
  const good = { timezone: 'America/Lima', elevation: 2436, current: { temperature_2m: 22.7, apparent_temperature: 24, weather_code: 80, wind_speed_10m: 6, is_day: 1 }, daily: { time: ['2026-12-22', '2026-12-23'], weather_code: [95, null], temperature_2m_max: [24, 25], temperature_2m_min: [13, 12], precipitation_probability_max: [null, 80] } }
  test('reads what is there and skips days with gaps', () => {
    const w = readWeather(good)!
    assert.equal(w.days.length, 1); assert.equal(w.days[0].rainChance, null); assert.equal(w.elevationM, 2436); assert.equal(weatherWords(w.now.code), 'showers')
  })
  test('refuses incomplete answers', () => { for (const j of [null, {}, { error: true }, { ...good, current: { ...good.current, temperature_2m: null } }]) assert.equal(readWeather(j), null) })
  test('unknown codes are called unknown', () => assert.equal(weatherWords(42), 'conditions unknown'))
  test('the request carries nothing but the position', () => assert.match(weatherUrl({ lat: -13.1631, lon: -72.545 }), /latitude=-13\.163&longitude=-72\.545&timezone=auto/))
})
test('waiting follows the server, and gives up politely', () => {
  assert.equal(retryAfter(429, '7', 0), 7); assert.equal(retryAfter(503, null, 0), 5); assert.equal(retryAfter(503, null, 1), 10)
  assert.equal(retryAfter(429, '600', 0), null); assert.equal(retryAfter(404, '1', 0), null); assert.equal(retryAfter(429, '1', 2), null)
  assert.equal(retryAfter(429, new Date(20_000).toUTCString(), 0, 10_000), 10)
})

describe('sights', () => {
  const hit = (title: string, description: string, pageimage: string | undefined, index: number) => ({ title, description, pageimage, index })
  const json = { query: { pages: [
    hit('Devil’s Millhopper', 'State park in Florida', 'Sink_hole.jpg', 3), hit('Ben Hill Griffin Stadium', 'American college football stadium', 'Stadium.jpg', 1),
    hit('2022 Shah Cheragh attack', '2022 mass shooting at a shrine', 'Attack.jpg', 0), hit('Drapchi Prison', 'Prison building', 'Prison.jpg', 4), hit('Tirpitz', 'Battleship memorial', 'Ship.jpg', 5),
    hit('Gainesville Airport', 'Airport in Florida', 'Air.jpg', 6), hit('Museum', 'Art museum', undefined, 7), hit('Harn', 'Art museum', 'Logo.svg', 8)] } }
  test('things to look at, most read first, without crimes, wars or logos', () => assert.deepEqual(readSights(json), ['Stadium.jpg', 'Sink hole.jpg']))
  test('broken answers give nothing', () => { for (const j of [null, {}, { error: 1 }]) assert.deepEqual(readSights(j), []) })
  test('lead photo first, then sights, then the article', () => assert.deepEqual(photoOrder(['A b.jpg', 'C.jpg'], ['S.jpg', 'C.jpg'], 'A_b.jpg'), ['A b.jpg', 'S.jpg', 'C.jpg']))
  test('only towns have sights around them', () => {
    const p = { id: 5, name: 'X', kind: 'City', country: 'US', countryName: null, admin: null, lat: 1, lon: 2 }
    assert.deepEqual([sightRadius({ ...p, population: 2e5 }), sightRadius({ ...p, population: 900 }), sightRadius({ ...p, country: '' }), sightRadius({ ...p, id: WIKI_ID + 1 })], [12, 4, 0, 0])
  })
})
