// Turns data/build/places.db into the small static files the browser loads on
// demand, in data/build/web/data. Run through `npm run setup`.
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { gzipSync } from 'node:zlib'
import { latFile, plain, shardKey } from '../packages/core/src/atlas.ts'
import { out } from './lib/download.mjs'

const dir = join(out, 'web/data')
rmSync(dir, { recursive: true, force: true })
for (const d of ['names', 'lat']) mkdirSync(join(dir, d), { recursive: true })
const db = new DatabaseSync(join(out, 'places.db'), { readOnly: true })
const all = db.prepare('SELECT * FROM place ORDER BY weight DESC, id').all()

const sizes = {}
const save = (name, value) => {
  const text = JSON.stringify(value), group = name.includes('/') ? `${name.split('/')[0]}/${name.includes('s') ? 'small' : 'main'}` : name
  writeFileSync(join(dir, `${name}.json`), text)
  const z = gzipSync(text).length, s = (sizes[group] ??= { files: 0, total: 0, largest: 0 })
  s.files++; s.total += z; s.largest = Math.max(s.largest, z)
}
/** Repeated text becomes a number that points into a short list. */
const table = () => { const seen = new Map(), list = []; return { list, at: (...v) => { const k = v.join('\t'); if (!seen.has(k)) { seen.set(k, list.length); list.push(v.length > 1 ? v : v[0]) } return seen.get(k) } } }
const milli = (v) => Math.round(v * 1000)

/** Columns squeeze better than rows. */
function names(rows) {
  const kinds = table(), countries = table(), admins = table()
  const col = { id: [], n: [], k: [], c: [], a: [], y: [], x: [], w: [] }
  for (const r of rows) {
    col.id.push(r.id); col.n.push(r.name); col.k.push(kinds.at(r.kind)); col.c.push(countries.at(r.country ?? '', r.country_name ?? '')); col.a.push(admins.at(r.admin ?? '', r.admin_code ?? ''))
    col.y.push(milli(r.lat)); col.x.push(milli(r.lon)); col.w.push(Math.round(r.weight * 100))
  }
  return { kinds: kinds.list, countries: countries.list, admins: admins.list, ...col }
}
function records(rows) {
  const zones = table(), koppen = table(), notes = table()
  const col = { pop: [], e: [], z: [], p: [], note: [], t: [], r: [] }
  for (const r of rows) {
    col.pop.push(r.population); col.e.push(r.elevation); col.z.push(zones.at(r.tz ?? '')); col.p.push(koppen.at(r.koppen ?? '')); col.note.push(notes.at(r.point_note ?? ''))
    const v = r.climate && new Float32Array(r.climate.slice().buffer)
    // Tenths of a degree, then whole millimeters. Null when the source has none.
    col.t.push(v ? [...v.slice(0, 12)].map((x) => Math.round(x * 10)) : null)
    col.r.push(v ? [...v.slice(12)].map((x) => Math.round(x)) : null)
  }
  return { ...names(rows), zones: zones.list, koppen: koppen.list, notes: notes.list, ...col }
}
const group = (rows, key) => { const m = new Map(); for (const r of rows) for (const k of [key(r)].flat()) m.get(k)?.push(r) ?? m.set(k, [r]); return m }

const main = all.filter((r) => r.major || r.id < 0), small = all.filter((r) => !r.major && r.id > 0)
save('names', names(main))
/** Other spellings, only where they add something the name does not already match. */
function aliases(r) {
  const own = plain(r.name), kept = []
  for (const o of new Set((r.other ?? '').split('|').map(plain))) if (o && !` ${own}`.includes(` ${o}`) && !kept.some((k) => k.startsWith(o))) kept.push(o)
  return kept.join('|')
}
save('aliases', main.map(aliases))

// Small towns, by the first letters of every word in their name.
const words = (r) => [...new Set([r.name, r.ascii].flatMap((n) => plain(n).split(' ')).filter(Boolean))]
const split = [...group(small, (r) => [...new Set(words(r).map((w) => shardKey(w, new Set())))])].filter(([, v]) => v.length > 2500).map(([k]) => k)
const shards = group(small, (r) => [...new Set(words(r).map((w) => shardKey(w, new Set(split))))])
for (const [k, v] of shards) save(`names/${k}`, { ...names(v), ...(v.some((r) => r.other) && { o: v.map(aliases) }) })

const lat = new Map([...group(main, (r) => latFile(r.lat)), ...group(small, (r) => latFile(r.lat, r.lon))])
for (const [k, v] of lat) save(`lat/${k}`, records(v))

save('seas', db.prepare('SELECT name, rings FROM sea ORDER BY area').all().map((s) => ({ name: s.name, rings: JSON.parse(s.rings).map((r) => r.map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)])) })))
save('index', { split: split.sort(), shards: [...shards.keys()].sort(), lat: [...lat.keys()].sort() })
db.close()
for (const [k, s] of Object.entries(sizes)) console.log(`  ${k.padEnd(12)} ${String(s.files).padStart(4)} files, ${(s.total / 1024).toFixed(0)} KB compressed, largest ${(s.largest / 1024).toFixed(0)} KB`)
