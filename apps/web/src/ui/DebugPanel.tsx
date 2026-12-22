import { KNOBS, type Knob, useUI } from '../scene/state'
import { holdGlobe, paintGlobe, paintLine, rewet } from '../scene/timelines'

const GLOBE = ['Pencil, first drop', 'Wet and running', 'Fully wet', 'Dry']

export function DebugPanel() {
  const { debug, quality, knobs, stats, auto, set, reset } = useUI()
  if (!debug) return null
  return (
    <aside className="debug" aria-label="Debug panel">
      <p className="stat">
        <b>{stats.fps.toFixed(0)} fps</b> slowest {stats.worst.toFixed(0)} ms
        {stats.gpu !== null && <>, GPU {stats.gpu.toFixed(1)} ms</>}
        <br />{stats.size} px, {quality} quality
      </p>
      <h2>Play</h2>
      <div className="row">
        <button onClick={paintGlobe}>Paint globe</button>
        <button onClick={rewet}>Wet, then dry</button>
        <button onClick={() => paintLine()}>Bloom and line</button>
        <button onClick={() => useUI.setState({ auto: !auto })}>{auto ? 'Stop turning' : 'Turn'}</button>
      </div>
      <h2>Hold the globe at</h2>
      <div className="row">{GLOBE.map((n, i) => <button key={n} onClick={() => holdGlobe(i)}>{n}</button>)}</div>
      <h2>Paint <button className="link" onClick={reset}>Reset</button></h2>
      {(Object.keys(KNOBS) as Knob[]).map((k) => {
        const [, min, max, step, label] = KNOBS[k]
        return (
          <label key={k}>
            <span>{label}</span>
            <input type="range" min={min} max={max} step={step} value={knobs[k]} onChange={(e) => set(k, +e.target.value)} />
            <output>{knobs[k].toFixed(2)}</output>
          </label>
        )
      })}
    </aside>
  )
}
