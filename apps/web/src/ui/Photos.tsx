import type { Photo as Shot } from '@same-sun/core'
import { useLayoutEffect, useRef, useState } from 'react'
import { type Live, why } from '../live'
import { recall, remember } from '../scene/state'
import { calm } from '../scene/timelines'
import { Photo } from './Photo'
import { besideIt, Shut } from './Shut'

const readHidden = () => { try { const v = JSON.parse(recall('hidden') ?? '[]'); return new Set<string>(Array.isArray(v) ? v : []) } catch { return new Set<string>() } }

export function License({ p }: { p: Shot }) {
  return p.licenseUrl ? <a className="license" href={p.licenseUrl} target="_blank" rel="noreferrer">{p.license}</a> : <>{p.license}</>
}
/** A wide photo takes the large frame. */
function arrange(photos: Shot[]) {
  const i = photos.slice(0, 4).findIndex((p) => p.width / p.height >= 1.2)
  return i > 0 ? [photos[i], ...photos.filter((_, j) => j !== i)] : photos
}

export function Photos({ live, near, again }: { live: Live<Shot[]>; near: boolean; again: () => void }) {
  const [hidden, setHidden] = useState(readHidden)
  const [broken, setBroken] = useState<Set<string>>(new Set())
  const [at, setAt] = useState<number | null>(null)
  const hide = (next: Set<string>) => { setHidden(next); remember('hidden', JSON.stringify([...next])) }
  const all = live.state === 'ready' ? live.value : []
  const out = all.filter((p) => hidden.has(p.page)).length
  const shown = arrange(all.filter((p) => !hidden.has(p.page) && !broken.has(p.page)))
  const lost = live.state === 'failed' || (all.length > out && !shown.length)
  const back = out > 0 && <button className="inline" onClick={() => hide(new Set([...hidden].filter((h) => !all.some((p) => p.page === h))))}>Show {out === 1 ? 'the hidden photo' : `${out} hidden photos`} again</button>
  const retry = () => { setBroken(new Set()); again() }
  if (lost) return <p className="note" role="status">Photos {why()} <button className="inline" onClick={retry}>Try again</button></p>
  if (live.state === 'ready' && !shown.length) return <p className="note">{out ? back : 'No freely licensed photos were found for this place.'}</p>
  const strip = shown.slice(0, 3)
  return (
    <div className="photos">
      <div className={`strip n${strip.length || 3}`}>
        {live.state === 'loading' && <p className="note" role="status">Looking for photos</p>}
        {strip.map((p, i) => (
          <button key={i} onClick={() => setAt(i)} aria-label={`Look closer: ${p.caption ?? p.title}`}>
            <Photo photo={p} seed={i + 1} delay={0.9 + i * 0.15} onFail={() => setBroken((b) => new Set(b).add(p.page))} />
          </button>
        ))}
      </div>
      {strip.length > 0 && <p className="credit">
        {near ? 'Taken nearby. Photos: ' : 'Photos: '}{strip.map((p, i) => <span key={p.page}>{i > 0 && ', '}<a href={p.page} target="_blank" rel="noreferrer">{p.author}</a> (<License p={p} />)</span>)}.
        {shown.length > 3 && <> <button className="inline" onClick={() => setAt(0)}>See all {shown.length}</button></>}{out > 0 && <> {back}</>}
      </p>}
      {at !== null && shown.length > 0 && <Closer photos={shown} at={Math.min(at, shown.length - 1)} go={setAt} onHide={(p) => hide(new Set(hidden).add(p.page))} onFail={(p) => setBroken((b) => new Set(b).add(p.page))} />}
    </div>
  )
}

/** All the photos side by side in one reel, so a finger, a trackpad and the buttons move them the same way. Nothing around it changes size. */
function Closer({ photos, at, go, onHide, onFail }: { photos: Shot[]; at: number; go: (i: number | null) => void; onHide: (p: Shot) => void; onFail: (p: Shot) => void }) {
  const box = useRef<HTMLDialogElement>(null), reel = useRef<HTMLDivElement>(null), page = useRef(photos[at].page), p = photos[at], n = photos.length
  const place = (i: number, smooth = false) => { const r = reel.current; r?.scrollTo({ left: i * r.clientWidth, behavior: smooth && !calm() ? 'smooth' : 'instant' }) }
  useLayoutEffect(() => {
    box.current?.showModal(); reel.current?.focus({ preventScroll: true }); place(at)
    const watch = new ResizeObserver(() => place(now.current))
    watch.observe(reel.current!)
    return () => watch.disconnect()
  }, [])
  const now = useRef(at)
  now.current = at
  // When a photo is hidden or fails to load, stay with the one being looked at.
  useLayoutEffect(() => {
    const i = photos.findIndex((q) => q.page === page.current), next = i < 0 ? at : i
    page.current = photos[next].page
    place(next)
    if (next !== at) go(next)
  }, [photos.map((q) => q.page).join()])
  const scrolled = () => {
    const r = reel.current!, i = Math.max(0, Math.min(n - 1, Math.round(r.scrollLeft / r.clientWidth)))
    if (r.clientWidth && i !== at) { page.current = photos[i].page; go(i) }
  }
  const step = (d: number) => { const i = at + d; if (i >= 0 && i < n) place(i, true) }
  return (
    <dialog ref={box} className="closer" aria-label="Photo" onClick={besideIt} onClose={() => go(null)} onKeyDown={(e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); step(e.key === 'ArrowRight' ? 1 : -1) } }}>
      <Shut onClick={() => box.current?.close()} />
      <div className="reel" ref={reel} tabIndex={-1} onScroll={scrolled}>
        {photos.map((q, i) => <div className="slide" key={q.page} aria-hidden={i !== at}><div className="frame" style={{ '--shape': q.width / q.height } as React.CSSProperties}>{Math.abs(i - at) < 2 && <Photo photo={q} seed={9 + i} onFail={() => onFail(q)} />}</div></div>)}
      </div>
      <div className="about" aria-live="polite"><p>{p.caption ?? p.title.replaceAll('_', ' ')}</p>
        <p className="note">By {p.author}, <License p={p} />. <a href={p.page} target="_blank" rel="noreferrer">See it on Wikimedia Commons</a></p></div>
      <div className="turn">
        {n > 1 && <><button aria-label="Previous photo" disabled={at === 0} onClick={() => step(-1)}><Arrow d="M15 5l-7 7 7 7" /></button><span>{at + 1} of {n}</span><button aria-label="Next photo" disabled={at === n - 1} onClick={() => step(1)}><Arrow d="M9 5l7 7-7 7" /></button></>}
        <button className="hide" onClick={() => onHide(p)}>Hide this photo</button>
      </div>
    </dialog>
  )
}
const Arrow = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
