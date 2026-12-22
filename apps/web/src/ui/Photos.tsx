import type { Photo as Shot } from '@same-sun/core'
import { useEffect, useRef, useState } from 'react'
import { type Live, why } from '../live'
import { recall, remember } from '../scene/state'
import { Photo } from './Photo'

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

function Closer({ photos, at, go, onHide, onFail }: { photos: Shot[]; at: number; go: (i: number | null) => void; onHide: (p: Shot) => void; onFail: (p: Shot) => void }) {
  const box = useRef<HTMLDialogElement>(null), p = photos[at], n = photos.length
  useEffect(() => { box.current?.showModal() }, [])
  const step = (d: number) => go((at + d + n) % n)
  return (
    <dialog ref={box} className="closer" aria-label="Photo" onClose={() => go(null)} onKeyDown={(e) => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1) }}>
      <div className="frame" style={{ '--shape': p.width / p.height } as React.CSSProperties}><Photo photo={p} seed={9} onFail={() => onFail(p)} /></div>
      <p className="about">{p.caption ?? p.title.replaceAll('_', ' ')}</p>
      <p className="note">By {p.author}, <License p={p} />. <a href={p.page} target="_blank" rel="noreferrer">See it on Wikimedia Commons</a></p>
      <p className="actions">
        {n > 1 && <><button onClick={() => step(-1)}>Previous</button><button onClick={() => step(1)}>Next</button></>}
        <button onClick={() => onHide(p)}>Hide this photo</button>
        <button className="main" onClick={() => box.current?.close()}>Close</button>
        {n > 1 && <span>{at + 1} of {n}</span>}
      </p>
    </dialog>
  )
}
