import type { Photo as Shot } from '@same-sun/core'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { getImage } from '../live'
import { DONE, drawPhoto, photoIn, photoOut, prepare, ratio, type Ready, release, spill, type Stage } from '../scene/photos'

/** Lets scripts/shots.mjs hold every photo at one stage. */
const holding = new Set<(s: Stage) => void>()
export const holdPhotos = (s: Stage) => holding.forEach((h) => h(s))

/** Lets the paint finish leaving after the page it was on has gone. */
function washAway(canvas: HTMLCanvasElement, r: Ready, stage: Stage, seed: number) {
  const at = canvas.getBoundingClientRect(), room = canvas.closest('.panel')?.getBoundingClientRect()
  if (!at.width || !room || at.bottom < room.top || at.top > room.bottom) { release(r); return }
  const ghost = document.createElement('canvas'), ctx = ghost.getContext('2d')!
  ghost.width = canvas.width; ghost.height = canvas.height; ghost.className = 'ghost'
  const cut = (v: number) => `${Math.max(0, v)}px`
  Object.assign(ghost.style, { left: `${at.left}px`, top: `${at.top}px`, width: `${at.width}px`, height: `${at.height}px`, clipPath: `inset(${cut(room.top - at.top)} 0 ${cut(at.bottom - room.bottom)} 0)` })
  const draw = () => { ctx.clearRect(0, 0, ghost.width, ghost.height); drawPhoto(ctx, r, stage, seed) }
  draw()
  document.body.append(ghost)
  photoOut(stage, draw).then(() => { ghost.remove(); release(r) })
}

/** One photo in a torn frame. It fills its parent. A new photo bleeds in over the old one. */
export function Photo({ photo, seed, delay = 0, onFail }: { photo: Shot; seed: number; delay?: number; onFail: () => void }) {
  const slot = useRef<HTMLSpanElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const now = useRef<{ ready: Ready | null; blob: Blob | null; stage: Stage; under: HTMLCanvasElement | null; move: gsap.core.Timeline | null }>({ ready: null, blob: null, stage: { ...DONE }, under: null, move: null })
  const born = useRef(performance.now())

  const draw = () => {
    const el = canvas.current, { ready, stage, under } = now.current, ctx = el?.getContext('2d')
    if (!el || !ctx || !ready) return
    ctx.clearRect(0, 0, el.width, el.height)
    if (under && stage.focus < 1) {
      ctx.globalAlpha = 1 - Math.max(0, stage.focus * 2 - 1)
      ctx.drawImage(under, Math.round((el.width - under.width) / 2), Math.round((el.height - under.height) / 2))
      ctx.globalAlpha = 1
    }
    drawPhoto(ctx, ready, stage, seed)
  }
  const fit = (r: Ready) => {
    const el = canvas.current!, m = spill(r.w, r.h), dpr = ratio()
    el.width = r.w + 2 * m; el.height = r.h + 2 * m
    el.style.width = `${el.width / dpr}px`; el.style.height = `${el.height / dpr}px`
  }
  const measure = () => { const b = slot.current!; return [Math.round(b.clientWidth * ratio()), Math.round(b.clientHeight * ratio())] as const }

  useEffect(() => {
    const stop = new AbortController()
    void (async () => {
      let blob: Blob, next: Ready
      try {
        blob = await getImage(photo.src, stop.signal)
        if (stop.signal.aborted) return
        next = await prepare(blob, ...measure())
      } catch { if (!stop.signal.aborted) onFail(); return }
      if (stop.signal.aborted) { release(next); return }
      const n = now.current
      n.move?.kill()
      if (n.ready) {
        const under = document.createElement('canvas'), el = canvas.current!
        under.width = el.width; under.height = el.height
        under.getContext('2d')!.drawImage(el, 0, 0)
        n.under = under
        release(n.ready)
      }
      Object.assign(n, { ready: next, blob, stage: { ...DONE } })
      fit(next)
      // The first photos wait for the page to settle. Later ones start at once.
      const wait = Math.max(0, delay - (performance.now() - born.current) / 1000)
      n.move = photoIn(n.stage, wait, draw)
      draw()
      void n.move.then(() => { if (n.ready === next) n.under = null })
    })()
    return () => stop.abort()
  }, [photo.src])

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const watch = new ResizeObserver(() => {
      clearTimeout(t)
      t = setTimeout(async () => {
        const n = now.current, [w, h] = slot.current ? measure() : [0, 0]
        if (!n.blob || !n.ready || !w || (n.ready.w === w && n.ready.h === h) || n.move?.isActive()) return
        const was = n.ready, next = await prepare(n.blob, w, h).catch(() => null)
        if (!next) return
        if (n.ready !== was || !canvas.current) { release(next); return }
        release(was); n.ready = next; n.under = null
        fit(next); draw()
      }, 150)
    })
    watch.observe(slot.current!)
    const hold = (s: Stage) => { now.current.move?.kill(); now.current.stage = { ...s }; draw() }
    holding.add(hold)
    return () => { clearTimeout(t); watch.disconnect(); holding.delete(hold) }
  }, [])
  useLayoutEffect(() => {
    const el = canvas.current!
    return () => { const n = now.current; n.move?.kill(); if (n.ready) washAway(el, n.ready, n.stage, seed); n.ready = null }
  }, [])

  return <span className="photo" ref={slot} role="img" aria-label={photo.caption ?? photo.title}><canvas ref={canvas} width={1} height={1} /></span>
}
