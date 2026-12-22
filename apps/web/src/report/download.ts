const dataUrl = async (url: string) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`could not read ${url}`)
  const b = await r.blob()
  return new Promise<string>((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.onerror = () => no(f.error); f.readAsDataURL(b) })
}
const escape = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

/** The @font-face rules the text really needs, with the fonts inside them. */
async function fonts(text: string) {
  const points = [...new Set(text)].map((c) => c.codePointAt(0)!), rules: Promise<string>[] = []
  for (const sheet of document.styleSheets) for (const rule of sheet.cssRules) {
    if (!(rule instanceof CSSFontFaceRule)) continue
    const range = rule.style.getPropertyValue('unicode-range')
    const used = !range || range.split(',').some((r) => { const [a, b] = r.trim().slice(2).split('-').map((h) => parseInt(h, 16)); return points.some((p) => p >= a && p <= (b ?? a)) })
    const url = /url\("?([^")]+\.woff2[^")]*)"?\)/.exec(rule.style.getPropertyValue('src'))?.[1]
    if (used && url) rules.push(dataUrl(new URL(url, sheet.href ?? document.baseURI).href).then((d) => `@font-face{font-family:${rule.style.getPropertyValue('font-family')};font-weight:${rule.style.getPropertyValue('font-weight')};src:url(${d}) format('woff2')${range ? `;unicode-range:${range}` : ''}}`))
  }
  return (await Promise.all(rules)).join('\n')
}

/** The same pages as one file that needs nothing else, now or in ten years. */
export async function download(pages: HTMLElement, css: string, title: string) {
  const copy = pages.cloneNode(true) as HTMLElement
  copy.removeAttribute('style')
  const cache = new Map<string, Promise<string>>()
  await Promise.all([...copy.querySelectorAll('img')].map(async (i) => { if (!cache.has(i.src)) cache.set(i.src, dataUrl(i.src)); i.src = await cache.get(i.src)! }))
  const filters = document.querySelector('.hidden-svg')?.outerHTML ?? ''
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=840"><title>${escape(title)}</title><style>${await fonts(pages.textContent ?? '')}\n${css}</style></head><body>${filters}${copy.outerHTML}</body></html>`
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([html], { type: 'text/html' }))
  a.href = url; a.download = `${title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')}.html`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
