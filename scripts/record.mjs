// Records the short clip in the README: search, the line, then walking it.
// Shows no photos, so it needs no credits. Needs `npm run dev` in another terminal.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { root } from './lib/download.mjs'

const dir = mkdtempSync(join(tmpdir(), 'same-sun-')), frames = []
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } })
await page.goto('http://127.0.0.1:5180/')
await page.waitForSelector('html[data-ready]', { state: 'attached' })
const cdp = await page.context().newCDPSession(page)
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(dir, `${frames.length}.jpg`)
  writeFileSync(file, Buffer.from(data, 'base64')); frames.push([file, metadata.timestamp])
  void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
const wait = (ms) => page.waitForTimeout(ms)
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95 })
await wait(3300)
await page.locator('.field input').focus()
await page.keyboard.type('Gainesville', { delay: 70 })
await wait(700)
await page.keyboard.press('Enter')
await wait(6800)
await page.click('text=Walk the line')
await wait(4300)
for (let i = 0; i < 2; i++) { await page.click('text=Keep walking east'); await wait(2300) }
await cdp.send('Page.stopScreencast')
await browser.close()
// Twelve frames a second is enough for paint. A frame that does not change is shown longer instead of repeated.
const FPS = 12, end = frames.at(-1)[1], shots = [], delay = []
for (let t = frames[0][1], i = 0; t <= end; t += 1 / FPS) {
  while (frames[i + 1]?.[1] <= t) i++
  if (shots.at(-1) === frames[i][0]) delay[delay.length - 1] += Math.round(1000 / FPS)
  else { shots.push(frames[i][0]); delay.push(Math.round(1000 / FPS)) }
}
delay[delay.length - 1] += 2000
const small = []
for (let i = 0; i < shots.length; i += 8) small.push(...await Promise.all(shots.slice(i, i + 8).map((f) => sharp(f).resize(800).png({ compressionLevel: 1 }).toBuffer())))
mkdirSync(join(root, 'docs'), { recursive: true })
const { size } = await sharp(small, { join: { animated: true } }).webp({ quality: 55, effort: 4, delay, loop: 0 }).toFile(join(root, 'docs/same-sun.webp'))
rmSync(dir, { recursive: true })
console.log(`${shots.length} frames, ${(size / 1e6).toFixed(1)} MB`)
