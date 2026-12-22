import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))
// data/build/web is made by `npm run setup` and served as static files.
const data = here('../../data/build/web')

/** One short name for this exact set of data files. */
function fingerprint() {
  const h = createHash('sha256')
  if (existsSync(data)) for (const f of (readdirSync(data, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name)).sort()) h.update(f.slice(data.length)).update(readFileSync(f))
  return h.digest('hex').slice(0, 10)
}
/** Adds the service worker, and the licenses of the software that ends up in the bundle. */
function extras(version: string): Plugin {
  return {
    name: 'same-sun-extras', apply: 'build',
    transformIndexHtml(html) {
      const tag = (property: string, content: string) => ({ tag: 'meta', attrs: { property, content }, injectTo: 'head' as const })
      // Link previews need a full address, which only the deploy workflow knows.
      const site = process.env.SITE_URL?.replace(/\/*$/, '/')
      return { html, tags: [
        { tag: 'link', attrs: { rel: 'manifest', href: './manifest.webmanifest' }, injectTo: 'head' as const },
        tag('og:title', 'Same Sun'), tag('og:type', 'website'), tag('og:description', 'A watercolor globe of the places that share your latitude.'),
        ...(site ? [tag('og:url', site), tag('og:image', `${site}icons/preview.jpg`), tag('og:image:alt', 'A watercolor globe with one latitude painted around it')] : []),
      ] }
    },
    generateBundle(_, bundle) {
      for (const f of ['192.png', '512.png', 'preview.jpg']) this.emitFile({ type: 'asset', fileName: `icons/${f}`, source: readFileSync(here(`icons/${f}`)) })
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify({
        name: 'Same Sun', short_name: 'Same Sun', description: 'A watercolor globe of the places that share your latitude.', start_url: './', scope: './', display: 'standalone',
        background_color: '#f4f3ee', theme_color: '#f4f3ee', icons: [192, 512].map((n) => ({ src: `icons/${n}.png`, sizes: `${n}x${n}`, type: 'image/png' })),
      }) })
      const files = Object.keys(bundle).filter((f) => /\.(js|css)$/.test(f))
      const latin = Object.keys(bundle).filter((f) => /-latin-\d+-normal.*\.woff2$/.test(f))
      const app = createHash('sha256').update(files.sort().join()).update(version).digest('hex').slice(0, 10)
      const worker = readFileSync(here('sw.js'), 'utf8').replace('__VERSION__', app).replace('__SHELL__', JSON.stringify(['./', ...files, ...latin]))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker })
      const names = Object.keys(JSON.parse(readFileSync(here('package.json'), 'utf8')).dependencies).filter((n) => !n.startsWith('@same-sun/'))
      const text = names.map((n) => {
        const dir = [here(`node_modules/${n}`), here(`../../node_modules/${n}`)].find(existsSync)!
        const { version: v, license, homepage } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
        const file = readdirSync(dir).find((f) => /^licen[sc]e/i.test(f))
        return `${n} ${v}\n${typeof license === 'string' ? license : ''}\n${homepage ?? ''}\n\n${file ? readFileSync(join(dir, file), 'utf8').trim() : ''}`
      })
      this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: text.join(`\n\n${'='.repeat(72)}\n\n`) })
    },
  }
}

export default defineConfig(({ command }) => {
  const version = command === 'build' ? fingerprint() : ''
  return {
    base: './', // relative paths, so the site works under /same-sun/ or anywhere else
    plugins: [react(), extras(version)],
    publicDir: data,
    define: { __VERSION__: JSON.stringify(version), __SAMPLE__: JSON.stringify(command === 'serve' ? `/@fs${here('../../data/build/sample-photo.jpg')}` : '') },
  }
})
