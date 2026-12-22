import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { contrast, type Described, farFrom, farMatches, type Format, listWords, longHours, placedFrom, roundish, todayWords, whyWords, yearWords } from '../src/index.ts'

const f: Format = { temp: (c) => `${Math.round(c)}°`, gap: (c) => `${Math.round(Math.abs(c))}°`, rain: (r) => `${Math.round(r)} mm`, height: (m) => `${Math.round(m)} m`, distance: (d) => `${Math.round(d)} miles` }
const year = (mean: number, swing: number, rain: number[] | number) => ({ tempC: Array.from({ length: 12 }, (_, m) => mean - (swing / 2) * Math.cos((m * Math.PI) / 6)), rainMm: Array.isArray(rain) ? rain : Array(12).fill(rain) })
const at = (name: string, lat: number, lon: number, elevationM: number | null, climate: Described['climate']): Described => ({ name, lat, lon, elevationM, climate })
const low = at('Lowtown', 29.65, -82, 50, year(20, 14, 100)), high = at('Hightown', 29.65, 91, 3650, year(8, 17, 35))

describe('headlines', () => {
  test('height wins when it is large', () => assert.deepEqual(contrast(low, high), { kind: 'height', meters: 3600 }))
  test('then warmth, then rain, then likeness', () => {
    assert.equal(contrast(low, at('B', 29, 0, 60, year(29, 14, 100))).kind, 'warmth')
    const rain = contrast(low, at('B', 29, 0, 60, year(20, 14, 20)))
    assert.ok(rain.kind === 'rain' && rain.times === 5 && rain.wetter === 'a')
    assert.equal(contrast(low, at('B', 29, 0, 60, year(20, 14, 95))).kind, 'alike')
  })
  test('without climate data only distance is claimed', () => assert.equal(contrast(low, at('B', 29, 0, null, null)).kind, 'distance'))
  test('rounding says its direction', () => {
    assert.deepEqual(roundish(11807), { word: 'Nearly', value: 12000 }); assert.deepEqual(roundish(3280), { word: 'Nearly', value: 3500 }); assert.deepEqual(roundish(12100), { word: 'Over', value: 12000 }); assert.equal(roundish(400).word, 'Exactly')
  })
})
describe('where', () => {
  test('same line', () => assert.match(placedFrom(high, low, f), /^\d+ miles from Lowtown, on almost exactly the same line\.$/))
  test('north or south of it', () => assert.match(placedFrom({ lat: 30.15, lon: 0 }, low, f), /35 miles north of its line/))
  test('mirrored line', () => { assert.match(placedFrom({ lat: -29.66, lon: 0 }, low, f), /across the equator, on almost exactly the mirrored line/); assert.match(placedFrom({ lat: -28.65, lon: 0 }, low, f), /69 miles from the mirrored line/) })
})
describe('a year in words', () => {
  test('swing and even rain', () => { const w = yearWords(low.climate!, f); assert.match(w[0], /July is the warmest month, averaging 27°\. January is the coldest at 13°, a swing of 14°/); assert.match(w[1], /1200 mm .* spread evenly/); assert.equal(w.length, 2) })
  test('a rainy season that crosses the new year', () => assert.match(yearWords(year(20, 10, [200, 50, 0, 0, 0, 0, 0, 0, 0, 0, 50, 200]), f)[1], /80%|90%.* from (November to January|December to February)/))
  test('a flat year and a rainless one', () => { assert.match(yearWords(year(26, 1, 200), f)[0], /hardly changes/); assert.match(yearWords(year(25, 9, 0), f)[1], /Almost no rain/) })
  test('dry months are counted', () => assert.equal(yearWords(year(20, 10, 10), f).at(-1), 'No month gets more than 25 mm.'))
})
describe('why they differ', () => {
  test('height', () => { const w = whyWords(low, high, f); assert.match(w, /12° cooler than Lowtown, with 420 mm of rain against 1200 mm/); assert.match(w, /3600 m higher, and height alone would usually make it about 23° cooler/) })
  test('height is ruled out when equal', () => assert.match(whyWords(low, at('B', 29, 0, 90, year(26, 26, 100)), f), /height does not explain.*sharper/))
  test('no data, no explanation', () => assert.equal(whyWords(low, at('B', 29, 0, 90, null), f), ''))
})
describe('today', () => {
  const s = (hours: number, noonHeight: number, kind = 'normal') => ({ hours, noonHeight, kind })
  test('shared', () => assert.equal(todayWords({ name: 'A', sun: s(10.234, 37) }, { name: 'B', sun: s(10.24, 37.2) }), 'Today both get 10 hours 14 minutes of daylight, and a noon sun 37° high.'))
  test('different, and polar', () => {
    assert.equal(todayWords({ name: 'A', sun: s(10, 37) }, { name: 'B', sun: s(14, 80) }), 'Today A gets 10 hours of daylight, and B gets 14 hours.')
    assert.equal(todayWords({ name: 'A', sun: s(0, -5, 'sun never rises') }, { name: 'B', sun: s(0, -5, 'sun never rises') }), 'Today the sun never rises in either place.')
  })
})
test('hours in a sentence', () => assert.deepEqual([10.234, 10, 1 + 1 / 60, 0.5].map(longHours), ['10 hours 14 minutes', '10 hours', '1 hour 1 minute', '30 minutes']))
test('lists', () => { assert.equal(listWords(['a', 'b', 'c']), 'a, b and c'); assert.equal(listWords(['a']), 'a'); assert.equal(listWords([]), '') })
test('a stranger has to be stranger than the twin', () => {
  const near = { lat: 29.6, lon: -83, climate: low.climate }, twin = { lat: 29.6, lon: 0, climate: year(20, 14, 95) }, same = { lat: 29.6, lon: 5, climate: year(20.5, 14, 95) }
  assert.deepEqual(farMatches(low, low.climate!, [near, twin, same]), { twin, stranger: null })
  assert.deepEqual(farMatches(low, low.climate!, [near, twin, high]), { twin, stranger: high })
  assert.deepEqual(farMatches(low, low.climate!, [near]), { twin: null, stranger: null })
})
test('the neighborhood does not count as far', () => assert.deepEqual(farFrom(low, [{ lat: 29.7, lon: -83 }, { lat: 29.7, lon: 91 }]).length, 1))
describe('why, with the sea', () => {
  const s = (west: number, east: number) => ({ west, east })
  test('one inland, one on the coast', () => assert.match(whyWords(low, high, f, { a: s(900, 70), b: s(2400, 1840) }), /Hightown is 1840 miles from the sea, to its east, and Lowtown is 70 miles from the sea, to its east\. The sea keeps winters mild/))
  test('opposite coasts', () => assert.match(whyWords(low, at('B', 29, 0, 60, year(20, 14, 100)), f, { a: s(900, 40), b: s(20, 2000) }), /opposite sides of a continent: Lowtown has it to the east, B to the west/))
  test('no ground data, nothing said about the sea', () => assert.doesNotMatch(whyWords(low, high, f), /the sea,/))
  test('desert belt and summer rain', () => { const w = whyWords(low, at('B', 25, 0, 60, year(20, 14, [0, 0, 0, 0, 5, 80, 90, 90, 60, 5, 0, 0])), f); assert.match(w, /98% of the rain in B falls in the four summer months|97% of the rain/); assert.match(whyWords(low, at('D', 25, 0, 60, year(25, 14, 2)), f), /D lies in the desert belt/) })
})
