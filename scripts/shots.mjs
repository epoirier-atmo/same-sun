// npm run shots  (needs `npm run dev` in another terminal)
// Saves the globe beside the matching design image, plus the four stages.
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'shots')
mkdirSync(out, { recursive: true })
const only = process.argv.slice(2)
const want = (n) => !only.length || only.includes(n)
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
const problems = []
async function open(query, width, height, scale = 1) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale })
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text().slice(0, 1500)))
  page.on('pageerror', (e) => problems.push(String(e)))
  await page.goto(`http://127.0.0.1:5180/${query}`)
  await page.waitForSelector('html[data-ready]', { state: 'attached', timeout: 30000 })
  return page
}
const settle = (page) => page.waitForTimeout(350)
const beside = async (name, png, ref) => {
  const box = { left: 0, top: 0, width: 1080, height: 1080 }
  const mine = await sharp(png).resize(1080, 1080).toBuffer()
  const theirs = await sharp(join(root, 'design', ref)).extract(box).toBuffer()
  await sharp({ create: { width: 2160, height: 1080, channels: 3, background: '#fff' } })
    .composite([{ input: theirs, left: 0, top: 0 }, { input: mine, left: 1080, top: 0 }]).png().toFile(join(out, `${name}.png`))
}
try {
  for (const [name, stage, ref] of [['a', 3, 'style-a-app.jpg'], ['c', 2, 'style-c-motion.jpg']]) {
    if (!want(name)) continue
    const page = await open(`?still=${name}`, 1080, 1080)
    await page.evaluate(([i, c]) => { sun.holdGlobe(i); if (c) Object.assign(sun.paint, { stroke: 1, mirror: 1, bloom: 1 }) }, [stage, name === 'c'])
    await settle(page)
    const png = await page.screenshot()
    await sharp(png).toFile(join(out, `${name}-only.png`))
    await beside(name, png, ref)
    await page.close()
  }
  for (const [name, hold] of [['globe-stages', 'holdGlobe'], ['photo-stages', 'holdPhoto']]) {
    if (!want(name)) continue
    const photo = name === 'photo-stages'
    const page = await open(`?still=${photo ? 'photo' : 'c'}`, 1080, photo ? 800 : 1080)
    const tiles = []
    for (let i = 0; i < 4; i++) {
      await page.evaluate(([h, n]) => sun[h](n), [hold, i])
      await settle(page)
      tiles.push({ input: await sharp(await page.screenshot()).resize(1000).toBuffer(), left: (i % 2) * 1000, top: Math.floor(i / 2) * (photo ? 741 : 1000) })
    }
    await sharp({ create: { width: 2000, height: photo ? 1482 : 2000, channels: 3, background: '#fff' } }).composite(tiles).png().toFile(join(out, `${name}.png`))
    await page.close()
  }
  if (want('page')) {
    const page = await open('?debug', 1728, 1080, 2)
    await page.evaluate(() => { sun.holdGlobe(3); sun.holdPhoto(3) })
    await settle(page)
    await page.screenshot({ path: join(out, 'page.png') })
    await page.close()
  }
} finally {
  await browser.close()
  if (problems.length) console.log([...new Set(problems)].join('\n---\n'))
}
