import { Canvas } from '@react-three/fiber'
import { useCallback, useEffect } from 'react'
import { Globe } from './scene/Globe'
import { still, useUI } from './scene/state'
import { hurry, paintGlobe, photoIn } from './scene/timelines'
import { DebugPanel } from './ui/DebugPanel'

export function App() {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'd' || e.key === 'D') useUI.setState((s) => ({ debug: !s.debug }))
      else hurry()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])
  const ready = useCallback(() => {
    document.documentElement.dataset.ready = 'true'
    if (still) return
    paintGlobe().call(photoIn, [], 4.4)
  }, [])
  return (
    <>
      <Canvas className="sheet" flat linear dpr={[1, 2]} gl={{ antialias: false, alpha: false, powerPreference: 'high-performance' }} resize={{ debounce: 0 }}>
        <Globe onReady={ready} />
      </Canvas>
      {!still && (
        <main>
          <h1>Same Sun</h1>
          <figure>
            <div id="photo-slot" role="img" aria-label="A red and gold pagoda above a wide lake" />
            <figcaption>
              Sample photo: <a href="https://www.flickr.com/photos/danielbuechele/6061409035/">danielbuechele</a>,{' '}
              <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>
            </figcaption>
          </figure>
        </main>
      )}
      <DebugPanel />
    </>
  )
}
