import { forgetSaved } from '../live'
import { useState } from 'react'
import { Credits } from './Credits'
import { KNOBS, remember, STYLE, useUI } from '../scene/state'

export function Settings() {
  const { metric, quality, knobs, set, reset } = useUI()
  const units = (m: boolean) => { useUI.setState({ metric: m }); remember('units', m ? 'metric' : 'us') }
  const paint = (q: typeof quality) => { useUI.setState({ quality: q, qualityChosen: true }); useUI.getState().set('scale', 1); remember('quality', q) }
  const [credits, setCredits] = useState(false), [cleared, setCleared] = useState(false)
  return <>
    <details className="settings">
      <summary>Settings</summary>
      <div>
        <fieldset><legend>Units</legend>
          <label><input type="radio" name="units" checked={!metric} onChange={() => units(false)} /> °F, miles</label>
          <label><input type="radio" name="units" checked={metric} onChange={() => units(true)} /> °C, kilometers</label>
        </fieldset>
        <fieldset><legend>Paint</legend>
          <label><input type="radio" name="paint" checked={quality === 'high'} onChange={() => paint('high')} /> Full detail</label>
          <label><input type="radio" name="paint" checked={quality === 'low'} onChange={() => paint('low')} /> Lighter, for phones and older laptops</label>
        </fieldset>
        <details className="advanced">
          <summary>Advanced</summary>
          <p>Change how the paint behaves. Your changes are kept on this device.</p>
          {STYLE.map((k) => {
            const [, min, max, step, label] = KNOBS[k]
            return <label key={k}><span>{label}</span><input type="range" min={min} max={max} step={step} value={knobs[k]} onChange={(e) => set(k, +e.target.value)} /><output>{knobs[k].toFixed(2)}</output></label>
          })}
          <button className="link" onClick={reset}>Back to the original look</button>
        </details>
        <p className="keys">Keys: arrows turn the globe, + and - zoom, Esc goes back.</p>
        <button className="link" onClick={() => void forgetSaved().then(() => setCleared(true))}>{cleared ? 'Cleared' : 'Clear saved photos and weather'}</button>
        <button className="link" onClick={() => setCredits(true)}>Credits and sources</button>
      </div>
    </details>
    {credits && <Credits onClose={() => setCredits(false)} />}
  </>
}
