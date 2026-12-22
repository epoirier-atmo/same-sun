// Builds data/build/places.db: cities, natural features, seas, and a year of
// climate for every one of them. Run through `npm run setup`.
import { readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fromFile } from 'geotiff'
import * as h5 from 'h5wasm/node'
import { fetchFile, fetchFromZip, out } from './lib/download.mjs'

process.on('uncaughtException', (e) => { console.error(e.message); process.exit(1) })
const NE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson'
const GEONAMES = 'https://download.geonames.org/export/dump'
// Beck et al. 2023, version 3. Climate files are 0.1 degree, classes are 1 km.
const CLIMATE = 'https://ndownloader.figshare.com/files/61012831'
const KOPPEN = 'https://ndownloader.figshare.com/files/61012822'

const [climateNc, koppenTif, legend, cities15, cities500, admin1, countries, lakes, regions, marine, peaks] = await Promise.all([
  fetchFromZip('climate.nc', CLIMATE, '1991_2020/ensemble_mean_0p1.nc'),
  fetchFromZip('koppen.tif', KOPPEN, '1991_2020/koppen_geiger_0p00833333.tif'),
  fetchFromZip('koppen-legend.txt', KOPPEN, 'legend.txt'),
  fetchFromZip('cities15000.txt', `${GEONAMES}/cities15000.zip`, 'cities15000.txt'),
  fetchFromZip('cities500.txt', `${GEONAMES}/cities500.zip`, 'cities500.txt'),
  fetchFile('admin1.txt', `${GEONAMES}/admin1CodesASCII.txt`),
  fetchFile('countries.txt', `${GEONAMES}/countryInfo.txt`),
  fetchFile('lakes10.geojson', `${NE}/ne_10m_lakes.geojson`),
  fetchFile('regions.geojson', `${NE}/ne_10m_geography_regions_polys.geojson`),
  fetchFile('marine.geojson', `${NE}/ne_10m_geography_marine_polys.geojson`),
  fetchFile('peaks.geojson', `${NE}/ne_10m_geography_regions_elevation_points.geojson`),
])
const rows = (p) => readFileSync(p, 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t'))
const features = (p) => JSON.parse(readFileSync(p, 'utf8')).features

// ---- climate rasters -------------------------------------------------------
console.log('Reading climate ...')
await h5.ready
const nc = new h5.File(climateNc, 'r')
const temp = nc.get('air_temperature').value, rain = nc.get('precipitation').value
const lat0 = nc.get('lat').value, W = 3600, H = 1800
const northFirst = lat0[0] > lat0[H - 1]
nc.close()
const tif = await fromFile(koppenTif)
const image = await tif.getImage()
const KW = image.getWidth(), KH = image.getHeight()
const [classes] = await image.readRasters()
const codes = {}
for (const m of readFileSync(legend, 'utf8').matchAll(/^\s+(\d+):\s+(\w+)/gm)) codes[m[1]] = m[2]

/** Nearest cell with data, looking out up to `reach` cells: coastal towns often sit just off the grid's land. */
function nearest(lat, lon, w, h, reach, ok) {
  const cy = Math.min(h - 1, Math.max(0, Math.floor(((90 - lat) / 180) * h))), cx = Math.floor(((lon + 180) / 360) * w)
  let best = -1, low = Infinity
  for (let r = 0; r <= reach && best < 0; r++)
    for (let y = Math.max(0, cy - r); y <= Math.min(h - 1, cy + r); y++) for (let x = cx - r; x <= cx + r; x++) {
      if (Math.max(Math.abs(y - cy), Math.abs(x - cx)) !== r) continue
      const i = y * w + ((x % w) + w) % w, d = (y - cy) ** 2 + (x - cx) ** 2
      if (d < low && ok(i)) { low = d; best = i }
    }
  return best
}
const cell = (i, m) => m * W * H + (northFirst ? i : (H - 1 - Math.floor(i / W)) * W + (i % W))
function climateAt(lat, lon) {
  const i = nearest(lat, lon, W, H, 3, (k) => temp[cell(k, 0)] > -200 && rain[cell(k, 0)] >= 0)
  if (i < 0) return null
  const v = new Float32Array(24)
  for (let m = 0; m < 12; m++) { v[m] = temp[cell(i, m)]; v[m + 12] = rain[cell(i, m)] }
  return new Uint8Array(v.buffer)
}
function koppenAt(lat, lon) {
  const i = nearest(lat, lon, KW, KH, 12, (k) => classes[k] > 0)
  return i < 0 ? null : (codes[classes[i]] ?? null)
}

// ---- database --------------------------------------------------------------
const part = join(out, 'places.db.part')
rmSync(part, { force: true })
const db = new DatabaseSync(part)
db.exec(`
  PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
  CREATE TABLE place (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, ascii TEXT NOT NULL, kind TEXT NOT NULL,
    country TEXT, country_name TEXT, admin TEXT, lat REAL NOT NULL, lon REAL NOT NULL,
    population INTEGER, elevation INTEGER, tz TEXT, koppen TEXT, climate BLOB,
    major INTEGER NOT NULL, weight REAL NOT NULL, point_note TEXT, other TEXT
  );
  CREATE TABLE sea (name TEXT NOT NULL, area REAL NOT NULL, rings TEXT NOT NULL);
  CREATE VIRTUAL TABLE place_search USING fts5(name, other, region, content='', prefix='2 3 4', tokenize='unicode61 remove_diacritics 2');
  BEGIN;
`)
const addPlace = db.prepare(`INSERT INTO place VALUES (${Array(18).fill('?').join()})`)
const addWords = db.prepare('INSERT INTO place_search (rowid, name, other, region) VALUES (?, ?, ?, ?)')

console.log('Adding cities ...')
const states = new Map(rows(admin1).map((r) => [r[0], r[1]]))
const nations = new Map(rows(countries).map((r) => [r[0], r[4]]))
const gone = new Set(['PPLH', 'PPLQ', 'PPLW', 'PPLCH', 'PPLX']) // historical, abandoned, destroyed, or part of a city
const seen = new Set()
let count = 0
for (const [file, major] of [[cities15, 1], [cities500, 0]])
  for (const c of rows(file)) {
    const id = Number(c[0])
    if (seen.has(id)) continue
    seen.add(id)
    if (!major && gone.has(c[7])) continue
    const lat = Number(c[4]), lon = Number(c[5]), population = Number(c[14]) || null
    const elevation = [c[15], c[16]].filter((v) => v !== '').map(Number).find((v) => v > -500) ?? null
    const admin = states.get(`${c[8]}.${c[10]}`) ?? null, nation = nations.get(c[8]) ?? null
    // Other names in Latin letters, so "Peking" works. Small places get only their own name.
    const other = population >= 15000 || /machu/i.test(c[1]) ? c[3].split(',').filter((n) => n.length > 2 && /^[\p{Script=Latin}\s'.-]+$/u.test(n)).join('|') : ''
    addPlace.run(id, c[1], c[2] || c[1], c[7] === 'PPLC' ? 'Capital' : population >= 100000 ? 'City' : 'Town', c[8], nation, admin, lat, lon, population, elevation, c[17] || null,
      koppenAt(lat, lon), climateAt(lat, lon), major, Math.log10((population ?? 0) + 10), null, other)
    addWords.run(id, `${c[1]} ${c[2]}`, other, [admin, c[8] === 'US' ? c[10] : '', nation, c[8]].filter(Boolean).join(' '))
    count++
  }

console.log('Adding natural features ...')
const inside = (x, y, rings) => {
  let v = false
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) v = !v
  return v
}
const parts = (g) => (g.type === 'MultiPolygon' ? g.coordinates : [g.coordinates])
const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2)
/** The point farthest from any shore: always inside, even for a crescent like Baikal. */
function middle(g) {
  const rings = parts(g).sort((a, b) => area(b[0]) - area(a[0]))[0]
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of rings[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180), step = Math.max(1, Math.floor(rings[0].length / 400))
  let best = rings[0][0], far = -1
  const look = (ax, ay, bx, by, n) => {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
      const x = ax + ((bx - ax) * i) / n, y = ay + ((by - ay) * j) / n
      if (!inside(x, y, rings)) continue
      let d = Infinity
      for (const r of rings) for (let q = 0; q < r.length; q += step) d = Math.min(d, ((r[q][0] - x) * k) ** 2 + (r[q][1] - y) ** 2)
      if (d > far) { far = d; best = [x, y] }
    }
  }
  look(x0, y0, x1, y1, 24)
  const dx = (x1 - x0) / 24, dy = (y1 - y0) / 24
  look(best[0] - dx, best[1] - dy, best[0] + dx, best[1] + dy, 8)
  return best
}
const tidy = (n) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'’(-])\p{L}/gu, (c) => c.toUpperCase()).replace(/\b(Of|The|De|Del|Du|Al)\b(?!$)/g, (w, _, at) => (at ? w.toLowerCase() : w)) : n).trim()
const KIND = {
  'Range/mtn': 'Mountains', Desert: 'Desert', Plateau: 'Plateau', Plain: 'Plain', Island: 'Island', 'Island group': 'Islands', 'Pen/cape': 'Cape', Peninsula: 'Peninsula',
  Depression: 'Depression', Valley: 'Valley', Wetlands: 'Wetlands', Delta: 'Delta', Basin: 'Basin', Lowland: 'Lowland', Gorge: 'Gorge', Tundra: 'Tundra', Isthmus: 'Isthmus',
  Foothills: 'Foothills', Geoarea: 'Region', Coast: 'Coast', Lake: 'Lake', 'Alkaline Lake': 'Lake', Reservoir: 'Reservoir', mountain: 'Mountain', 'mountain pass': 'Mountain pass', depression: 'Depression', plateau: 'Plateau', 'spot elevation': 'Peak',
}
let nextId = -1
const lower = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]))
function addFeature(f, [lon, lat], note, elevation = null) {
  const p = lower(f.properties), kind = KIND[p.featurecla]
  if (!p.name || !kind) return
  const name = tidy(p.name), id = nextId--
  const other = [p.name_en, p.name_alt, p.namealt].filter(Boolean).join('|')
  addPlace.run(id, name, name.normalize('NFD').replace(/\p{M}/gu, ''), kind, null, p.nation1 || null, p.region ? tidy(p.region) : null, lat, lon, null, elevation, null,
    koppenAt(lat, lon), climateAt(lat, lon), 0, Math.max(1, 7.2 - 0.7 * (p.scalerank ?? 6)), note, other)
  addWords.run(id, name, other, [kind, p.region, p.nation1].filter(Boolean).join(' '))
  count++
}
for (const file of [lakes, regions]) for (const f of features(file)) if (f.geometry) addFeature(f, middle(f.geometry), 'the middle, farthest from its edges')
for (const f of features(peaks)) addFeature(f, f.geometry.coordinates, null, Number(f.properties.elevation) || null)

const addSea = db.prepare('INSERT INTO sea VALUES (?, ?, ?)')
for (const f of features(marine)) {
  const p = lower(f.properties)
  if (!p.name || !f.geometry) continue
  for (const rings of parts(f.geometry)) addSea.run(tidy(p.name_en || p.name), area(rings[0]), JSON.stringify(rings.map((r) => r.map(([x, y]) => [+x.toFixed(3), +y.toFixed(3)]))))
}
db.exec(`COMMIT; CREATE INDEX place_lat ON place (lat, major); INSERT INTO place_search(place_search) VALUES ('optimize'); ANALYZE;`)
db.close()
renameSync(part, join(out, 'places.db'))
console.log(`${count.toLocaleString('en-US')} places ready.`)
