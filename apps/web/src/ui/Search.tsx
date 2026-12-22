import { formatLat, formatLon, mergeLandmarks, type PlaceName, type Point, regionOf, WIKI_ID } from '@same-sun/core'
import { useEffect, useId, useRef, useState } from 'react'
import { atlas, choose, useJourney } from '../journey'
import { getLandmarks } from '../live'

const TRY = ['Machu Picchu', 'Lake Baikal', '29.65, -82.32']
interface Found { text: string; point: Point | null; places: PlaceName[]; failed?: boolean; /** Wikipedia could not be asked. */ partly?: boolean; asking?: boolean }

export function Search() {
  const { view, origin } = useJourney()
  const [text, setText] = useState('')
  const [found, setFound] = useState<Found | null>(null)
  const [at, setAt] = useState(0)
  const [shown, setShown] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const list = useId()

  useEffect(() => { setText(origin ? [origin.name, origin.country && regionOf(origin)].filter((v, i, a) => v && a.indexOf(v) === i).join(', ') : ''); setShown(false) }, [origin])
  useEffect(() => {
    if (!shown || !text.trim()) { setFound(null); return }
    const stop = new AbortController()
    let stale = false
    atlas.search(text).then(
      (r) => {
        if (stale) return
        const ask = !r.point && text.trim().length > 2
        setFound({ text, ...r, asking: ask }); setAt(0)
        if (ask) timer = setTimeout(() => getLandmarks(text.trim(), stop.signal).then(
          (marks) => {
            if (stale) return
            const places = mergeLandmarks(text, r.places, marks)
            setFound({ text, point: null, places })
            // Someone already moving through the list keeps their place in it.
            setAt((was) => (was > 0 ? Math.max(0, places.indexOf(r.places[was])) : 0))
          },
          () => { if (!stale) setFound({ text, ...r, partly: true }) },
        ), 350)
      },
      () => { if (!stale) setFound({ text, point: null, places: [], failed: true }) },
    )
    let timer: ReturnType<typeof setTimeout>
    return () => { stale = true; clearTimeout(timer); stop.abort() }
  }, [text, shown])

  const options: (PlaceName | Point)[] = found ? (found.point ? [found.point] : found.places) : []
  const pick = (o: PlaceName | Point | undefined) => { if (o) { setShown(false); input.current?.blur(); void choose(o) } }
  const type = (t: string) => { setText(t); setShown(true); input.current?.focus() }
  const open = shown && found !== null && text.trim() !== ''

  if (view !== 'opening' && view !== 'line') return null
  return <>
    <div className={`search ${view}`}>
      <div className="field">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.6" /><path d="M15 15l6 6" /></svg>
        <input
          ref={input} value={text} placeholder="Type a city, landmark or lake" aria-label="Search for a place" autoComplete="off" spellCheck={false}
          role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="list" aria-activedescendant={open && options.length ? `${list}-${at}` : undefined}
          onFocus={(e) => { void atlas.warm().catch(() => {}); if (origin) e.target.select() }}
          onChange={(e) => { setText(e.target.value); setShown(true) }}
          onBlur={() => setShown(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (options.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length) }
            // Only pick from results that belong to the text on screen.
            else if (e.key === 'Enter') { if (found?.text === text) pick(options[at]) }
            else if (e.key === 'Escape') setShown(false)
          }}
        />
      </div>
      {open && (
        <ul id={list} role="listbox" aria-label="Places" onMouseDown={(e) => e.preventDefault()}>
          {options.map((o, i) => (
            <li key={'id' in o ? o.id : 'point'} id={`${list}-${i}`} role="option" aria-selected={i === at} onMouseMove={() => setAt(i)} onClick={() => pick(o)}>
              {'id' in o ? <>
                <span><b>{o.name}</b> {[o.admin !== o.name && o.admin, o.countryName].filter(Boolean).join(', ')}</span><i>{o.id >= WIKI_ID ? 'Wikipedia' : o.kind}</i>
              </> : <><span><b>{formatLat(o.lat)}, {formatLon(o.lon)}</b></span><i>Point on the map</i></>}
            </li>
          ))}
          {!options.length && <li className="none" role="status">{found.failed ? 'The place list could not be loaded. Check your connection.' : found.asking ? 'Looking on Wikipedia' : found.partly ? 'No town, lake or range by that name. Landmarks need a connection.' : 'No place by that name. Try another spelling, or coordinates.'}</li>}
        </ul>
      )}
    </div>
      {view === 'opening' && !open && (
        <p className="try">Try {TRY.map((t, i) => <span key={t}>{i === 2 ? 'or ' : ''}<button onMouseDown={(e) => e.preventDefault()} onClick={() => type(t)}>{t}</button>{i < 2 ? ', ' : ''}</span>)}</p>
      )}
  </>
}
