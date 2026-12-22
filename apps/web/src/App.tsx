import { Canvas } from '@react-three/fiber'
import { lazy, Suspense, useCallback, useEffect, useRef } from 'react'
import { atlas, follow, useJourney } from './journey'
import { Globe } from './scene/Globe'
import { paint, still, useUI } from './scene/state'
import { hurry, paintGlobe } from './scene/timelines'
import { PaintFilters } from './ui/Charts'
import { DebugPanel } from './ui/DebugPanel'
import { Photo } from './ui/Photo'
import { Labels } from './ui/Labels'
import { Line } from './ui/Line'
import { Compare } from './ui/Compare'
import { Relatives } from './ui/Relatives'
import { Walk } from './ui/Walk'
import { PlacePage } from './ui/PlacePage'
import { Search } from './ui/Search'
import { Settings } from './ui/Settings'

// Only loaded when someone asks for a report.
const Report = lazy(() => import('./report/Report').then((m) => ({ default: m.Report })))

export function App() {
  const view = useJourney((s) => s.view), error = useJourney((s) => s.error)
  const quality = useUI((s) => s.quality), failed = useUI((s) => s.failed), close = useUI((s) => s.close)
  const started = useRef(false)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      hurry()
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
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
  return (
    <>
      <Canvas className="sheet" flat linear dpr={quality === 'low' ? [1, 1.25] : [1, 2]} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }} resize={{ debounce: 0 }}>
        <Globe onReady={ready} />
      </Canvas>
      {import.meta.env.DEV && still === 'photo' && <div className="sample"><Photo seed={1} onFail={() => console.error('Run npm run setup for the sample photo')} photo={{ src: __SAMPLE__, title: 'Sample', page: '', width: 1024, height: 683, author: 'danielbuechele', license: 'CC BY 2.0', licenseUrl: null, caption: null }} /></div>}
      {!still && <>
        <PaintFilters />
        <Labels />
        <main className={`${view}${close ? ' close' : ''}`}>
          {view === 'opening' && <h1 className="title">Same Sun</h1>}
          <Search />
          {view === 'line' && <Line />}
          {view === 'place' && <PlacePage />}
          {view === 'compare' && <Compare />}
          {view === 'relatives' && <Relatives />}
          {view === 'walk' && <Walk />}
          {view === 'opening' && error && <p className="oops" role="alert">{error}</p>}
          {failed && <p className="oops" role="alert">The globe could not be loaded. Check your connection and reload the page.</p>}
          <Settings />
        </main>
        {view === 'report' && <Suspense fallback={<div className="desk"><p className="making">Getting out the paper</p></div>}><Report /></Suspense>}
      </>}
      <DebugPanel />
    </>
  )
}
