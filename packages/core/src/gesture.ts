// Turns fingers on the globe into dragging, pinching and a gentle push. In pixels.
interface Finger { x: number; y: number }
export interface Moved { dx: number; dy: number; /** 1 means no change in size. */ scale: number }

const RECENT = 90 // ms of movement that decide how hard the push was

export class Gesture {
  private fingers = new Map<number, Finger>()
  private trail: { x: number; y: number; t: number }[] = []
  /** Total distance since the first finger came down, to tell a tap from a drag. */
  traveled = 0
  private pinched = false

  /** The point between the fingers. */
  get middle(): Finger { const f = [...this.fingers.values()].slice(0, 2); return f.length ? { x: f.reduce((s, p) => s + p.x, 0) / f.length, y: f.reduce((s, p) => s + p.y, 0) / f.length } : { x: 0, y: 0 } }
  get held() { return this.fingers.size > 0 }

  down(id: number, x: number, y: number, t: number) {
    if (!this.fingers.size) { this.traveled = 0; this.pinched = false }
    this.fingers.set(id, { x, y })
    if (this.fingers.size > 1) this.pinched = true
    this.trail = [{ x, y, t }]
  }

  /** How far the globe should follow. A third finger is ignored. */
  move(id: number, x: number, y: number, t: number): Moved {
    const f = this.fingers.get(id), pair = [...this.fingers.keys()].slice(0, 2)
    if (!f || !pair.includes(id)) return { dx: 0, dy: 0, scale: 1 }
    const before = this.spread(pair), dx = (x - f.x) / pair.length, dy = (y - f.y) / pair.length
    f.x = x; f.y = y
    this.traveled += Math.hypot(dx, dy)
    this.trail.push({ x, y, t })
    while (this.trail.length > 2 && t - this.trail[0].t > RECENT) this.trail.shift()
    const after = this.spread(pair)
    // Fingers that nearly touch would make tiny movements count for a lot.
    return { dx, dy, scale: before && after ? Math.max(after, 40) / Math.max(before, 40) : 1 }
  }

  /** The push left when the last finger lifts, in pixels a second. None after a pinch or a pause. */
  up(id: number, t: number): { vx: number; vy: number } {
    const still = { vx: 0, vy: 0 }
    if (!this.fingers.delete(id) || this.fingers.size || this.pinched) return still
    const recent = this.trail.filter((p) => t - p.t <= RECENT), a = recent[0], b = recent.at(-1)
    if (!a || !b || b.t - a.t < 8) return still
    return { vx: ((b.x - a.x) / (b.t - a.t)) * 1000, vy: ((b.y - a.y) / (b.t - a.t)) * 1000 }
  }

  /** The system took the touch away, or the page was hidden. */
  cancel() { this.fingers.clear(); this.trail = [] }

  private spread(pair: number[]) {
    const [a, b] = pair.map((id) => this.fingers.get(id)!)
    return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
}
