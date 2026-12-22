import { contrast, type Contrast, dayAt, isMirror, type Photo as Shot, placedFrom, roundish, sunDay, todayWords, whyWords, yearly } from '@same-sun/core'
import { useEffect, useRef, useState } from 'react'
import { open, type Spot, useJourney } from '../journey'
import { seaFrom } from '../ground'
import { photosOf, useLive, why } from '../live'
import { useUI } from '../scene/state'
import { CompareChart } from './Charts'
import { Photo } from './Photo'
import { License } from './Photos'
import { Shut } from './Shut'
import { MONTHS, type Units, useUnits } from './units'

/** The second line of the headline. */
export function headline(c: Contrast, a: Spot, b: Spot, u: Units): string {
  if (c.kind === 'height') {
    // Round the number people will see, not the one in meters.
    const [, digits, unit] = /^([\d,]+)(.*)$/.exec(u.height(c.meters))!, r = roundish(Number(digits.replaceAll(',', '')))
    return `${r.word === 'Exactly' ? '' : `${r.word} `}${r.value.toLocaleString('en-US')}${unit} apart.`
  }
  if (c.kind === 'warmth') return `${u.gap(c.gapC)} apart in ${MONTHS[c.month]}.`
  if (c.kind === 'rain') return `${c.times >= 3 ? `${Math.round(c.times)} times` : c.times >= 2 ? 'Over twice' : 'Nearly twice'} the rain in ${c.wetter === 'a' ? a.name : b.name}.`
  if (c.kind === 'alike') return 'And much the same year.'
  return `${u.distance(c.miles)} apart.`
}

function Side({ p, seed, delay }: { p: Spot; seed: number; delay: number }) {
  const u = useUnits(), width = useUI((s) => s.quality) === 'low' ? 500 : 960
  const [bad, setBad] = useState<string[]>([])
  const [live] = useLive(`${p.id}@${p.lat},${p.lon} ${width}`, (s) => photosOf(p, width, s).then((r) => r.photos))
  const shots: Shot[] = live.state === 'ready' ? live.value.filter((s) => !bad.includes(s.page)) : []
  const shot = shots.find((s) => s.width / s.height >= 1.2) ?? shots[0]
  const y = p.climate && yearly(p.climate)
  return (
    <section className="side">
      <h2><button onClick={() => open(p)} title="Read about it" className={p.name.length > 14 ? 'long' : ''}>{p.name}</button></h2>
      <div className="shot">{shot ? <Photo photo={shot} seed={seed} delay={delay} onFail={() => setBad((b) => [...b, shot.page])} /> : <p className="note">{live.state === 'loading' ? 'Looking for a photo' : live.state === 'failed' || bad.length ? `The photo ${why()}` : 'No freely licensed photo was found.'}</p>}</div>
      {shot && <p className="credit">Photo: <a href={shot.page} target="_blank" rel="noreferrer">{shot.author}</a> (<License p={shot} />)</p>}
      <p>{p.elevationM === null ? 'Height not listed' : `${u.height(p.elevationM)} above the sea`}<br />{y ? `${u.temp(y.meanC)} average, ${u.rain(y.rainMm)} of rain` : 'No climate record'}</p>
    </section>
  )
}

/** The reasons the data can show. The ground files add how far the sea is. */
function Why({ a, b }: { a: Spot; b: Spot }) {
  const u = useUnits(), [asked, setAsked] = useState(false), box = useRef<HTMLDetailsElement>(null)
  const [sea] = useLive(asked ? `sea ${a.id} ${b.id}` : null, () => Promise.all([seaFrom(a), seaFrom(b)]))
  const text = whyWords(a, b, u, sea.state === 'ready' ? { a: sea.value[0], b: sea.value[1] } : undefined)
  return <details className="why" ref={box} onToggle={(e) => setAsked(e.currentTarget.open)}><summary>Why so different?</summary><div><Shut onClick={() => { box.current!.open = false }} /><p>{text}</p></div></details>
}

export function Compare() {
  const { origin: a, focus: b, halfWidth } = useJourney()
  const u = useUnits(), title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [b?.id])
  if (!a || !b) return null
  const day = dayAt(new Date(), a.timeZone, a.lon), mirror = isMirror(a, b), off = mirror ? Math.abs(a.lat + b.lat) : Math.abs(a.lat - b.lat)
  const same = off <= Math.max(1, halfWidth)
  const second = headline(contrast(a, b), a, b, u), first = mirror && Math.abs(a.lat) > 5 ? 'Opposite seasons.' : same ? 'Same sun.' : 'Nearly the same sun.'
  const today = { a: { name: a.name, sun: sunDay(a.lat, day) }, b: { name: b.name, sun: sunDay(b.lat, day) } }
  return (
    <section className="beside" key={`${a.id}/${b.id}`}>
      <Side p={a} seed={1} delay={1} />
      <div className="middle">
        <h1 ref={title} tabIndex={-1} className={second.length > 25 ? 'long' : ''}>{first}<br />{second}</h1>
        <p className="lede">{b.name} is {placedFrom(b, a, u)}</p>
        {a.climate && b.climate ? <><h2>Average temperature</h2><CompareChart a={{ name: a.name, climate: a.climate }} b={{ name: b.name, climate: b.climate }} /></> : <p className="note">There is no climate record for {a.climate ? b.name : a.name}, so their years cannot be compared.</p>}
      </div>
      <Side p={b} seed={2} delay={1.9} />
      <p className="today">{todayWords(today.a, today.b)}</p>
      <div className="actions"><button onClick={() => open(b)}>About {b.name}</button>{a.climate && b.climate && <Why a={a} b={b} />}</div>
    </section>
  )
}
