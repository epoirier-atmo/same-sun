// The known answers in PLAN.md section 6, against the real data.
import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'
import { relatives, sunDay, twinAndStranger } from '@same-sun/core'
import { openPlaces, type Place } from '../src/places.ts'

const db = openPlaces()
after(() => db.close())
const near = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`)
const first = (q: string) => { const p = db.search(q).places[0]; assert.ok(p, `nothing found for ${q}`); return p }
const names = (l: Place[]) => l.map((p) => p.name)
const home = first('Gainesville')

describe('Gainesville, Florida', () => {
  test('is the first suggestion, and the others can be told apart', () => {
    assert.equal(home.admin, 'Florida'); near(home.lat, 29.65, 0.01); near(home.lon, -82.32, 0.01)
    const all = db.search('Gainesville').places
    for (const s of ['Georgia', 'Texas']) assert.ok(all.some((p) => p.admin === s), s)
  })
  test('Lhasa is at the same latitude, almost opposite', () => {
    const l = first('Lhasa')
    near(l.lat, 29.65, 0.005); near(l.lon, 91.1, 0.05); near(l.elevationM!, 3650, 60)
  })
  test('about 610 cities share the line, and about 103 the mirror', () => {
    near(db.count(home.lat).cities, 610, 30); near(db.count(home.lat).countries, 15, 2); near(db.count(-home.lat).cities, 103, 8)
  })
  test('the band holds the places the plan lists', () => {
    const band = names(db.band(home.lat, 0.5)), mirror = names(db.band(-home.lat, 0.5))
    for (const n of ['Cairo', 'Giza', 'Chongqing', 'Ningbo', 'Houston', 'San Antonio', 'Shiraz', 'Suez', 'Lhasa']) assert.ok(band.includes(n), n)
    for (const n of ['Durban', 'Porto Alegre', 'Maseru', 'La Serena']) assert.ok(mirror.includes(n), n)
  })
  test('highlights include Lhasa, span the planet, and hold two per country at most', () => {
    const { places, widened } = db.neighbors(home)
    assert.equal(places.length, 12); assert.equal(widened, false); for (const n of ['Lhasa', 'Cairo', 'Shiraz', 'Houston', 'Kuwait City']) assert.ok(names(places).includes(n), `${n} missing from ${names(places)}`)
    const per = Map.groupBy(places, (p) => p.country)
    assert.ok([...per.values()].every((v) => v.length <= 2)); assert.ok(per.size >= 7)
  })
  test('the antipode is in the Indian Ocean', () => assert.match(db.seaAt(relatives(home).antipodes) ?? 'land', /Indian Ocean/))
  test('climate: humid subtropical, near the published normals', () => {
    assert.equal(home.koppen, 'Cfa')
    const f = home.climate!.tempC.map((c) => c * 1.8 + 32)
    near(f[0], 55, 3, 'January'); near(f[6], 81, 3, 'July'); near(home.climate!.rainMm.reduce((a, b) => a + b) / 25.4, 48.3, 6, 'inches of rain')
  })
  test('its climate stranger is nothing like it', () => {
    const { twin, stranger } = twinAndStranger(home.climate!, db.band(home.lat, 0.5).filter((p) => p.id !== home.id))
    assert.ok(twin!.distance < 0.5); assert.ok(stranger!.distance > 1.5)
  })
})

describe('awkward places', () => {
  test('Quito: the mirror line nearly overlaps', () => near(first('Quito').lat, 0, 0.3))
  test('Longyearbyen: found, widened, with polar night', () => {
    const p = first('Longyearbyen'), n = db.neighbors(p)
    assert.equal(sunDay(p.lat, { year: 2026, month: 12, day: 21 }).kind, 'sun never rises'); assert.equal(n.widened, true); assert.ok(n.places.length > 0)
  })
  test('Ushuaia: the sparse band widens and says so', () => {
    const n = db.neighbors(first('Ushuaia'))
    assert.equal(n.widened, true); assert.ok(n.halfWidth > 0.5); assert.ok(n.places.length >= 4)
  })
  test('Suva: near the date line, with neighbors on both sides', () => {
    const p = first('Suva'), { places } = db.neighbors(p)
    assert.equal(p.country, 'FJ'); assert.equal(p.elevationM, null, 'missing elevation stays missing')
    assert.ok(places.some((q) => q.lon < 0) && places.some((q) => q.lon > 0))
  })
  test('Springfield: several states to pick from', () => assert.ok(new Set(db.search('Springfield').places.map((p) => p.admin)).size >= 4))
  test('Lake Baikal: a lake, with its point explained', () => {
    const p = first('Lake Baikal')
    assert.equal(p.kind, 'Lake'); near(p.lat, 53.5, 2.2); near(p.lon, 108, 2.5); assert.ok(p.pointNote)
  })
  test('Machu Picchu: the town below it is found; the ruins come from Wikipedia in Phase 3', () => {
    const p = first('Machu Picchu'); near(p.lat, -13.16, 0.05); near(p.lon, -72.53, 0.05)
  })
})

describe('typing', () => {
  test('unfinished words, accents, old names and state names', () => {
    assert.equal(first('Chongq').name, 'Chongqing'); assert.equal(first('Sao Paulo').country, 'BR'); assert.equal(first('São Paulo').country, 'BR')
    assert.equal(first('Peking').country, 'CN'); assert.equal(first('gainesville tex').admin, 'Texas'); assert.equal(first('Gainesville, FL').admin, 'Florida')
    assert.equal(first('Paris').country, 'FR'); assert.equal(first('Sahara').kind, 'Desert'); assert.equal(first('Bombay').name, 'Mumbai')
    assert.ok(!names(db.search('Sahara').places).includes('Pune'), 'no matches from inside unrelated names')
  })
  test('coordinates and nonsense', () => {
    assert.deepEqual(db.search('29.65, -82.32').point, { lat: 29.65, lon: -82.32 })
    for (const q of ['', '   ', '"', "'; DROP TABLE place", 'zzzzqqq', '* OR *', 'name:']) assert.deepEqual(db.search(q).places.length >= 0, true, q)
  })
  test('fast enough to run on every key press', () => {
    const qs = ['s', 'sa', 'san', 'san f', 'g', 'ga', 'paris', 'new y'], t = performance.now()
    for (const q of qs) db.search(q)
    assert.ok((performance.now() - t) / qs.length < 60, `${((performance.now() - t) / qs.length).toFixed(1)} ms each`)
  })
})
