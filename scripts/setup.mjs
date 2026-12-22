// npm run setup: downloads public data into data/raw and prepares it in
// data/build. Neither folder is committed. Safe to run again.
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { fetchFile, root } from './lib/download.mjs'

// Both scripts read this file, so fetch it before they start side by side.
await fetchFile('regions.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_geography_regions_polys.geojson')
const run = (script) => new Promise((done) =>
  spawn(process.execPath, [join(root, 'scripts', script)], { stdio: 'inherit' }).on('exit', (code) => done(code === 0)))
const ok = await Promise.all([run('maps.mjs'), run('places.mjs').then((done) => done && run('static.mjs'))])
if (ok.every(Boolean)) ok.push(await run('walk.mjs')) // reads what the other two downloaded
if (ok.every(Boolean)) console.log('Ready. Run: npm run dev')
else { console.error('Setup did not finish. See the message above.'); process.exitCode = 1 }
