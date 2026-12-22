// Fetches the tiles for one painting and turns them into textures, away from the page.
import { contourStep, edgeDistance, LOWEST_LAND, mapMiles, mapName, type MapName, readTile, type Rect, spread, steeper, terrarium, type Tile, tilesFor, tileZoom, toHalf } from '@same-sun/core'

export interface Ask { id: number; rect: Rect; /** The part people see first. */ view: Rect; w: number; h: number; /** Painted pixels per CSS pixel. */ fine: number; metric: boolean; names: boolean }
export interface Painted {
  id: number; rect: Rect; w: number; h: number
  /** Height as a share of the relief, light, ice, sand. Then edges of water, woods, wetland, towns. */
  ground: Uint8Array; shapes: Uint8Array; /** Main roads, lesser roads. */ roads: Uint8Array; /** Height counted in contour lines. */ lines: Uint16Array
  step: number; steeper: number; relief: number; low: number | null; top: number | null; /** The source has no usable heights for part of it. */ gaps: boolean; /** No heights arrived at all. */ blank: boolean; names: MapName[]
  /** Tiles that did not arrive. */
  lost: { ground: number; map: number }
}
export type Told = Painted | { id: number; more: MapName[] } | { id: number; failed: true }

const say = (m: Told, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
const KEEP = 'same-sun-ground-1', MOST = 900, DAY = 86_400_000
const box = async () => { try { return await caches.open(KEEP) } catch { return null } }
let kept = 0
async function get(url: string, stop: AbortSignal, maxAge = Infinity): Promise<ArrayBuffer> {
  const c = await box(), saved = await c?.match(url).catch(() => undefined)
  if (saved && (maxAge === Infinity || Date.now() - Number(saved.headers.get('x-saved')) < maxAge)) return saved.arrayBuffer()
  try {
    const r = await fetch(url, { signal: AbortSignal.any([stop, AbortSignal.timeout(20_000)]) })
    if (r.status === 404 || r.status === 204) return new ArrayBuffer(0) // nothing there, which is an answer
    if (!r.ok) throw new Error(`answered ${r.status}`)
    const b = await r.arrayBuffer()
    void c?.put(url, new Response(b.slice(0), { headers: { 'x-saved': String(Date.now()) } })).then(async () => { if (++kept % 60 === 0) { const all = await c.keys(); if (all.length > MOST) await Promise.all(all.slice(0, all.length - MOST + 100).map((k) => c.delete(k))) } }).catch(() => {})
    return b
  } catch (e) { if (saved && !stop.aborted) return saved.arrayBuffer(); throw e }
}
/** Four at a time. Returns how many failed. */
async function each(list: Tile[], stop: AbortSignal, f: (t: Tile) => Promise<void>) {
  const queue = [...list]
  let lost = 0
  await Promise.all([0, 1, 2, 3].map(async () => { for (let t; (t = queue.shift());) { if (stop.aborted) return; try { await f(t) } catch { lost++ } } }))
  stop.throwIfAborted()
  return lost
}
// The address of the map tiles changes with every edition, so it is looked up.
const edition = async (stop: AbortSignal) => (JSON.parse(new TextDecoder().decode(await get('https://tiles.openfreemap.org/planet', stop, DAY))) as { tiles: string[] }).tiles[0]
const WANTED = ['water', 'waterway', 'water_name', 'landcover', 'landuse', 'transportation', 'place', 'park', 'mountain_peak'], NAMED = ['water_name', 'waterway', 'place', 'park', 'mountain_peak']

async function heights(rect: Rect, w: number, h: number, stop: AbortSignal) {
  const unit = (rect.x1 - rect.x0) / w, z = tileZoom(unit * 1.25, 256, 14), n = 2 ** z * 256, tiles = tilesFor(rect, z)
  const x0 = Math.min(...tiles.map((t) => t.x)), y0 = Math.min(...tiles.map((t) => t.y)), tw = (Math.max(...tiles.map((t) => t.x)) - x0 + 1) * 256, th = (Math.max(...tiles.map((t) => t.y)) - y0 + 1) * 256
  const all = new Float32Array(tw * th), c = new OffscreenCanvas(256, 256).getContext('2d', { willReadFrequently: true })!
  const lost = await each(tiles, stop, async (t) => {
    const data = await get(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${t.col}/${t.y}.png`, stop)
    if (!data.byteLength) throw new Error('no ground here')
    const img = await createImageBitmap(new Blob([data]), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
    c.drawImage(img, 0, 0); img.close()
    const d = c.getImageData(0, 0, 256, 256).data
    for (let j = 0, k = 0; j < 256; j++) for (let i = 0, o = ((t.y - y0) * 256 + j) * tw + (t.x - x0) * 256; i < 256; i++, k += 4) all[o + i] = terrarium(d[k], d[k + 1], d[k + 2])
  })
  const out = new Float32Array(w * h)
  for (let y = 0, k = 0; y < h; y++) {
    const fy = Math.max(0, Math.min(th - 1.001, (rect.y0 + (y + 0.5) * unit) * n - y0 * 256 - 0.5)), j = Math.floor(fy), b = fy - j
    for (let x = 0; x < w; x++, k++) {
      const fx = Math.max(0, Math.min(tw - 1.001, (rect.x0 + (x + 0.5) * unit) * n - x0 * 256 - 0.5)), i = Math.floor(fx), a = fx - i, q = j * tw + i
      out[k] = (all[q] * (1 - a) + all[q + 1] * a) * (1 - b) + (all[q + tw] * (1 - a) + all[q + tw + 1] * a) * b
    }
  }
  return { z: out, lost, all: tiles.length }
}
/** Twice over, which is close to a proper blur. */
function blur(v: Float32Array, w: number, h: number, r: number) {
  const o = new Float32Array(Math.max(w, h))
  for (let twice = 0; twice < 2; twice++) for (const [st, len, rows, next] of [[1, w, h, w], [w, h, w, 1]]) for (let l = 0; l < rows; l++) {
    const b = l * next
    let s = 0
    for (let i = -r; i <= r; i++) s += v[b + Math.max(0, Math.min(len - 1, i)) * st]
    for (let i = 0; i < len; i++) { o[i] = s / (2 * r + 1); s += v[b + Math.min(len - 1, i + r + 1) * st] - v[b + Math.max(0, i - r) * st] }
    for (let i = 0; i < len; i++) v[b + i * st] = o[i]
  }
  return v
}

function collect(names: Map<string, MapName>, t: Tile, z: number, layers: ReturnType<typeof readTile>) {
  for (const id of NAMED) for (const f of layers[id]?.features ?? []) {
    const n = mapName(id, f.props)
    if (!n || (id === 'park' && f.type !== 1)) continue
    const e = layers[id].extent, line = f.parts.reduce<number[]>((a, b) => (b.length > a.length ? b : a), []), m = id === 'waterway' ? Math.floor(line.length / 4) * 2 : 0
    const at = { x: (t.x + line[m] / e) / 2 ** z, y: (t.y + line[m + 1] / e) / 2 ** z }, key = `${n.kind} ${n.text}`
    if (line.length && line[m] >= 0 && line[m] <= e && line[m + 1] >= 0 && line[m + 1] <= e && !names.has(key)) names.set(key, { ...n, ...at })
  }
}

async function paintLand(a: Ask, stop: AbortSignal) {
  const { rect, w, h, fine } = a, unit = (rect.x1 - rect.x0) / w, z = tileZoom(unit * fine, 400, 14)
  const layer = () => { const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true })!; c.lineJoin = c.lineCap = 'round'; return c }
  const L = { water: layer(), sea: layer(), wood: layer(), wet: layer(), town: layer(), ice: layer(), sand: layer(), main: layer(), minor: layer() }, names = new Map<string, MapName>()
  const tiles = tilesFor(rect, z)
  const shapes = async () => {
    const source = await edition(stop)
    return each(tiles, stop, async (t) => {
      const data = await get(source.replace('{z}', String(z)).replace('{x}', String(t.col)).replace('{y}', String(t.y)), stop)
      const layers = readTile(new Uint8Array(data), WANTED)
      const path = (c: OffscreenCanvasRenderingContext2D, parts: number[][], e: number) => {
        c.beginPath()
        for (const p of parts) for (let i = 0; i < p.length; i += 2) { const x = ((t.x + p[i] / e) / 2 ** z - rect.x0) / unit, y = ((t.y + p[i + 1] / e) / 2 ** z - rect.y0) / unit; if (i) c.lineTo(x, y); else c.moveTo(x, y) }
      }
      const on = (id: string, f: (kind: string, fill: (c: OffscreenCanvasRenderingContext2D) => void, stroke: (c: OffscreenCanvasRenderingContext2D, wide: number) => void, props: Record<string, unknown>) => void) => {
        const l = layers[id]
        for (const g of l?.features ?? []) f(String(g.props.class ?? ''), (c) => { path(c, g.parts, l.extent); c.fill('evenodd') }, (c, wide) => { path(c, g.parts, l.extent); c.lineWidth = wide; c.stroke() }, g.props)
      }
      on('water', (kind, fill) => { fill(L.water); if (kind === 'ocean') fill(L.sea) })
      on('waterway', (kind, _, stroke, p) => { if (!p.intermittent && p.brunnel !== 'tunnel') stroke(L.water, fine * (kind === 'river' ? 3 : 1.3)) })
      on('landcover', (kind, fill) => { if (kind === 'wood') fill(L.wood); else if (kind === 'wetland') fill(L.wet); else if (kind === 'ice') fill(L.ice); else if (kind === 'sand') fill(L.sand) })
      on('landuse', (kind, fill) => { if (['residential', 'commercial', 'industrial', 'retail', 'university', 'suburb', 'quarter', 'neighbourhood'].includes(kind)) fill(L.town) })
      on('transportation', (kind, _, stroke, p) => {
        if (p.brunnel === 'tunnel') return
        if (['motorway', 'trunk', 'primary'].includes(kind)) stroke(L.main, 2)
        else if ((z >= 9 && ['secondary', 'tertiary', 'rail'].includes(kind)) || (z >= 13 && kind === 'minor')) stroke(L.minor, 2)
      })
      collect(names, t, z, layers)
    })
  }
  const [land, lostMap] = await Promise.all([heights(rect, w, h, stop), shapes().catch((e) => { if (stop.aborted) throw e; return tiles.length })])
  if (land.lost === land.all && lostMap === tiles.length) throw new Error('nothing arrived')

  const px = (c: OffscreenCanvasRenderingContext2D) => c.getImageData(0, 0, w, h).data
  const water = px(L.water), sea = px(L.sea)
  // The sea is level. What is under it is another story.
  const gap = new Uint8Array(w * h)
  let faults = 0
  for (let i = 0; i < land.z.length; i++) if (sea[i * 4 + 3] > 127) land.z[i] = Math.max(0, land.z[i]); else if (land.z[i] < LOWEST_LAND && water[i * 4 + 3] <= 127) faults++
  // Where the source has the sea floor under dry land, none of its depths can be trusted.
  if (faults > land.z.length * 0.002) for (let i = 0; i < land.z.length; i++) if (land.z[i] < 0) { land.z[i] = 0; gap[i] = 1 }
  const real = blur(land.z.slice(), w, h, Math.max(1, Math.round(1.6 * fine))), soft = blur(land.z, w, h, Math.max(1, Math.round(2.6 * fine)))
  const seen: number[] = []
  let gaps = 0
  const vx0 = Math.max(0, Math.round((a.view.x0 - rect.x0) / unit)), vx1 = Math.min(w, Math.round((a.view.x1 - rect.x0) / unit)), vy0 = Math.max(0, Math.round((a.view.y0 - rect.y0) / unit)), vy1 = Math.min(h, Math.round((a.view.y1 - rect.y0) / unit))
  for (let y = vy0; y < vy1; y += 4) for (let x = vx0; x < vx1; x += 4) { const i = y * w + x; if (gap[i]) gaps++; else if (water[i * 4 + 3] <= 127) seen.push(real[i]) }
  const s = land.lost === land.all ? null : spread(seen), low = s?.low ?? 0, relief = s ? s.top - s.low : 0
  const step = contourStep(relief, a.metric), help = steeper(relief), across = (unit * mapMiles((rect.y0 + rect.y1) / 2) * 1609.344) / help, base = Math.floor(low / step)
  const ground = new Uint8Array(w * h * 4), lines = new Uint16Array(w * h), shapesOut = new Uint8Array(w * h * 4), roads = new Uint8Array(w * h * 2)
  const ice = px(L.ice), sand = px(L.sand)
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const l = Math.max(1, Math.min(w - 2, x)) + Math.max(1, Math.min(h - 2, y)) * w
    const gx = (soft[l + 1] - soft[l - 1]) / 2 / across, gy = (soft[l + w] - soft[l - w]) / 2 / across
    ground[i * 4] = 255 * Math.max(0, Math.min(1, (real[i] - low) / Math.max(relief, 60)))
    ground[i * 4 + 1] = 255 * Math.max(0, Math.min(1, (gx * 0.5 + gy * 0.5 + 0.72) / Math.hypot(gx, gy, 1)))
    ground[i * 4 + 2] = ice[i * 4 + 3]; ground[i * 4 + 3] = sand[i * 4 + 3]
    // Level ground right on a contour would be ink all over. It sits between two lines instead.
    const level = Math.abs(real[l + 1] - real[l - 1]) + Math.abs(real[l + w] - real[l - w]) < step * 1e-4
    lines[i] = toHalf(level ? Math.floor(real[i] / step) - base + 0.5 : real[i] / step - base)
  }
  // Distances in CSS pixels, from 16 outside to 48 inside.
  ;[water, px(L.wood), px(L.wet), px(L.town)].forEach((c, k) => { const d = edgeDistance(c, w, h, 4, 3); for (let i = 0; i < d.length; i++) shapesOut[i * 4 + k] = Math.max(0, Math.min(255, (d[i] / fine + 16) * 3.984)) })
  ;[L.main, L.minor].forEach((c, k) => { const d = edgeDistance(px(c), w, h, 4, 3); for (let i = 0; i < d.length; i++) roads[i * 2 + k] = Math.max(0, Math.min(255, ((1 - d[i]) / fine) * 25.5)) })
  stop.throwIfAborted()
  // In flat country every bump is mapped as a peak, some of them in lakes. Only real heights are named.
  const stands = (n: MapName) => {
    if (n.kind !== 'peak') return true
    const x = Math.floor((n.x - rect.x0) / unit), y = Math.floor((n.y - rect.y0) / unit)
    return relief > 150 && x >= 0 && y >= 0 && x < w && y < h && real[y * w + x] - low > relief * 0.5
  }
  // Counted before the pixels are handed over: how much lake there is in each tile one step closer.
  const lakes = tilesFor(a.view, z + 1).map((t) => {
    const n = 2 ** (z + 1), x0 = (t.x / n - rect.x0) / unit, y0 = (t.y / n - rect.y0) / unit, side = 1 / n / unit
    let wet = 0
    for (let j = 1; j < 24; j++) for (let i = 1; i < 24; i++) { const x = Math.floor(x0 + (i / 24) * side), y = Math.floor(y0 + (j / 24) * side), q = (y * w + x) * 4 + 3; if (x >= 0 && y >= 0 && x < w && y < h && water[q] > 127 && sea[q] <= 127) wet++ }
    return { t, wet: wet / 529 }
  }).filter((q) => q.wet > 0.03).sort((p, q) => q.wet - p.wet)
  say({ id: a.id, rect, w, h, ground, shapes: shapesOut, roads, lines, step, steeper: help, relief, low: s?.low ?? null, top: s?.top ?? null, gaps: gaps > (seen.length + gaps) * 0.02, blank: land.lost === land.all, names: [...names.values()].filter(stands), lost: { ground: land.lost, map: lostMap } }, [ground.buffer, shapesOut.buffer, roads.buffer, lines.buffer])

  // Lakes are only named one zoom step closer. Worth a few more tiles, once the paint is on its way.
  const closer = lakes.slice(0, 12).map((q) => q.t)
  if (!a.names || z < 10 || z > 13 || !closer.length) return
  const more = new Map<string, MapName>(), source = await edition(stop)
  await each(closer, stop, async (t) => collect(more, t, z + 1, readTile(new Uint8Array(await get(source.replace('{z}', String(z + 1)).replace('{x}', String(t.col)).replace('{y}', String(t.y)), stop)), NAMED)))
  say({ id: a.id, more: [...more].filter(([k, n]) => !names.has(k) && stands(n)).map(([, n]) => n) })
}

const running = new Map<number, AbortController>()
addEventListener('message', (e: MessageEvent<Ask | { stop: number }>) => {
  const a = e.data
  if ('stop' in a) { running.get(a.stop)?.abort(); return }
  const c = new AbortController()
  running.set(a.id, c)
  paintLand(a, c.signal).catch(() => { if (!c.signal.aborted) say({ id: a.id, failed: true }) }).finally(() => running.delete(a.id))
})
