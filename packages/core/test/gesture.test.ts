import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { Gesture } from '../src/index.ts'

describe('fingers on the globe', () => {
  test('one finger drags', () => { const g = new Gesture(); g.down(1, 100, 100, 0); assert.deepEqual(g.move(1, 110, 95, 16), { dx: 10, dy: -5, scale: 1 }) })
  test('a second finger far away does not make it jump', () => {
    const g = new Gesture(); g.down(1, 100, 100, 0); g.down(2, 300, 100, 5)
    assert.deepEqual(g.move(1, 100, 100, 16), { dx: 0, dy: 0, scale: 1 }); assert.deepEqual(g.move(2, 300, 100, 17), { dx: 0, dy: 0, scale: 1 })
  })
  test('the middle of a pinch is between the fingers', () => {
    const g = new Gesture(); assert.deepEqual(g.middle, { x: 0, y: 0 }); g.down(1, 100, 100, 0); g.down(2, 300, 200, 5); assert.deepEqual(g.middle, { x: 200, y: 150 })
  })
  test('spreading two fingers zooms and stays put', () => {
    const g = new Gesture(); g.down(1, 150, 100, 0); g.down(2, 250, 100, 1)
    let x = 0, scale = 1
    for (const [id, to] of [[1, 100], [2, 300]]) { const m = g.move(id, to, 100, 20); x += m.dx; scale *= m.scale }
    assert.equal(x, 0); assert.ok(Math.abs(scale - 2) < 1e-9)
    assert.deepEqual(g.up(1, 25), { vx: 0, vy: 0 })
    assert.deepEqual(g.move(2, 310, 100, 40), { dx: 10, dy: 0, scale: 1 }) // the finger that stays goes on dragging
    assert.deepEqual(g.up(2, 41), { vx: 0, vy: 0 }) // no push after a pinch
  })
  test('a flick pushes, a pause does not', () => {
    const flick = () => { const g = new Gesture(); g.down(1, 0, 0, 0); for (let i = 1; i <= 5; i++) g.move(1, i * 10, 0, i * 10); return g }
    assert.deepEqual(flick().up(1, 55), { vx: 1000, vy: 0 }); assert.deepEqual(flick().up(1, 400), { vx: 0, vy: 0 })
  })
  test('events at the same moment do not make an endless speed', () => { const g = new Gesture(); g.down(1, 0, 0, 0); g.move(1, 80, 0, 0); assert.deepEqual(g.up(1, 0), { vx: 0, vy: 0 }) })
  test('unknown fingers, a third finger and a cancel do nothing', () => {
    const g = new Gesture(); assert.equal(g.move(9, 5, 5, 0).dx, 0)
    g.down(1, 0, 0, 0); g.down(2, 100, 0, 0); g.down(3, 200, 0, 0); assert.equal(g.move(3, 900, 0, 9).dx, 0)
    g.cancel(); assert.equal(g.held, false); assert.deepEqual(g.up(1, 9), { vx: 0, vy: 0 })
  })
})
