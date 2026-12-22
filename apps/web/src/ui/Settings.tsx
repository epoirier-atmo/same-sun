import { remember, useUI } from '../scene/state'

export function Settings() {
  const { metric, quality } = useUI()
  const units = (m: boolean) => { useUI.setState({ metric: m }); remember('units', m ? 'metric' : 'us') }
  const paint = (q: typeof quality) => { useUI.setState({ quality: q, qualityChosen: true }); useUI.getState().set('scale', 1); remember('quality', q) }
  return (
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
      </div>
    </details>
  )
}
