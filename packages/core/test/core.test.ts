import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { dayAt, formatHours, formatLat, formatLon, KOPPEN, lineUp, noonRange, type Candidate, chooseNeighbors, type Climate, climateDistance, insideRings, miles, parseCoordinates, polarDays, relatives, subsolarPoint, sunDay, sunPosition, sunTimes, twinAndStranger, wrapLon, yearExtremes } from '../src/index.ts'

const near = (a: number, b: number, tol: number, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`)

describe('sun', () => {
  test('equinoxes and solstices of 2026 fall where almanacs put them', () => {
    near(sunPosition(new Date('2026-03-20T14:46Z')).declination, 0, 0.01, 'March')
    near(sunPosition(new Date('2026-09-23T00:05Z')).declination, 0, 0.01, 'September')
    near(sunPosition(new Date('2026-06-21T08:24Z')).declination, 23.436, 0.005, 'June')
    near(sunPosition(new Date('2026-12-21T20:50Z')).declination, -23.436, 0.005, 'December')
  })
  test('equation of time peaks in early November and dips in mid February', () => {
    near(sunPosition(new Date('2026-11-03T12:00Z')).equationOfTime, 16.4, 0.15)
    near(sunPosition(new Date('2026-02-11T12:00Z')).equationOfTime, -14.2, 0.15)
  })
  test('Gainesville on Dec 22, 2026 matches the approved mockups', () => {
    const s = sunDay(29.65, { year: 2026, month: 12, day: 22 })
    near(s.hours * 60, 10 * 60 + 14, 2, 'minutes of daylight')
    assert.equal(Math.round(s.noonHeight), 37)
    assert.equal(Math.round(yearExtremes(29.65, 2026).longest.noonHeight), 84)
  })
  test('polar day and night at Longyearbyen, 78.22 N', () => {
    assert.equal(sunDay(78.22, { year: 2026, month: 6, day: 21 }).kind, 'sun never sets')
    assert.equal(sunDay(78.22, { year: 2026, month: 12, day: 21 }).kind, 'sun never rises')
    assert.ok(sunDay(78.22, { year: 2026, month: 12, day: 21 }).noonHeight < 0)
    assert.equal(sunTimes(78.22, 15.65, { year: 2026, month: 12, day: 21 }).sunrise, null)
  })
  test('the poles and the equator do not break it', () => {
    for (const lat of [90, -90]) for (const month of [6, 12]) assert.ok([0, 24].includes(sunDay(lat, { year: 2026, month, day: 21 }).hours))
    for (const month of [1, 4, 7, 10]) near(sunDay(0, { year: 2026, month, day: 1 }).hours, 12.12, 0.03)
  })
  test('mirrored latitudes swap seasons', () => {
    const n = yearExtremes(29.65, 2026), s = yearExtremes(-29.65, 2026)
    assert.equal(n.longest.month, 6); assert.equal(s.longest.month, 12)
    near(n.longest.hours, s.longest.hours, 0.02)
  })
  test('sun times agree with day length, anywhere on the line', () => {
    const d = { year: 2026, month: 4, day: 10 }
    for (const lon of [-179, -82.32, 0, 91.1, 179]) {
      const t = sunTimes(29.65, lon, d)
      near((t.sunset!.getTime() - t.sunrise!.getTime()) / 3.6e6, sunDay(29.65, d).hours, 0.03)
    }
  })
  test('the overhead sun is near 0 longitude at noon UTC', () => {
    near(subsolarPoint(new Date('2026-04-15T12:00Z')).lon, 0, 0.3)
    near(Math.abs(subsolarPoint(new Date('2026-04-15T00:00Z')).lon), 180, 0.3)
  })
})

describe('coordinates', () => {
  test('reads the common ways to write them', () => {
    for (const t of ['29.65, -82.32', '29.65 -82.32', '29.65° N, 82.32° W', '29.65N 82.32W', ' 29.65,-82.32 ']) assert.deepEqual(parseCoordinates(t), { lat: 29.65, lon: -82.32 }, t)
    assert.deepEqual(parseCoordinates('18.1 S, 178.4 E'), { lat: -18.1, lon: 178.4 })
  })
  test('leaves names and impossible values alone', () => {
    for (const t of ['', 'Lhasa', '91, 10', '10, 181', '29.65', '-29 S, 10 E', '1000 Islands']) assert.equal(parseCoordinates(t), null, t)
  })
})

describe('globe', () => {
  test('relatives of Gainesville', () => {
    const r = relatives({ lat: 29.65, lon: -82.32 })
    near(r.perioikoi.lon, 97.68, 1e-9); assert.equal(r.antoikoi.lat, -29.65); near(r.antipodes.lon, 97.68, 1e-9)
    near(miles({ lat: 29.65, lon: -82.32 }, r.antipodes), Math.PI * 3958.8, 1)
  })
  test('longitudes wrap', () => { assert.equal(wrapLon(180), -180); assert.equal(wrapLon(190), -170); assert.equal(wrapLon(-541), 179) })
  test('distance across the date line is short', () => near(miles({ lat: 0, lon: 179.5 }, { lat: 0, lon: -179.5 }), 69, 1))
  test('points inside polygons with holes', () => {
    const square = (a: number, b: number): [number, number][] => [[a, a], [b, a], [b, b], [a, b], [a, a]]
    assert.ok(insideRings({ lat: 1, lon: 1 }, [square(0, 10), square(4, 6)]))
    assert.ok(!insideRings({ lat: 5, lon: 5 }, [square(0, 10), square(4, 6)]))
  })
})

const flat = (t: number, r: number): Climate => ({ tempC: Array(12).fill(t), rainMm: Array(12).fill(r) })
const wave = (sign: number): Climate => ({ tempC: Array.from({ length: 12 }, (_, i) => 15 - sign * 10 * Math.cos((i / 12) * 2 * Math.PI)), rainMm: Array(12).fill(50) })
describe('climate', () => {
  test('distance is zero to itself, symmetric, and scaled as documented', () => {
    assert.equal(climateDistance(flat(10, 50), flat(10, 50)), 0)
    assert.equal(climateDistance(flat(10, 50), flat(20, 5)), climateDistance(flat(20, 5), flat(10, 50)))
    near(climateDistance(flat(10, 0), flat(18, 0)), 1, 1e-9); near(climateDistance(flat(10, 0), flat(10, 36)), 1, 1e-9)
  })
  test('flipping seasons lines up opposite hemispheres', () => {
    assert.ok(climateDistance(wave(1), wave(-1)) > 1)
    near(climateDistance(wave(1), wave(-1), true), 0, 1e-9)
  })
  test('twin and stranger skip places without data', () => {
    const r = twinAndStranger(flat(20, 100), [{ n: 'a', climate: null }, { n: 'b', climate: flat(19, 90) }, { n: 'c', climate: flat(-5, 0) }])
    assert.equal(r.twin!.place.n, 'b'); assert.equal(r.stranger!.place.n, 'c')
    assert.deepEqual(twinAndStranger(flat(0, 0), []), { twin: null, stranger: null })
  })
})

describe('neighbor selection', () => {
  const at = (id: number, lon: number, country: string, population = 1e5): Candidate => ({ id, lat: 30, lon, country, population, climate: null })
  const origin = { lat: 30, lon: -82, climate: null }
  test('one crowded country cannot take over', () => {
    const crowd = Array.from({ length: 50 }, (_, i) => at(i, 95 + i * 0.5, 'CN', 9e6))
    const others = Array.from({ length: 14 }, (_, i) => at(100 + i, -170 + i * 24, `C${i}`, 2e4))
    const got = chooseNeighbors(origin, [...crowd, ...others], { halfWidth: 0.5 })
    assert.equal(got.length, 12)
    assert.ok(got.filter((p) => p.country === 'CN').length <= 2)
  })
  test('the cap relaxes when there are too few countries', () => {
    const got = chooseNeighbors(origin, Array.from({ length: 30 }, (_, i) => at(i, i * 5, i % 2 ? 'AA' : 'BB')), { halfWidth: 0.5 })
    assert.equal(got.length, 12)
  })
  test('neighboring suburbs count once, and the origin is left out', () => {
    const got = chooseNeighbors({ ...origin, id: 7 }, [at(7, -82, 'US'), at(1, 31.2, 'EG'), at(2, 31.3, 'EG')], { halfWidth: 0.5 })
    assert.equal(got.length, 1)
  })
  test('order runs east from the origin, over the date line', () => {
    const got = chooseNeighbors(origin, [at(1, -100, 'A'), at(2, 10, 'B'), at(3, 179, 'C'), at(4, -179, 'D')], { halfWidth: 0.5 })
    assert.deepEqual(got.map((p) => p.id), [2, 3, 4, 1])
  })
})

describe('words', () => {
  test('latitudes and longitudes name their hemisphere, except on the line', () => {
    assert.equal(formatLat(29.652), '29.65° N'); assert.equal(formatLat(-29.86), '29.86° S'); assert.equal(formatLat(-0.001), '0.00°')
    assert.equal(formatLon(-82.325), '82.33° W'); assert.equal(formatLon(91.1), '91.10° E')
  })
  test('hours never read "9 h 60 m"', () => { assert.equal(formatHours(10.233), '10 h 14 m'); assert.equal(formatHours(9.9999), '10 h 0 m') })
  test('all 30 climate classes have words', () => assert.equal(Object.keys(KOPPEN).length, 30))
  test('the list leads with the same latitude far away, then the closest', () => {
    const at = (n: string, lat: number, lon: number, population = 1e6) => ({ n, lat, lon, population })
    const got = lineUp({ lat: 29.65, lon: -82.32 }, [at('Houston', 29.76, -95.4), at('Cairo', 30.06, 31.2), at('Lhasa', 29.65, 91.1), at('Shiraz', 29.61, 52.5)], 0.5)
    assert.deepEqual(got.map((p) => p.n), ['Lhasa', 'Shiraz', 'Houston', 'Cairo'])
    assert.deepEqual(lineUp({ lat: 0, lon: 0 }, [], 0.5), [])
    const short = lineUp({ lat: 29.65, lon: -82.32 }, [at('Village', 29.65, 10, 900), at('Lhasa', 29.65, 91.1), at('Cairo', 30.06, 31.2)], 0.5, 2)
    assert.deepEqual(short.map((p) => p.n), ['Lhasa', 'Cairo'], 'a village does not push out Cairo')
  })
  test('the day turns over by local time', () => {
    const now = new Date('2026-12-22T20:00Z')
    assert.equal(dayAt(now, 'Asia/Shanghai', 91).day, 23); assert.equal(dayAt(now, 'America/New_York', -82).day, 22)
    assert.equal(dayAt(now, null, 150).day, 23); assert.equal(dayAt(new Date('2026-01-01T03:00Z'), null, -90).year, 2025)
  })
})
test('the highest noon sun: June in Florida, December in Durban, an equinox on the equator', () => {
  assert.equal(noonRange(29.65, 2026).highest.month, 6); assert.equal(noonRange(-29.86, 2026).highest.month, 12)
  const q = noonRange(-0.23, 2026).highest
  assert.ok([3, 9].includes(q.month)); assert.ok(q.noonHeight > 89.7)
  assert.ok(noonRange(78.22, 2026).lowest.noonHeight < -11)
})
test('about four months of midnight sun in Longyearbyen, none in Gainesville', () => {
  const p = polarDays(78.22, 2026)
  near(p.up, 126, 4, 'days up'); near(p.down, 111, 5, 'days down')
  assert.deepEqual(polarDays(29.65, 2026), { up: 0, down: 0 })
})
