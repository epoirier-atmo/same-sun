import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, inflateRawSync } from 'node:zlib'

export const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
export const raw = join(root, 'data/raw')
export const out = join(root, 'data/build')
mkdirSync(raw, { recursive: true })
mkdirSync(out, { recursive: true })
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'))
const headers = { 'User-Agent': `same-sun/0.0 (hobby project${process.env.CONTACT ? `; ${process.env.CONTACT}` : ''})` }

/** Public data servers have busy spells, so wait and try again before giving up. */
async function get(url, range) {
  const host = new URL(url).host
  let r, why
  for (let attempt = 0; attempt < 5; attempt++) {
    if (attempt) {
      const wait = Math.min(60, Number(r?.headers.get('retry-after')) || 3 * 2 ** attempt)
      console.log(`${host} is busy (${why}). Trying again in ${wait} seconds.`)
      await new Promise((done) => setTimeout(done, wait * 1000))
    }
    try {
      r = await fetch(url, { headers: range ? { ...headers, Range: `bytes=${range}` } : headers })
      why = `status ${r.status}`
      if (r.ok || (r.status < 500 && r.status !== 429)) break
    } catch (e) { r = undefined; why = e.cause?.code ?? e.message }
  }
  if (!r?.ok) throw new Error(`Could not download from ${host} (${why}). Finished files are kept, so run setup again later.\n${url}`)
  if (range && r.status !== 206) throw new Error(`${url} no longer allows partial downloads`)
  return { body: Buffer.from(await r.arrayBuffer()), total: Number(r.headers.get('content-range')?.split('/')[1]) }
}

const keep = (path, body) => { writeFileSync(`${path}.part`, body); renameSync(`${path}.part`, path) }

/** Zip members, from the directory at the end of the archive. */
function members(tail, tailStart) {
  const end = tail.lastIndexOf(Buffer.from('504b0506', 'hex'))
  const found = new Map()
  for (let p = tail.readUInt32LE(end + 16) - tailStart; tail.readUInt32LE(p) === 0x02014b50;) {
    const [n, x, c] = [28, 30, 32].map((o) => tail.readUInt16LE(p + o))
    found.set(tail.toString('utf8', p + 46, p + 46 + n), {
      method: tail.readUInt16LE(p + 10), crc: tail.readUInt32LE(p + 16), packed: tail.readUInt32LE(p + 20), at: tail.readUInt32LE(p + 42),
    })
    p += 46 + n + x + c
  }
  return found
}
function unpack(m, local) {
  const start = 30 + local.readUInt16LE(26) + local.readUInt16LE(28)
  const packed = local.subarray(start, start + m.packed)
  const body = m.method === 8 ? inflateRawSync(packed) : packed
  if (crc32(body) !== m.crc) throw new Error('Downloaded file is damaged. Run setup again.')
  return body
}

/** Downloads a file once. */
export async function fetchFile(name, url) {
  const path = join(raw, name)
  if (existsSync(path)) return path
  console.log(`Downloading ${name}`)
  keep(path, (await get(url)).body)
  return path
}

/** Takes one file out of a remote zip. Only that file's bytes are downloaded. */
export async function fetchFromZip(name, url, member) {
  const path = join(raw, name)
  if (existsSync(path)) return path
  console.log(`Downloading ${name}`)
  const { body: tail, total } = await get(url, '-65536')
  const m = members(tail, total - tail.length).get(member)
  if (!m) throw new Error(`${member} is not in ${url}`)
  const { body } = await get(url, `${m.at}-${Math.min(total - 1, m.at + 30 + 1024 + m.packed)}`)
  keep(path, unpack(m, body))
  return path
}
