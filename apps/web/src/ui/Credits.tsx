import { useEffect, useRef } from 'react'
import { asset } from '../scene/state'

const BY = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'], SA = ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/']
const SOURCES: { what: string; who: string; url: string; terms: string[]; note?: string }[] = [
  { what: 'Cities and towns', who: 'GeoNames', url: 'https://www.geonames.org/', terms: BY, note: 'Trimmed, and split by latitude and by name.' },
  { what: 'Monthly climate and climate types, 1991 to 2020', who: 'Beck and others, Scientific Data 10, 724 (2023)', url: 'https://www.gloh2o.org/koppen/', terms: BY, note: 'Read at the position of each place, and painted on the globe in our own colors.' },
  { what: 'Coastlines, lakes, mountains, deserts, seas and ice', who: 'Natural Earth', url: 'https://www.naturalearthdata.com/', terms: ['Public domain'] },
  { what: 'Elevation and sea depth', who: 'NOAA, ETOPO 2022', url: 'https://www.ncei.noaa.gov/products/etopo-global-relief-model', terms: ['US government data'] },
  { what: 'Weather', who: 'Open-Meteo.com', url: 'https://open-meteo.com/', terms: BY },
  { what: 'Descriptions and landmarks', who: 'Wikipedia', url: 'https://en.wikipedia.org/', terms: SA, note: 'Shortened to the first sentences. Each one links to its article and authors.' },
  { what: 'Photos', who: 'Wikimedia Commons', url: 'https://commons.wikimedia.org/', terms: ['A license for each photo'], note: 'Photographer and license are listed with every photo. Photos are cropped, given a torn edge, and painted while they arrive.' },
  { what: 'Sun and daylight', who: 'NOAA solar calculator formulas', url: 'https://gml.noaa.gov/grad/solcalc/', terms: ['Calculated in your browser'] },
  { what: 'Averia Serif Libre, by Dan Sayers', who: 'Google Fonts', url: 'https://fonts.google.com/specimen/Averia+Serif+Libre', terms: ['SIL Open Font License 1.1', 'https://openfontlicense.org/'] },
  { what: 'Alegreya Sans, by Juan Pablo del Peral', who: 'Google Fonts', url: 'https://fonts.google.com/specimen/Alegreya+Sans', terms: ['SIL Open Font License 1.1', 'https://openfontlicense.org/'] },
]
const Out = ({ to, children }: { to: string; children: React.ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>

export function Credits({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { box.current?.showModal() }, [])
  return (
    <dialog ref={box} className="credits" aria-labelledby="credits" onClose={onClose}>
      <h1 id="credits" tabIndex={-1} autoFocus>Credits and sources</h1>
      <p>Same Sun is a free, non-commercial project. Its code is on <Out to="https://github.com/epoirier-atmo/same-sun">GitHub</Out> under the MIT license. Everything below belongs to the people who made it.</p>
      <ul>{SOURCES.map((s) => <li key={s.what}><b>{s.what}</b><br /><Out to={s.url}>{s.who}</Out>. {s.terms[1] ? <Out to={s.terms[1]}>{s.terms[0]}</Out> : s.terms[0]}.{s.note && ` ${s.note}`}</li>)}</ul>
      <p>None of them endorse this project. Software used here keeps its own licenses: <a href={asset('licenses.txt')} target="_blank" rel="noreferrer">read them</a>.</p>
      <h2>What leaves your browser</h2>
      <p>There are no accounts, cookies or trackers. Your browser asks Open-Meteo for the weather and Wikimedia for text and photos of the places you open, and Wikipedia for landmarks as you type. They see your IP address, as any website does. Answers are kept in this browser so they are not asked for twice.</p>
      <p className="actions"><button className="main" onClick={() => box.current?.close()}>Close</button></p>
    </dialog>
  )
}
