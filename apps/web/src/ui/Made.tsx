import { type Point } from '@same-sun/core'
import { useEffect, useRef } from 'react'
import { groundAlong } from '../ground'
import { atlas, LINE_WIDTH, untell } from '../journey'
import { sheet } from '../scene/layout'
import { paint, type Paint, scene, tale } from '../scene/state'
import { calm } from '../scene/timelines'

const HOME = { id: 4156404, name: 'Gainesville', lat: 29.652, lon: -82.325 }, LINK = `#${HOME.id}@${HOME.lat},${HOME.lon}`

/** The paint at one moment of the story. What a chapter leaves out stays as it was. */
type Moment = Partial<Paint> & { climate?: number }
interface Chapter { when: string; title: string; text: string[]; see?: [label: string, link: string]; moment: Moment }

const BLANK: Moment = { pencil: 0, reveal: 0, wet: 1, stroke: 0, mirror: 0, bloom: 0, ink: 1, lat: 17.7, lon: -73, zoom: 1, opening: 0, line: 0, place: 0, compare: 0, walk: 0, land: 0, made: 1, cover: 0, flat: 0, ribbon: 0, night: 0, sunLat: 23.4, sunLon: -20, climate: 0 }

/**
 * One entry for each step, oldest first. Add one whenever a feature ships, with the time of its commit.
 * Only what the commits, PLAN.md and DECISIONS.md can back up.
 */
const CHAPTERS: Chapter[] = [
  { when: 'Before the first line of code', title: 'Two towns, one sun', text: ['Gainesville, Florida and Lhasa, Tibet lie on nearly the same latitude. Their days are the same length and their noon sun is the same height, all year. Almost nothing else about them is alike.', 'That idea became a written plan, with ten pictures of how it might look. One of those styles was not used.'], moment: { pencil: 1 } },
  { when: '11:22 AM', title: 'Making it wet', text: ['The pictures were still. The first job was a globe that paints itself: a pencil sketch, a drop of color, a wash that runs past the edge, and then drying paper.', 'It is not a video. Your own device is painting it now, as fast as you scroll.'], moment: { reveal: 1, wet: 0 } },
  { when: '11:43 AM', title: 'Finding the neighbors', text: ['Next came the places, their climate and the math of the sun. About 610 cities of more than 15,000 people share Gainesville’s line.'], moment: { lon: 20, lat: 14 } },
  { when: '11:59 AM', title: 'No server', text: ['The plan had a small server behind it. It was dropped before anyone needed it. Everything runs in your browser, with no accounts and no trackers.'], moment: { lon: 95, zoom: 0.8 } },
  { when: '12:12 PM', title: 'The line', text: ['This is the moment the rest was built around. You pick a place, and a brush carries its latitude all the way around the world. Towns open as it passes them.'], see: ['Paint it again', LINK], moment: { stroke: 1, mirror: 1, bloom: 1, lon: 317, lat: 15, zoom: 1 } },
  { when: '12:23 PM', title: 'Colors that mean something', text: ['The greens and browns had been chosen by eye. Two versions were put side by side, and the one with real climate won. Now green is wet, ochre is dry, and it comes from thirty years of records.'], moment: { climate: 1, lon: 375, lat: 12 } },
  { when: '12:36 PM', title: 'What it is like there', text: ['Weather, a few sentences and photos arrived together. Each photo carries the name of the person who took it.', 'The first photos of Gainesville were not the ones a local would pick, so the app learned to look for a town’s best known sights first.'], see: ['Open Gainesville', `${LINK}/${LINK.slice(1)}`], moment: { lon: 278, lat: 27, zoom: 1.9 } },
  { when: '12:54 PM', title: 'Side by side', text: ['Then any two places could be compared, one globe each, with a reason for their differences only where the numbers give one. The same hour brought a report to print and hand to a friend.'], moment: { lon: 451, lat: 27, zoom: 1.9 } },
  { when: '1:15 PM', title: 'Turning the year', text: ['The night side is where it really is for the date. Keep scrolling and it swings from June to December. Every place on the line loses the same minutes of light.'], moment: { night: 1, lon: 330, lat: 10, zoom: 1, sunLat: -23.4, sunLon: 290 } },
  { when: '1:15 PM', title: 'Walking the line', text: ['The globe peels open and the ground along the line stands up: real mountains, real sea floor, all the way around.'], see: ['Take the walk', `${LINK}/walk`], moment: { night: 0, made: 0, walk: 1, flat: 1, ribbon: 1, lon: 446, lat: 0 } },
  { when: '1:31 PM', title: 'Out in the open', text: ['Keyboard, icon, and a button that publishes the site. It has never been set to publish itself. Somebody has to decide.'], moment: { made: 1, walk: 0, flat: 0, ribbon: 0, lon: 650, lat: 16 } },
  { when: '2:05 PM', title: 'The globe that would not stop', text: ['On a real phone it sometimes went into a wild spin. Two fingers were being read as one finger jumping back and forth, and in a test that could turn it 35 times.', 'Now a flick coasts about an eighth of the way around, and a pinch only zooms.'], moment: { lon: 650 + 1080, lat: 16 } },
  { when: '3:04 PM', title: 'Making room', text: ['A phone is small and a globe is greedy. It learned to shrink into a corner as you read, and to come back with a tap.'], moment: { zoom: 0.3 } },
  { when: '3:20 PM', title: 'The lay of the land', text: ['Zooming in used to stop at the globe. A test with three towns looked good enough to build: the hills, woods, lakes and roads around a place, painted, and yours to drag about.'], see: ['See the ground around Gainesville', `${LINK}/${LINK.slice(1)}/land`], moment: { lon: 638 + 1080, lat: 29.65, zoom: 3.6 } },
  { when: 'Next', title: 'Still wet', text: ['This page gets a new entry each time something is added.'], moment: { lon: 677 + 1080, lat: 15, zoom: 1 } },
]
const MOMENTS: Required<Moment>[] = []
for (const c of [{ moment: BLANK }, ...CHAPTERS]) MOMENTS.push({ ...(MOMENTS.at(-1) ?? { ...paint, climate: 0 }), ...c.moment, lineLat: HOME.lat, lineLon: HOME.lon })
const KEYS = Object.keys(BLANK) as (keyof Moment)[]
const smooth = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }

export function Made() {
  const root = useRef<HTMLElement>(null), title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }); document.querySelector<HTMLDetailsElement>('.settings')?.removeAttribute('open') }, [])
  useEffect(() => {
    const el = root.current!, steps = [...el.querySelectorAll<HTMLElement>('header, article')], thread = el.querySelector<HTMLElement>('.thread i')!
    const dot = (p: Point & { id: number; name: string }, kind: 'home' | 'line') => ({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, kind, open: 0, size: kind === 'home' ? 0.8 : 0.4 })
    scene.focus = null; scene.other = null; scene.dots = [dot(HOME, 'home')]
    let gone = false, id = 0, last = performance.now(), near = -1
    void atlas.get(HOME).then((p) => p && atlas.neighbors(p, LINE_WIDTH)).then((n) => { if (n && !gone) scene.dots = [scene.dots[0], ...n.places.map((p) => dot(p, 'line'))] }, () => {})
    void groundAlong(HOME.lat).then((g) => { if (!gone) scene.ground = g }, () => {}) // without it the flat map stays
    paint.lineLat = HOME.lat; paint.lineLon = HOME.lon
    // The globe may have been turned many times by now. Start from the nearest way around.
    paint.lon = BLANK.lon! + ((((paint.lon - BLANK.lon!) % 360) + 540) % 360) - 180
    const go = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t
      // How far the reading line has come, counted in chapters.
      const line = sheet.kind === 'tall' ? sheet.small * 0.62 : innerHeight * 0.55, tops = steps.map((s) => s.getBoundingClientRect().top)
      let i = tops.findLastIndex((y) => y <= line)
      i = Math.max(0, i)
      const down = sheet.kind === 'desk' ? el.scrollTop : Math.max(0, scrollY) // the first page starts blank, however tall the window is
      const part = !i ? Math.min(1, down / Math.max(1, tops[1] - line + down)) : i < tops.length - 1 ? Math.max(0, (line - tops[i]) / (tops[i + 1] - tops[i])) : 0
      const from = MOMENTS[i], to = MOMENTS[Math.min(i + 1, MOMENTS.length - 1)], still = calm(), s = still ? Math.round(part) : smooth((part - 0.3) / 0.7), k = still ? 1 : 1 - Math.exp(-dt * 7)
      for (const key of KEYS) {
        const want = from[key] + (to[key] - from[key]) * s
        const now = key === 'climate' ? tale.climate : paint[key], v = Math.abs(want - now) < 1e-4 ? want : now + (want - now) * k
        if (key === 'climate') tale.climate = v; else paint[key] = v
      }
      thread.style.transform = `scaleY(${((i + part) / (steps.length - 1)).toFixed(4)})`
      const now = part > 0.6 ? Math.min(i + 1, steps.length - 1) : i
      if (now !== near) { near = now; steps.forEach((q, n) => q.classList.toggle('now', n === now)) }
      id = requestAnimationFrame(go)
    }
    id = requestAnimationFrame(go)
    return () => { gone = true; cancelAnimationFrame(id) }
  }, [])
  return <section className="made" ref={root}>
    <button className="leave" onClick={untell}>Back to the globe</button>
    <div className="told">
      <div className="thread" aria-hidden="true"><i /></div>
      <header>
        <h1 ref={title} tabIndex={-1}>How this was made</h1>
        <p>Same Sun went from a written plan to a public website on December 22, 2026. One person decided what it should be and looked at every step. Claude, an AI, wrote the code.</p>
        <p>Scroll, and the globe goes through it all again.</p>
      </header>
      {CHAPTERS.map((c) => <article key={c.title}>
        <p className="when">{c.when}</p>
        <h2>{c.title}</h2>
        {c.text.map((t) => <p key={t}>{t}</p>)}
        {c.see && <p><a href={c.see[1]}>{c.see[0]}</a></p>}
      </article>)}
    </div>
  </section>
}
