// The ground under every latitude, for walking the line: height and depth every
// 5 arc-minutes, and the names of what the line crosses. Run through `npm run setup`.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { walkFile } from '../packages/core/src/walk.ts'
import { fill } from './lib/fill.mjs'
import { out, raw } from './lib/download.mjs'
import { KIND, lower, parts, tidy } from './lib/features.mjs'

const W = 4320, H = 2160, ROWS = 12
const dir = join(out, 'web/walk')
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir, { recursive: true })
const geo = (n) => JSON.parse(readFileSync(join(raw, n), 'utf8')).features

// maps.mjs has already downloaded these and checked that they are complete.
const buf = readFileSync(join(raw, 'etopo.dods')), start = buf.indexOf('\nData:\n') + 7 + 8
if ((buf.length - start) / 4 < W * H) throw new Error('Elevation download is incomplete. Delete data/raw/etopo.dods and run again.')
const land = new Uint8Array(W * H)
fill(land, W, H, geo('land.geojson'), 1)
fill(land, W, H, geo('shelves.geojson'), 1)
fill(land, W, H, geo('lakes.geojson').filter((f) => { const r = parts(f.geometry)[0][0], xs = r.map((p) => p[0]), ys = r.map((p) => p[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) > 1.2 }), 0)

let bytes = 0
for (let deg = -90; deg < 90; deg++) {
  const v = new Int16Array(ROWS * W)
  for (let r = 0; r < ROWS; r++) for (let x = 0; x < W; x++) {
    const south = (deg + 90) * ROWS + r, z = buf.readFloatBE(start + (south * W + x) * 4)
    // Two meters is plenty. The last bit says whether this is land.
    v[r * W + x] = Math.max(-16000, Math.min(16000, Math.round(z / 2))) * 2 + land[(H - 1 - south) * W + x]
  }
  const b = Buffer.from(v.buffer)
  writeFileSync(join(dir, walkFile(deg)), b); bytes += b.length
}

// Which stretch of each half degree lies inside a desert, a range or a sea.
const names = [], at = Array.from({ length: 360 }, () => [])
const add = (name, kind, polys, rank) => {
  let used = -1
  for (let i = 0; i < 360; i++) {
    const lat = -90 + (i + 0.5) / 2, spans = []
    for (const rings of polys) {
      const xs = []
      for (const ring of rings) for (let j = 0; j < ring.length - 1; j++) {
        const [x0, y0] = ring[j], [x1, y1] = ring[j + 1]
        if (y0 > lat !== y1 > lat) xs.push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0))
      }
      xs.sort((a, b) => a - b)
      for (let k = 0; k + 1 < xs.length; k += 2) spans.push([xs[k], xs[k + 1]])
    }
    for (const [a, b] of spans) if (b - a >= 1.5) { if (used < 0) used = names.push([name, kind, rank]) - 1; at[i].push([used, +a.toFixed(1), +b.toFixed(1)]) }
  }
}
for (const f of geo('regions.geojson')) {
  const p = lower(f.properties), kind = KIND[p.featurecla]
  if (p.name && f.geometry && ['Mountains', 'Desert', 'Plateau', 'Plain', 'Basin', 'Lowland', 'Tundra', 'Wetlands'].includes(kind) && (p.scalerank ?? 9) <= 5) add(tidy(p.name_en || p.name), kind, parts(f.geometry), p.scalerank ?? 5)
}
for (const f of geo('marine.geojson')) { const p = lower(f.properties); if (p.name && f.geometry && (p.scalerank ?? 9) <= 4) add(tidy(p.name_en || p.name), 'Sea', parts(f.geometry), p.scalerank ?? 4) }
const text = JSON.stringify({ names, at })
writeFileSync(join(dir, 'names.json'), text)
console.log(`  walk         180 files, ${(bytes / 180 / 1024).toFixed(0)} KB each, ${names.length} names in ${(gzipSync(text).length / 1024).toFixed(0)} KB compressed`)
