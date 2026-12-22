// Bakes the textures the globe needs into data/build/web. Run through `npm run setup`.
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fromFile } from 'geotiff'
import sharp from 'sharp'
import { fetchFile, fetchFromZip, out as built, raw } from './lib/download.mjs'

process.on('uncaughtException', (e) => { console.error(e.message); process.exit(1) })
const out = join(built, 'web') // the only folder the web app serves
mkdirSync(out, { recursive: true })

/** Two sizes of every map: full, and small for phones and older laptops. */
async function saveMap(name, px, width, height, full, small) {
  for (const [suffix, w] of [['', full], ['-small', small]])
    await sharp(px, { raw: { width, height, channels: 3 } }).resize(w, w / 2, { kernel: 'mitchell' })
      .webp({ quality: 90, smartSubsample: true, effort: 4 }).toFile(join(out, `${name}${suffix}.webp`))
}

const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson'
const ETOPO =
  'https://www.ngdc.noaa.gov/thredds/dodsC/global/ETOPO2022/60s/60s_surface_elev_netcdf/ETOPO_2022_v1_60s_N90W180_surface.nc.dods'
const STRIDE = 5 // 60 arc-second source, every 5th sample: 4320 x 2160
const EW = 21600 / STRIDE
const EH = 10800 / STRIDE

const files = {
  'land.geojson': `${NE}/ne_50m_land.geojson`,
  'lakes.geojson': `${NE}/ne_50m_lakes.geojson`,
  'ice.geojson': `${NE}/ne_50m_glaciated_areas.geojson`,
  'shelves.geojson': `${NE}/ne_50m_antarctic_ice_shelves_polys.geojson`,
  'regions.geojson': `${NE}/ne_10m_geography_regions_polys.geojson`,
  'etopo.dods': `${ETOPO}?z.z%5B0:${STRIDE}:10799%5D%5B0:${STRIDE}:21599%5D`,
  // Sample photo for Phase 0. danielbuechele, CC BY 2.0.
  // https://www.flickr.com/photos/danielbuechele/6061409035/
  'sample-photo.jpg': 'https://live.staticflickr.com/6209/6061409035_b36422e366_b.jpg',
}
await Promise.all(Object.entries(files).map(([name, url]) => fetchFile(name, url)))

const geo = (n) => JSON.parse(readFileSync(join(raw, n), 'utf8')).features

/** Even-odd scanline fill of GeoJSON polygons into an equirectangular mask. */
function fill(mask, W, H, features, value) {
  for (const f of features) {
    if (!f.geometry) continue
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]
    for (const rings of polys) {
      const rows = new Map()
      for (const ring of rings)
        for (let i = 0; i < ring.length - 1; i++) {
          let x0 = ((ring[i][0] + 180) / 360) * W, y0 = ((90 - ring[i][1]) / 180) * H - 0.5
          let x1 = ((ring[i + 1][0] + 180) / 360) * W, y1 = ((90 - ring[i + 1][1]) / 180) * H - 0.5
          if (y0 === y1) continue
          if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0]
          for (let y = Math.max(0, Math.ceil(y0)); y < y1 && y < H; y++) {
            const x = x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)
            if (!rows.has(y)) rows.set(y, [])
            rows.get(y).push(x)
          }
        }
      for (const [y, xs] of rows) {
        xs.sort((a, b) => a - b)
        for (let i = 0; i + 1 < xs.length; i += 2)
          for (let x = Math.max(0, Math.round(xs[i])); x < Math.min(W, Math.round(xs[i + 1])); x++) mask[y * W + x] = value
      }
    }
  }
}

/** Distance on the sphere (in rows of the map) to the nearest pixel where mask === target. */
function distanceTo(mask, W, H, target) {
  const row = new Float32Array(W * H)
  for (let y = 0; y < H; y++) {
    const c = Math.max(Math.cos((0.5 - (y + 0.5) / H) * Math.PI), 1e-3)
    let d = 1e6
    for (let k = 0; k < 2 * W; k++) { const x = k % W; d = mask[y * W + x] === target ? 0 : d + 1; row[y * W + x] = d }
    d = 1e6
    for (let k = 2 * W - 1; k >= 0; k--) { const x = k % W; d = mask[y * W + x] === target ? 0 : d + 1; if (d < row[y * W + x]) row[y * W + x] = d }
    for (let x = 0; x < W; x++) { const v = Math.min(row[y * W + x] * c, 1e4); row[y * W + x] = v * v }
  }
  // Lower envelope of parabolas, one column at a time (Felzenszwalb).
  const v = new Int32Array(H), z = new Float64Array(H + 1), f = new Float64Array(H)
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = row[y * W + x]
    let k = 0
    v[0] = 0; z[0] = -Infinity; z[1] = Infinity
    for (let q = 1; q < H; q++) {
      let s
      do { const p = v[k]; s = (f[q] + q * q - f[p] - p * p) / (2 * q - 2 * p) } while (s <= z[k] && --k > -1)
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity
    }
    k = 0
    for (let q = 0; q < H; q++) { while (z[k + 1] < q) k++; row[q * W + x] = Math.sqrt((q - v[k]) ** 2 + f[v[k]]) }
  }
  return row
}

/** Three box blurs, wrapped in x. Radius is in rows; x is widened toward the poles. */
function blur(a, W, H, r, passes = 3) {
  let src = a, dst = new Float32Array(W * H)
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < H; y++) {
      const c = Math.max(Math.cos((0.5 - (y + 0.5) / H) * Math.PI), 0.02)
      const rx = Math.min(Math.max(1, Math.round(r / c)), W >> 2)
      let s = 0
      for (let x = -rx; x <= rx; x++) s += src[y * W + ((x + W) % W)]
      for (let x = 0; x < W; x++) { dst[y * W + x] = s / (2 * rx + 1); s += src[y * W + ((x + rx + 1) % W)] - src[y * W + ((x - rx + W) % W)] }
    }
    const nxt = new Float32Array(W * H)
    for (let x = 0; x < W; x++) {
      let s = 0
      const at = (y) => dst[Math.min(H - 1, Math.max(0, y)) * W + x]
      for (let y = -r; y <= r; y++) s += at(y)
      for (let y = 0; y < H; y++) { nxt[y * W + x] = s / (2 * r + 1); s += at(y + r + 1) - at(y - r) }
    }
    src = nxt
  }
  return src
}
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const byte = (v) => Math.round(clamp(v) * 255)

// ---- coast.png: signed distance to the coast, near and far, plus ice ------
{
  console.log('Measuring distance to the coast ...')
  const W = 8192, H = 4096
  const land = new Uint8Array(W * H)
  fill(land, W, H, geo('land.geojson'), 1)
  fill(land, W, H, geo('shelves.geojson'), 1)
  fill(land, W, H, geo('lakes.geojson').filter((f) => {
    const g = f.geometry
    const ring = g.type === 'MultiPolygon' ? g.coordinates[0][0] : g.coordinates[0]
    const xs = ring.map((p) => p[0]), ys = ring.map((p) => p[1])
    return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)) > 1.2
  }), 0)
  // Unit: 1/750 of the globe's radius, the pixel size used by design/recipe.
  const unit = (Math.PI / H) * 750
  const inside = distanceTo(land, W, H, 0), outside = distanceTo(land, W, H, 1)
  let sd = new Float32Array(W * H)
  for (let i = 0; i < sd.length; i++) sd[i] = (land[i] ? inside[i] - 0.5 : 0.5 - outside[i]) * unit
  sd = blur(sd, W, H, 1, 1)
  const ice = new Uint8Array(W * H)
  fill(ice, W, H, geo('ice.geojson'), 1)
  fill(ice, W, H, geo('shelves.geojson'), 1)
  const iceSoft = blur(Float32Array.from(ice), W, H, 5, 2)
  const px = Buffer.alloc(W * H * 3)
  for (let i = 0; i < sd.length; i++) {
    px[i * 3] = byte(0.5 + sd[i] / 48)
    px[i * 3 + 1] = byte(0.5 + (0.5 * Math.sign(sd[i]) * Math.sqrt(Math.min(400, Math.abs(sd[i])))) / 20)
    px[i * 3 + 2] = byte(iceSoft[i])
  }
  await saveMap('coast', px, W, H, 8192, 4096)
}

// ---- ground.png: height, lit slope, dryness --------------------------------
{
  console.log('Reading elevation ...')
  const buf = readFileSync(join(raw, 'etopo.dods'))
  const start = buf.indexOf('\nData:\n') + 7 + 8 // XDR repeats the array length twice
  if ((buf.length - start) / 4 < EW * EH) throw new Error('Elevation download is incomplete. Delete data/raw/etopo.dods and run again.')
  const W = 4096, H = 2048
  let z = new Float32Array(EW * EH)
  for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) z[y * EW + x] = Math.max(0, buf.readFloatBE(start + ((EH - 1 - y) * EW + x) * 4)) // source runs south to north
  z = blur(z, EW, EH, 1, 2)
  let el = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const sx = ((x + 0.5) / W) * EW - 0.5, sy = clamp(((y + 0.5) / H) * EH - 0.5, 0, EH - 1.001)
    const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0
    const g = (a, b) => z[Math.min(EH - 1, b) * EW + ((a + EW) % EW)]
    el[y * W + x] = (g(x0, y0) * (1 - fx) + g(x0 + 1, y0) * fx) * (1 - fy) + (g(x0, y0 + 1) * (1 - fx) + g(x0 + 1, y0 + 1) * fx) * fy
  }
  const soft = blur(el.map((v) => Math.sqrt(Math.max(0, v) / 6500)), W, H, 1, 3)
  const dry = new Uint8Array(W * H)
  const arid = new Set(['Desert'])
  const notDry = new Set(['PUNJAB', 'CAATINGAS', 'Big Bend'])
  fill(dry, W, H, geo('regions.geojson').filter((f) => {
    const p = f.properties
    return arid.has(p.FEATURECLA ?? p.featurecla) && !notDry.has(p.NAME ?? p.name)
  }), 1)
  const drySoft = blur(Float32Array.from(dry), W, H, 12, 3)
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    const c = Math.max(Math.cos((0.5 - (y + 0.5) / H) * Math.PI), 0.1)
    const s = (a, b) => soft[clamp(b, 0, H - 1) * W + ((a + W) % W)]
    const slope = (s(x + 1, y) - s(x - 1, y)) / c + s(x, y + 1) - s(x, y - 1)
    px[i * 3] = byte(soft[i])
    px[i * 3 + 1] = byte(0.5 - slope * 4)
    px[i * 3 + 2] = byte(drySoft[i])
  }
  await saveMap('ground', px, W, H, 4096, 2048)
}
// ---- climate: dryness, lushness, ice, from Köppen-Geiger classes --------
{
  console.log('Reading climate classes ...')
  const tif = await fetchFromZip('koppen-0p1.tif', 'https://ndownloader.figshare.com/files/61012822', '1991_2020/koppen_geiger_0p1.tif')
  const image = await (await fromFile(tif)).getImage()
  const W = image.getWidth(), H = image.getHeight()
  const [classes] = await image.readRasters()
  // How much ochre, and how much green, a painter would reach for. Order follows legend.txt.
  const LOOK = [
    [0, 1], [0, 0.95], [0.3, 0.6], [1, 0], [0.92, 0.03], [0.72, 0.25], [0.66, 0.3], // Af Am Aw BWh BWk BSh BSk
    [0.5, 0.42], [0.36, 0.58], [0.4, 0.4], [0.2, 0.7], [0.26, 0.6], [0.36, 0.4], [0.06, 0.85], [0.04, 0.8], [0.2, 0.5], // C
    [0.5, 0.4], [0.4, 0.5], [0.35, 0.45], [0.4, 0.35], [0.3, 0.55], [0.2, 0.62], [0.28, 0.5], [0.35, 0.4], [0.14, 0.7], [0.08, 0.76], [0.12, 0.68], [0.3, 0.45], // D
    [0.5, 0.12], [0, 0], // ET EF
  ]
  const layer = () => new Float32Array(W * H)
  const known = layer(), dry = layer(), lush = layer(), ice = layer()
  for (let i = 0; i < known.length; i++) {
    const k = classes[i]
    if (!(k >= 1 && k <= 30)) continue
    known[i] = 1; [dry[i], lush[i]] = LOOK[k - 1]; ice[i] = k === 30 ? 1 : 0
  }
  // Soften borders so colors run together, without the sea thinning the coasts.
  // A second, wider pass fills in small islands and gaps.
  const near = blur(known, W, H, 4, 3), wide = blur(known, W, H, 24, 2)
  const px = Buffer.alloc(W * H * 3)
  for (const [c, l] of [dry, lush, ice].entries()) {
    const a = blur(l, W, H, 4, 3), b = blur(l, W, H, 24, 2)
    for (let i = 0; i < l.length; i++) px[i * 3 + c] = byte(near[i] > 0.02 ? a[i] / near[i] : wide[i] > 1e-3 ? b[i] / wide[i] : c === 1 ? 0.6 : 0.1)
  }
  await saveMap('climate', px, W, H, 1800, 900)
}
await sharp(join(raw, 'sample-photo.jpg')).jpeg({ quality: 92 }).toFile(join(out, '..', 'sample-photo.jpg')) // only for comparing with design/7
