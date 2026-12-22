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
    generateBundle(_, bundle) {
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
