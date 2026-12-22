import { Canvas } from '@react-three/fiber'
import { formatLat } from '@same-sun/core'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { nudge } from './land/land'
import { atlas, follow, open as openPlace, showLine, untell, useJourney } from './journey'
import { Globe } from './scene/Globe'
import { sheet } from './scene/layout'
import { paint, still, useUI } from './scene/state'
import { calm, hurry, paintGlobe, turn } from './scene/timelines'
import { PaintFilters } from './ui/Charts'
import { DebugPanel } from './ui/DebugPanel'
import { Photo } from './ui/Photo'
import { Labels } from './ui/Labels'
import { Line } from './ui/Line'
import { Compare } from './ui/Compare'
import { Relatives } from './ui/Relatives'
import { Walk } from './ui/Walk'
import { Land } from './ui/Land'
import { PlacePage } from './ui/PlacePage'
import { Shut } from './ui/Shut'
import { Search } from './ui/Search'
import { Settings } from './ui/Settings'
import { useYear } from './ui/Year'

// Only loaded when someone asks for them.
const Made = lazy(() => import('./ui/Made').then((m) => ({ default: m.Made })))
const Report = lazy(() => import('./report/Report').then((m) => ({ default: m.Report })))

/** Without WebGL 2 there is no globe, but every word and number still works. */
const canPaint = (() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })()

/** Escape closes what is on top, then goes back to the line. */
function stepBack() {
  if (document.querySelector('dialog[open]')) return // closes itself
  const open = document.querySelector<HTMLDetailsElement>('main > details[open], .why[open]'), { view } = useJourney.getState()
  if (open) { open.open = false; open.querySelector('summary')?.focus() }
  else if (useYear.getState().open && view === 'line') useYear.setState({ open: false })
  else goBack()
}
/** Leaves the view on top, by Escape or by its X. */
function goBack() {
  const { view, focus } = useJourney.getState()
  if (view === 'made') untell()
  else if (view === 'land' && focus) openPlace(focus)
  else if (view !== 'opening' && view !== 'line') showLine()
}
const TURNS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

export function App() {
  const view = useJourney((s) => s.view), error = useJourney((s) => s.error)
  const quality = useUI((s) => s.quality), failed = useUI((s) => s.failed), close = useUI((s) => s.close)
  const started = useRef(false), tucked = useUI((s) => s.tucked), leaving = useUI((s) => s.leaving), origin = useJourney((s) => s.origin), focus = useJourney((s) => s.focus)
  // A new page starts at the top, and the globe eases back to its full size.
  useLayoutEffect(() => { if (scrollY > 0) { sheet.glide = true; scrollTo(0, 0) } }, [view, origin?.id, focus?.id])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      hurry()
      if (e.key === 'Escape' && !(e.target instanceof HTMLInputElement && e.target.closest('.search'))) stepBack() // the search field has its own Escape
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      // The globe has the arrow keys unless something else is in use.
      const free = document.activeElement === document.body || document.activeElement?.classList.contains('turner'), { view } = useJourney.getState()
      if (view === 'land' && !(e.target instanceof HTMLInputElement)) {
        if (TURNS[e.key]) { e.preventDefault(); nudge(...TURNS[e.key], 1) }
        if (e.key === '+' || e.key === '=') nudge(0, 0, 1.5)
        if (e.key === '-') nudge(0, 0, 1 / 1.5)
      }
      if (free && ['opening', 'line', 'place'].includes(view)) {
        if (TURNS[e.key]) { e.preventDefault(); turn(...TURNS[e.key], 1) }
        if (e.key === '+' || e.key === '=') turn(0, 0, 1.25)
        if (e.key === '-') turn(0, 0, 0.8)
      }
      if (e.key === 'd' || e.key === 'D') useUI.setState((s) => ({ debug: !s.debug }))
    }
    const go = () => void follow()
    addEventListener('keydown', key, true) // before the search field reacts, so a new trip is not hurried
    addEventListener('popstate', go)
    return () => { removeEventListener('keydown', key, true); removeEventListener('popstate', go) }
  }, [])
  const ready = useCallback(() => {
    document.documentElement.dataset.ready = 'true'
    if (still || started.current) return // switching quality must not start the show again
    started.current = true
    if (location.hash.length > 1) { Object.assign(paint, { pencil: 1, reveal: 1, wet: 0 }); void follow() } else paintGlobe()
    // Once the globe is in, fetch what typing will need.
    setTimeout(() => void atlas.warm().catch(() => {}), 2500)
  }, [])
  useEffect(() => { if (!canPaint) ready() }, [ready])
  return (
    <>
      {canPaint && <div className="stage"><Canvas className="sheet" flat linear dpr={quality === 'low' ? [1, 1.25] : [1, 2]} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }} resize={{ debounce: 0 }}>
        <Globe onReady={ready} />
      </Canvas></div>}
      {import.meta.env.DEV && still === 'photo' && <div className="sample"><Photo seed={1} onFail={() => console.error('Run npm run setup for the sample photo')} photo={{ src: __SAMPLE__, title: 'Sample', page: '', width: 1024, height: 683, author: 'danielbuechele', license: 'CC BY 2.0', licenseUrl: null, caption: null }} /></div>}
      <div className="probe" aria-hidden="true" /><div className="brow" aria-hidden="true" />
      {!still && <>
        <PaintFilters />
        <Labels />
        {(view === 'opening' || view === 'line') && <div className="turner" tabIndex={0} role="group" aria-label="Globe. Arrow keys turn it, plus and minus zoom." />}
        {['place', 'compare', 'relatives', 'walk', 'land', 'made'].includes(view) && <Shut className="leave" onClick={goBack} />}
        <main className={`${view}${close ? ' close' : ''}${tucked ? ' tucked' : ''}${leaving ? ' leaving' : ''}`}>
          {view === 'opening' && <h1 className="title">Same Sun</h1>}
          <Search />
          {origin && ['line', 'place', 'compare', 'relatives'].includes(view) && <button className="mini" tabIndex={tucked ? 0 : -1} aria-hidden={!tucked} title="Bring the globe back" onClick={() => scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })}>{view === 'line' ? formatLat(origin.lat) : view === 'place' ? focus?.name : <span className="for-readers">Bring the globe back</span>}</button>}
          {view === 'line' && <Line />}
          {view === 'place' && <PlacePage />}
          {view === 'compare' && <Compare />}
          {view === 'relatives' && <Relatives />}
          {view === 'walk' && <Walk />}
          {view === 'land' && <Land />}
          {view === 'made' && <Suspense fallback={null}><Made /></Suspense>}
          {view === 'opening' && error && <p className="oops" role="alert">{error}</p>}
          {!canPaint && ['opening', 'line', 'place', 'walk'].includes(view) && <p className="oops unpainted" role="alert">This browser cannot paint the globe, which needs WebGL 2. Search and places still work.</p>}
          {failed && <p className="oops" role="alert">The globe could not be loaded. Check your connection and reload the page.</p>}
          <Settings />
        </main>
        {view === 'report' && <Suspense fallback={<div className="desk"><p className="making">Getting out the paper</p></div>}><Report /></Suspense>}
      </>}
      <DebugPanel />
    </>
  )
}
