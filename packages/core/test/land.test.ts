import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contourStep, edgeDistance, fitBoxes, fromMap, levelOf, levelScale, lineFromPlace, mapMiles, mapName, readTile, scaleBar, spread, steeper, terrarium, tilesFor, tileZoom, toHalf, toMap } from '../src/index.ts'

test('map positions go there and back', () => {
  for (const p of [{ lat: 0, lon: 0 }, { lat: 29.65, lon: -82.32 }, { lat: -54.8, lon: 179.9 }]) { const q = fromMap(toMap(p)); assert.ok(Math.abs(q.lat - p.lat) < 1e-9 && Math.abs(q.lon - p.lon) < 1e-9) }
  assert.deepEqual(toMap({ lat: 0, lon: 0 }), { x: 0.5, y: 0.5 })
  assert.ok(Math.abs(mapMiles(0.5) - 24901) < 2)
  assert.ok(Math.abs(mapMiles(toMap({ lat: 60, lon: 0 }).y) - 24901 / 2) < 5)
})
test('tiles cover a view, wrap around the date line and stop at the poles', () => {
  assert.deepEqual(tilesFor({ x0: 0.3, y0: 0.3, x1: 0.6, y1: 0.4 }, 2).map((t) => [t.x, t.y]), [[1, 1], [2, 1]])
  assert.deepEqual(tilesFor({ x0: -0.1, y0: 0, x1: 0.1, y1: 0.2 }, 2).map((t) => [t.x, t.col]), [[-1, 3], [0, 0]])
  assert.deepEqual(tilesFor({ x0: 0, y0: -0.4, x1: 0.2, y1: 0.2 }, 2).map((t) => t.y), [0])
  assert.equal(tilesFor({ x0: 0.25, y0: 0.25, x1: 0.5, y1: 0.5 }, 2).length, 1) // an edge is not another tile
  assert.equal(tileZoom(1 / (256 * 2 ** 11), 256, 14), 11)
  assert.equal(tileZoom(1e-12, 256, 14), 14)
})
test('levels are half steps', () => { for (const l of [40, 41, 42]) assert.equal(levelOf(levelScale(l)), l); assert.equal(levelOf(levelScale(41) * 1.1), 41) })
test('heights', () => {
  assert.equal(terrarium(128, 0, 0), 0); assert.equal(terrarium(142, 66, 128), 3650.5)
  assert.ok(Math.abs(contourStep(36, false) * 3.28084 - 20) < 1e-6); assert.equal(contourStep(36, true), 5)
  assert.ok(Math.abs(contourStep(1691, false) * 3.28084 - 1000) < 1e-6)
  assert.equal(steeper(10), 14); assert.equal(steeper(3000), 1.1); assert.ok(steeper(200) > 4)
  assert.equal(spread([]), null); assert.deepEqual(spread([5]), { low: 5, top: 5 })
  const s = spread(Array.from({ length: 101 }, (_, i) => i))!; assert.deepEqual(s, { low: 3, top: 97 })
})
test('distance to the edge of a shape', () => {
  const w = 40, h = 30, c = new Uint8Array(w * h)
  for (let y = 10; y < 20; y++) for (let x = 10; x < 30; x++) c[y * w + x] = 255
  const d = edgeDistance(c, w, h)
  assert.equal(d[15 * w + 10], 0.5); assert.equal(d[15 * w + 9], -0.5); assert.equal(d[14 * w + 14], 4.5)
  assert.ok(d[15 * w + 0] < -9 && d[15 * w + 0] > -10.6)
  assert.ok(edgeDistance(new Uint8Array(100), 10, 10).every((v) => v < -1000))
})
test('half floats', () => { assert.equal(toHalf(1), 0x3c00); assert.equal(toHalf(-2), 0xc000); assert.equal(toHalf(0), 0); assert.equal(toHalf(1e9), 0x7bff); assert.equal(toHalf(0.5), 0x3800) })

test('names on the map', () => {
  assert.deepEqual(mapName('place', { class: 'city', name: 'Gainesville', rank: 7 }), { text: 'Gainesville', kind: 'town', rank: 7 })
  assert.equal(mapName('place', { class: 'village', name: '加贝拉' }), null)
  assert.equal(mapName('place', { class: 'village', name: '拉萨', 'name:en': 'Lhasa' })!.text, 'Lhasa')
  assert.equal(mapName('place', { class: 'country', name: 'Nepal' }), null)
  assert.equal(mapName('waterway', { class: 'stream', name: 'Hogtown Creek' }), null)
  assert.deepEqual(mapName('mountain_peak', { class: 'peak', name: 'Ilaló', ele: 3169 }), { text: 'Ilaló', kind: 'peak', rank: 225, height: 3169 })
  assert.ok(mapName('water_name', { class: 'lake', name: 'Newnans Lake' })!.rank < mapName('place', { class: 'hamlet', name: 'Rex' })!.rank)
  assert.equal(mapName('place', { class: 'town' }), null)
  assert.equal(mapName('water_name', { class: 'lake', name: 'Orange Lake (Alachua County, Florida)' })!.text, 'Orange Lake')
})
test('labels give way to each other', () => {
  const room: [number, number, number, number] = [0, 0, 200, 100]
  assert.deepEqual(fitBoxes([[[10, 10, 60, 30]], [[50, 20, 90, 40]], [[100, 10, 150, 30]], [[180, 10, 220, 30]], []], room), [0, -1, 0, -1, -1])
  assert.deepEqual(fitBoxes([[[10, 10, 60, 30], [10, 50, 60, 70]]], room, [[0, 0, 30, 30]]), [1])
  assert.deepEqual(fitBoxes([[[10, 10, 60, 30]], [[100, 10, 150, 30]]], room, [[0, 0, 30, 30]], 1), [-1, 0])
})
test('scale bar and the line in words', () => {
  assert.deepEqual(scaleBar(0.025, 300, false), { text: '5 miles', pixels: 200 })
  assert.equal(scaleBar(0.01, 150, false).text, '1 mile'); assert.equal(scaleBar(0.025, 300, true).text, '10 km')
  const far = (m: number) => `${m} miles`
  assert.equal(lineFromPlace(29.65, 29.652, far), 'runs right through it')
  assert.equal(lineFromPlace(29.65, 29.61, far), 'passes 3 miles to the north'); assert.equal(lineFromPlace(29.65, 29.667, far), 'passes about a mile to the south')
})

// ---- a tile written by hand ----
const varint = (n: number): number[] => (n < 128 ? [n] : [(n % 128) + 128, ...varint(Math.floor(n / 128))])
const field = (f: number, bytes: number[]) => [...varint(f * 8 + 2), ...varint(bytes.length), ...bytes], num = (f: number, n: number) => [...varint(f * 8), ...varint(n)]
const str = (s: string) => [...new TextEncoder().encode(s)], zz = (n: number) => (n < 0 ? -2 * n - 1 : 2 * n)
test('vector tiles', () => {
  const lake = [...field(2, [0, 0, 1, 1].flatMap(varint)), ...num(3, 3), ...field(4, [9, zz(10), zz(20), (2 << 3) + 2, zz(300), zz(0), zz(0), zz(-5), 15].flatMap(varint))]
  const layer = [...num(15, 2), ...field(1, str('water')), ...field(2, lake), ...field(3, str('class')), ...field(3, str('deep')), ...field(4, field(1, str('lake'))), ...field(4, num(7, 1)), ...num(5, 4096)]
  const other = [...field(1, str('building')), ...field(2, lake)]
  const t = readTile(Uint8Array.from([...field(3, layer), ...field(3, other)]), ['water'])
  assert.deepEqual(t, { water: { extent: 4096, features: [{ type: 3, props: { class: 'lake', deep: true }, parts: [[10, 20, 310, 20, 310, 15]] }] } })
  assert.throws(() => readTile(Uint8Array.from([26, 200, 1, 3]), ['water']))
  assert.deepEqual(readTile(new Uint8Array(), ['water']), {})
})
