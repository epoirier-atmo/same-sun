import '@fontsource/averia-serif-libre/400.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/700.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import * as state from './scene/state'
import * as timelines from './scene/timelines'
import { land } from './land/land'
import { PHOTO_STAGES } from './scene/photos'
import { holdPhotos } from './ui/Photo'
import './style.css'

// Lets scripts/shots.mjs hold the paint at an exact moment.
if (import.meta.env.DEV) Object.assign(window, { sun: { ...state, ...timelines, land, holdPhoto: (i: number) => holdPhotos(PHOTO_STAGES[i]) } })
history.scrollRestoration = 'manual' // the app decides, because the globe follows the scroll
createRoot(document.getElementById('root')!).render(<App />)

// Keeps the app itself on this device, so it opens without a connection.
if (import.meta.env.PROD) void import('./offline').then((o) => o.start())
