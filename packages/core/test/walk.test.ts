import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { lineFacts, offset, readRow, seaAlong, stretches, WALK_COLS, WALK_ROWS, walkFile } from '../src/index.ts'

/** Land where `land(lon)` says so, 100 m high, sea 4,000 m deep elsewhere. Row 7 only. */
function ground(land: (lon: number) => boolean, high = (_: number) => 100) {
  const v = new Int16Array(WALK_COLS * WALK_ROWS).fill(-4000)
  for (let i = 0; i < WALK_COLS; i++) { const lon = ((i + 0.5) / WALK_COLS) * 360 - 180; if (land(lon)) v[7 * WALK_COLS + i] = high(lon) + 1 }
  return v.buffer
}
describe('the ground under a line', () => {
  test('files are named by their southern edge', () => assert.deepEqual([29.65, 0, -0.2, -54.8, 90, -90].map(walkFile), ['n29.bin', 'n0.bin', 's1.bin', 's55.bin', 'n89.bin', 's90.bin']))
  const p = readRow(ground((l) => l > 0 && l < 60, (l) => (l > 20 && l < 20.1 ? 5000 : 100)), 29.65)
  test('reads the right row, height and land apart', () => { assert.equal(p.height[0], -4000); assert.equal(p.land[0], 0); assert.equal(p.height[WALK_COLS / 2 + 5], 100); assert.equal(p.land[WALK_COLS / 2 + 5], 1) })
  test('miles to the sea, both ways', () => { const s = seaAlong(p, 20)!; assert.ok(Math.abs(s.west - 1200) < 15 && Math.abs(s.east - 2402) < 15, JSON.stringify(s)) })
  test('at sea it is zero, and without sea or land there is no answer', () => {
    assert.deepEqual(seaAlong(p, -100), { west: 0, east: 0 })
    assert.equal(seaAlong(readRow(ground(() => true), 29.65), 5), null); assert.equal(seaAlong(readRow(ground(() => false), 29.65), 5), null)
  })
  test('a lake is not the sea', () => assert.ok(seaAlong(readRow(ground((l) => l > 0 && l < 60 && !(l > 10 && l < 11)), 29.65), 20)!.west > 1100))
  test('the highest ground and the share of water', () => { const f = lineFacts(p); assert.equal(f.highest!.meters, 5000); assert.ok(Math.abs(f.highest!.lon - 20) < 0.1); assert.ok(Math.abs(f.water - 5 / 6) < 0.001) })
  test('a damaged file is refused', () => assert.throws(() => readRow(new ArrayBuffer(8), 1)))
})
test('stretches join at the date line and across small gaps', () => {
  const at = Array.from({ length: 360 }, () => []) as [number, number, number][][]
  at[180] = [[0, -180, -90], [0, 140, 180], [1, 10, 20], [1, 21, 30]]
  assert.deepEqual(stretches({ names: [['Pacific', 'Sea', 0], ['Sahara', 'Desert', 1]], at }, 0.2), [{ name: 'Pacific', sea: true, rank: 0, west: 140, east: 270 }, { name: 'Sahara', sea: false, rank: 1, west: 10, east: 30 }])
})
test('offsets go the short way', () => assert.deepEqual([offset(170, { lon: -170 }), offset(-170, { lon: 170 })], [20, -20]))
