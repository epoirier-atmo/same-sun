// Paints the app icon and the link preview with the app's own globe.
// Needs `npm run dev` in another terminal. Run: node scripts/icons.mjs
import { join } from 'node:path'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { root } from './lib/download.mjs'

const out = join(root, 'apps/web/icons')
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] })
/** The globe alone, dry, with its line. Small icons need a bolder line. */
async function globe(width, height, line) {
  const page = await browser.newPage({ viewport: { width, height } })
  await page.goto('http://127.0.0.1:5180/?still=a')
  await page.waitForSelector('html[data-ready]', { state: 'attached' })
  await page.evaluate((n) => { sun.holdGlobe(3); Object.assign(sun.paint, { stroke: 1, mirror: 0, bloom: 1 }); sun.useUI.getState().set('line', n) }, line)
  await page.waitForTimeout(600)
  const png = await page.screenshot()
  await page.close()
  return png
}
const [bold, fine] = [await globe(1080, 1080, 3), await globe(1080, 1080, 1.8)]
// The globe fills the icon, with a little paper around it.
const crop = (png) => sharp(png).extract({ left: 60, top: 60, width: 960, height: 960 })
for (const n of [64]) await crop(bold).resize(n, n).png({ palette: true }).toFile(join(out, `${n}.png`))
for (const n of [180, 192, 512]) await crop(fine).resize(n, n).png({ palette: true, quality: 90 }).toFile(join(out, `${n}.png`))
await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#f4f3ee' } })
  .composite([{ input: await sharp(fine).resize(630, 630).toBuffer(), left: 285, top: 0 }]).jpeg({ quality: 84 }).toFile(join(out, 'preview.jpg'))
await browser.close()
