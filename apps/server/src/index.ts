// Optional, for local use only. Serves the built site the way GitHub Pages
// does: static files under /same-sun/, compressed. The app never needs it.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import compress from '@fastify/compress'
import files from '@fastify/static'
import Fastify from 'fastify'

const root = fileURLToPath(new URL('../../web/dist', import.meta.url))
if (!existsSync(root)) { console.error('Nothing built yet. Run: npm run build'); process.exit(1) }
const app = Fastify()
await app.register(compress, { encodings: ['gzip'] })
await app.register(files, { root, prefix: '/same-sun/', cacheControl: true, maxAge: '10m' })
app.get('/', (_, reply) => reply.redirect('/same-sun/'))
app.get('/same-sun', (_, reply) => reply.redirect('/same-sun/'))
const port = Number(process.env.PORT) || 5181
await app.listen({ port, host: '127.0.0.1' })
console.log(`Same Sun, as built: http://127.0.0.1:${port}/same-sun/`)
