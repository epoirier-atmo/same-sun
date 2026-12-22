/** Even-odd scanline fill of GeoJSON polygons into an equirectangular mask. */
export function fill(mask, W, H, features, value) {
  for (const f of features) {
    if (!f.geometry) continue
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates]
    for (const rings of polys) {
      const rows = new Map()
      for (const ring of rings)
        for (let i = 0; i < ring.length - 1; i++) {
          let x0 = ((ring[i][0] + 180) / 360) * W, y0 = ((90 - ring[i][1]) / 180) * H - 0.5
          let x1 = ((ring[i + 1][0] + 180) / 360) * W, y1 = ((90 - ring[i + 1][1]) / 180) * H - 0.5
          if (y0 === y1) continue
          if (y0 > y1) [x0, y0, x1, y1] = [x1, y1, x0, y0]
          for (let y = Math.max(0, Math.ceil(y0)); y < y1 && y < H; y++) {
            const x = x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)
            if (!rows.has(y)) rows.set(y, [])
            rows.get(y).push(x)
          }
        }
      for (const [y, xs] of rows) {
        xs.sort((a, b) => a - b)
        for (let i = 0; i + 1 < xs.length; i += 2)
          for (let x = Math.max(0, Math.round(xs[i])); x < Math.min(W, Math.round(xs[i + 1])); x++) mask[y * W + x] = value
      }
    }
  }
}
