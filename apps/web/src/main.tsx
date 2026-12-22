import '@fontsource/averia-serif-libre/400.css'
import '@fontsource/alegreya-sans/400.css'
import '@fontsource/alegreya-sans/700.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import * as state from './scene/state'
import * as timelines from './scene/timelines'
import './style.css'

// Lets scripts/shots.mjs hold the paint at an exact moment.
if (import.meta.env.DEV) Object.assign(window, { sun: { ...state, ...timelines } })
createRoot(document.getElementById('root')!).render(<App />)
