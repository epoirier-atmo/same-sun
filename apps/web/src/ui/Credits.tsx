import { useEffect, useRef } from 'react'
import { besideIt, Shut } from './Shut'
import { tell } from '../journey'
import { asset } from '../scene/state'

/** Who made this. */
const MAKER = 'epoirier-atmo'

const BY = ['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'], SA = ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/']
const SOURCES: { what: string; who: string; url: string; terms: string[]; note?: string }[] = [
  { what: 'Cities and towns', who: 'GeoNames', url: 'https://www.geonames.org/', terms: BY, note: 'Trimmed, and split by latitude and by name.' },
  { what: 'Monthly climate and climate types, 1991 to 2020', who: 'Beck and others, Scientific Data 10, 724 (2023)', url: 'https://www.gloh2o.org/koppen/', terms: BY, note: 'Read at the position of each place, and painted on the globe in our own colors.' },
  { what: 'Coastlines, lakes, mountains, deserts, seas and ice', who: 'Natural Earth', url: 'https://www.naturalearthdata.com/', terms: ['Public domain'] },
  { what: 'Elevation and sea depth', who: 'NOAA, ETOPO 2022', url: 'https://www.ncei.noaa.gov/products/etopo-global-relief-model', terms: ['US government data'] },
  { what: 'Hills in the lay of the land', who: 'Terrain Tiles, by Mapzen and Tilezen', url: 'https://registry.opendata.aws/terrain-tiles/', terms: ['Many public sources', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md'], note: 'ArcticDEM terrain data: DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736. Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017. Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich. Canada terrain data contains information licensed under the Open Government Licence – Canada. Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers. Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration. Mexico terrain data source: INEGI, Continental relief, 2016. New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved). Norway terrain data © Kartverket. United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved. United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.' },
  { what: 'Water, woods, roads and names in the lay of the land', who: 'OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright', terms: ['Open Database License', 'https://opendatacommons.org/licenses/odbl/'], note: 'Served by OpenFreeMap, with the OpenMapTiles layout. Painted in our own style.' },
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
    <dialog ref={box} className="credits" aria-labelledby="credits" onClick={besideIt} onClose={onClose}>
      <Shut onClick={() => box.current?.close()} />
      <h1 id="credits" tabIndex={-1} autoFocus>Credits and sources</h1>
      <p>Same Sun is made by <Out to="https://github.com/epoirier-atmo">{MAKER}</Out>, with the code written by Claude. <button className="inline" onClick={() => { box.current?.close(); tell() }}>See how it was made</button></p>
      <p>It is a free, non-commercial project. Its code is on <Out to="https://github.com/epoirier-atmo/same-sun">GitHub</Out> under the MIT license. Everything below belongs to the people who made it.</p>
      <ul>{SOURCES.map((s) => <li key={s.what}><b>{s.what}</b><br /><Out to={s.url}>{s.who}</Out>. {s.terms[1] ? <Out to={s.terms[1]}>{s.terms[0]}</Out> : s.terms[0]}.{s.note && ` ${s.note}`}</li>)}</ul>
      <p>None of them endorse this project. Software used here keeps its own licenses: <a href={asset('licenses.txt')} target="_blank" rel="noreferrer">read them</a>.</p>
      <h2>What leaves your browser</h2>
      <p>There are no accounts, cookies or trackers. Your browser asks Open-Meteo for the weather and Wikimedia for text and photos of the places you open, and Wikipedia for landmarks as you type. The lay of the land comes from OpenFreeMap and from open data that Amazon hosts. They see your IP address, as any website does. Answers are kept in this browser so they are not asked for twice.</p>
    </dialog>
  )
}
