// Reads Mapbox Vector Tiles (specification 2.1), only the layers asked for.
// https://github.com/mapbox/vector-tile-spec/tree/master/2.1
export interface TileFeature { /** 1 points, 2 lines, 3 polygons. */ type: number; props: Record<string, string | number | boolean>; /** Flat x, y lists in tile units, one for each part. Polygon parts are left open. */ parts: number[][] }
export interface TileLayer { extent: number; features: TileFeature[] }

const text = new TextDecoder()
class Reader {
  at = 0
  private b: Uint8Array
  private view: DataView
  constructor(b: Uint8Array) { this.b = b; this.view = new DataView(b.buffer, b.byteOffset, b.byteLength) }
  get more() { return this.at < this.b.length }
  varint(): number {
    let v = 0, scale = 1
    for (let i = 0; i < 10; i++) { const c = this.b[this.at++]; if (c === undefined) throw new Error('tile ends early'); v += (c & 127) * scale; if (c < 128) return v; scale *= 128 }
    throw new Error('bad number in tile')
  }
  bytes(): Uint8Array { const n = this.varint(), from = this.at; this.at += n; if (this.at > this.b.length) throw new Error('tile ends early'); return this.b.subarray(from, this.at) }
  float() { const v = this.view.getFloat32(this.at, true); this.at += 4; return v }
  double() { const v = this.view.getFloat64(this.at, true); this.at += 8; return v }
  /** Calls back with each field number. Whatever is not read is skipped. */
  each(f: (field: number) => void) {
    while (this.more) {
      const key = this.varint(), from = this.at
      f(key >> 3)
      if (this.at !== from) continue
      const kind = key & 7
      if (kind === 0) this.varint(); else if (kind === 1) this.at += 8; else if (kind === 2) this.bytes(); else if (kind === 5) this.at += 4; else throw new Error('unknown field in tile')
    }
  }
}
const packed = (b: Uint8Array) => { const r = new Reader(b), out: number[] = []; while (r.more) out.push(r.varint()); return out }
const zigzag = (n: number) => (n % 2 ? -(n + 1) / 2 : n / 2)

function value(b: Uint8Array): string | number | boolean {
  const r = new Reader(b)
  let v: string | number | boolean = ''
  r.each((f) => {
    if (f === 1) v = text.decode(r.bytes()); else if (f === 2) v = r.float(); else if (f === 3) v = r.double()
    else if (f === 4 || f === 5) v = r.varint(); else if (f === 6) v = zigzag(r.varint()); else if (f === 7) v = r.varint() !== 0
  })
  return v
}
function shape(commands: number[]): number[][] {
  const parts: number[][] = []
  let x = 0, y = 0
  for (let i = 0; i < commands.length;) {
    const op = commands[i] & 7, n = commands[i++] >> 3
    if (op === 7) continue // close: the caller fills the shape anyway
    for (let k = 0; k < n; k++) {
      x += zigzag(commands[i++]); y += zigzag(commands[i++])
      if (op === 1) parts.push([x, y]); else parts.at(-1)?.push(x, y)
    }
  }
  return parts
}

export function readTile(data: Uint8Array, wanted: readonly string[]): Record<string, TileLayer> {
  const tile = new Reader(data), out: Record<string, TileLayer> = {}
  tile.each((f) => {
    if (f !== 3) return
    const r = new Reader(tile.bytes()), keys: string[] = [], values: (string | number | boolean)[] = [], raw: Uint8Array[] = []
    let name = '', extent = 4096
    r.each((g) => {
      if (g === 1) name = text.decode(r.bytes()); else if (g === 2) raw.push(r.bytes()); else if (g === 3) keys.push(text.decode(r.bytes()))
      else if (g === 4) values.push(value(r.bytes())); else if (g === 5) extent = r.varint()
    })
    if (!wanted.includes(name)) return
    out[name] = { extent, features: raw.map((b) => {
      const q = new Reader(b), props: TileFeature['props'] = {}
      let type = 0, parts: number[][] = []
      q.each((g) => {
        if (g === 2) { const t = packed(q.bytes()); for (let i = 0; i + 1 < t.length; i += 2) props[keys[t[i]]] = values[t[i + 1]] }
        else if (g === 3) type = q.varint(); else if (g === 4) parts = shape(packed(q.bytes()))
      })
      return { type, props, parts }
    }) }
  })
  return out
}
