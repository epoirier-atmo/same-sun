// The known answers in PLAN.md section 6, against the real static files.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, test } from 'node:test'
import { latFile, openAtlas, relatives, shardKey, sunDay, twinAndStranger } from '../src/index.ts'

const folder = new URL('../../../data/build/web/data/', import.meta.url)
const opened: string[] = []
const db = openAtlas(async (name) => { opened.push(name); return JSON.parse(await readFile(new URL(`${name}.json`, folder), 'utf8')) })
await db.warm()
await db.warmAliases()
const near = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`)
const first = async (q: string) => {
  const hit = (await db.search(q)).places[0]
  assert.ok(hit, `nothing found for ${q}`)
  const p = await db.get(hit)
  assert.ok(p, `no record for ${q}`)
  return p
}
const count = async (lat: number) => { const b = await db.band(lat, 0.5); return { cities: b.length, countries: new Set(b.map((p) => p.country)).size } }
const names = (l: { name: string }[]) => l.map((p) => p.name)
const home = await first('Gainesville')

describe('Gainesville, Florida', () => {
  test('is the first suggestion, and the others can be told apart', async () => {
    assert.equal(home.admin, 'Florida'); near(home.lat, 29.65, 0.01); near(home.lon, -82.32, 0.01)
    const all = (await db.search('Gainesville')).places
    for (const s of ['Georgia', 'Texas']) assert.ok(all.some((p) => p.admin === s), s)
  })
  test('Lhasa is at the same latitude, almost opposite', async () => {
    const l = await first('Lhasa')
    near(l.lat, 29.65, 0.005); near(l.lon, 91.1, 0.05); near(l.elevationM!, 3650, 60)
  })
  test('about 610 cities share the line, and about 103 the mirror', async () => {
    near((await count(home.lat)).cities, 610, 30); near((await count(home.lat)).countries, 15, 2); near((await count(-home.lat)).cities, 103, 8)
  })
  test('the band holds the places the plan lists', async () => {
    const band = names(await db.band(home.lat, 0.5)), mirror = names(await db.band(-home.lat, 0.5))
    for (const n of ['Cairo', 'Giza', 'Chongqing', 'Ningbo', 'Houston', 'San Antonio', 'Shiraz', 'Suez', 'Lhasa']) assert.ok(band.includes(n), n)
    for (const n of ['Durban', 'Porto Alegre', 'Maseru', 'La Serena']) assert.ok(mirror.includes(n), n)
  })
  test('highlights include Lhasa, span the planet, and hold two per country at most', async () => {
    const { places, widened } = await db.neighbors(home)
    assert.equal(places.length, 12); assert.equal(widened, false); for (const n of ['Lhasa', 'Cairo', 'Shiraz', 'Houston', 'Kuwait City']) assert.ok(names(places).includes(n), `${n} missing from ${names(places)}`)
    const per = Map.groupBy(places, (p) => p.country)
    assert.ok([...per.values()].every((v) => v.length <= 2)); assert.ok(per.size >= 7)
  })
  test('the antipode is in the Indian Ocean', async () => assert.match(await db.seaAt(relatives(home).antipodes) ?? 'land', /Indian Ocean/))
  test('climate: humid subtropical, near the published normals', async () => {
    assert.equal(home.koppen, 'Cfa')
    const f = home.climate!.tempC.map((c) => c * 1.8 + 32)
    near(f[0], 55, 3, 'January'); near(f[6], 81, 3, 'July'); near(home.climate!.rainMm.reduce((a, b) => a + b) / 25.4, 48.3, 6, 'inches of rain')
  })
  test('its climate stranger is nothing like it', async () => {
    const { twin, stranger } = twinAndStranger(home.climate!, (await db.band(home.lat, 0.5)).filter((p) => p.id !== home.id))
    assert.ok(twin!.distance < 0.5); assert.ok(stranger!.distance > 1.5)
  })
})

describe('awkward places', () => {
  test('Quito: the mirror line nearly overlaps', async () => near((await first('Quito')).lat, 0, 0.3))
  test('Longyearbyen: found, widened, with polar night', async () => {
    const p = await first('Longyearbyen'), n = await db.neighbors(p)
    assert.equal(sunDay(p.lat, { year: 2026, month: 12, day: 21 }).kind, 'sun never rises'); assert.equal(n.widened, true); assert.ok(n.places.length > 0)
  })
  test('Ushuaia: the sparse band widens and says so', async () => {
    const n = await db.neighbors(await first('Ushuaia'))
    assert.equal(n.widened, true); assert.ok(n.halfWidth > 0.5); assert.ok(n.places.length >= 4)
  })
  test('Suva: near the date line, with neighbors on both sides', async () => {
    const p = await first('Suva'), { places } = await db.neighbors(p)
    assert.equal(p.country, 'FJ'); assert.equal(p.elevationM, null, 'missing elevation stays missing')
    assert.ok(places.some((q) => q.lon < 0) && places.some((q) => q.lon > 0))
  })
  test('Springfield: several states to pick from', async () => assert.ok(new Set((await db.search('Springfield')).places.map((p) => p.admin)).size >= 4))
  test('Lake Baikal: a lake, with its point explained', async () => {
    const p = await first('Lake Baikal')
    assert.equal(p.kind, 'Lake'); near(p.lat, 53.5, 2.2); near(p.lon, 108, 2.5); assert.ok(p.pointNote)
  })
  test('Machu Picchu: the town below it is found; the ruins come from Wikipedia in Phase 3', async () => {
    const p = await first('Machu Picchu'); near(p.lat, -13.16, 0.05); near(p.lon, -72.53, 0.05)
  })
})

describe('typing', () => {
  test('unfinished words, accents, old names and state names', async () => {
    assert.equal((await first('Chongq')).name, 'Chongqing'); assert.equal((await first('Sao Paulo')).country, 'BR'); assert.equal((await first('São Paulo')).country, 'BR')
    assert.equal((await first('Peking')).country, 'CN'); assert.equal((await first('gainesville tex')).admin, 'Texas'); assert.equal((await first('Gainesville, FL')).admin, 'Florida')
    assert.equal((await first('Paris')).country, 'FR'); assert.equal((await first('Sahara')).kind, 'Desert'); assert.equal((await first('Bombay')).name, 'Mumbai')
    assert.ok(!names((await db.search('Sahara')).places).includes('Pune'), 'no matches from inside unrelated names')
  })
  test('coordinates and nonsense', async () => {
    assert.deepEqual((await db.search('29.65, -82.32')).point, { lat: 29.65, lon: -82.32 })
    for (const q of ['', '   ', '"', "'; DROP TABLE place", 'zzzzqqq', '* OR *', 'name:']) assert.deepEqual((await db.search(q)).places.length >= 0, true, q)
  })
  test('fast enough to run on every key press', async () => {
    const qs = ['s', 'sa', 'san', 'san f', 'g', 'ga', 'paris', 'new y'], t = performance.now()
    for (const q of qs) await db.search(q)
    assert.ok((performance.now() - t) / qs.length < 60, `${((performance.now() - t) / qs.length).toFixed(1)} ms each`)
  })
})

describe('static files', () => {
  test('a band opens only the files it touches', async () => {
    const from = opened.length
    await db.band(-33.4, 0.5)
    assert.deepEqual(opened.slice(from).sort(), ['lat/-33', 'lat/-34'])
  })
  test('small towns are found, and lead to their record', async () => {
    const { places } = await db.search('Cedar Key'), p = await db.get(places[0])
    assert.equal(p!.admin, 'Florida'); assert.ok(p!.population < 5000); assert.ok(p!.climate)
  })
  test('poles and the date line have a file', () => {
    assert.equal(latFile(90), '89'); assert.equal(latFile(-90), '-90'); assert.equal(latFile(-0.2), '-1'); assert.equal(latFile(10, 180), '10s3')
  })
  test('file names stay plain for any alphabet', () => {
    const split = new Set(['sa'])
    assert.equal(shardKey('san', split), 'san'); assert.equal(shardKey('sa', split), 'sa_'); assert.equal(shardKey('kiev', split), 'ki')
    assert.match(shardKey('東京', split), /^[a-z0-9_-]+$/)
  })
  test('a dropped connection can be tried again', async () => {
    let down = true
    const flaky = openAtlas(async (name) => { if (down) throw new Error('offline'); return JSON.parse(await readFile(new URL(`${name}.json`, folder), 'utf8')) })
    await assert.rejects(flaky.search('Lhasa')); down = false
    assert.equal((await flaky.search('Lhasa')).places[0].name, 'Lhasa')
  })
  test('without small-town files, well-known places still answer', async () => {
    const partial = openAtlas(async (name) => { if (name.startsWith('names/')) throw new Error('offline'); return JSON.parse(await readFile(new URL(`${name}.json`, folder), 'utf8')) })
    assert.equal((await partial.search('Gainesville')).places[0].admin, 'Florida')
  })
})
