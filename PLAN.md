# Same Sun: build plan

*Working title. Type a place, see everyone who shares its latitude.*

Prepared Dec 22, 2026 for a Claude Code build with Opus 5.6. Revised the same day: the app is now a static site for GitHub Pages, with no server.

## 1. The idea

Two places on the same latitude get the same length of day and the same noon sun height on every date of the year. Yet their weather, landscape and life can be nothing alike. The app is about that tension: **same sun, different worlds.**

The user types a city, landmark or natural feature. A watercolor globe turns to it, a brush paints its parallel around the planet, and places along the line bloom into view. From there they can explore the place, meet its relatives, walk the line, and export an illustrated report.

**What this is:** a non-commercial hobby project that runs entirely in the browser, as a static site on GitHub Pages, with the code in a public repo on a personal GitHub account. No server, no user accounts, no cloud backend, no analytics.

**Test hardware:** 16-inch MacBook Pro (late 2024, 48 GB), plus an external 4K display. Also check the lower quality mode at phone size and with a slowed-down processor.

### Good looks like
- The first 10 seconds make someone say "wow", before they read a word.
- Every fact on screen is traceable to a data source.
- It still works, with less detail, when the internet drops after a first visit.
- The first load is small, and it stays usable on a phone or an older laptop.

### Not in version 1
A phone-first design (phones get a simple stacked layout and lower quality paint), multi-user, street-level maps, routing or booking. (Added after launch: the lay of the land, a painted map of the ground around a place, from about 7 to 420 miles across. It has no streets, addresses or directions.)

## 2. Core experience

1. **Blank paper.** The app opens on empty watercolor paper. A faint pencil globe sketches itself, then washes of color bleed in. One search field.
2. **Search.** Suggestions appear as you type, labeled with type and country so the many Gainesvilles are easy to tell apart. Landmarks ("Machu Picchu"), natural features ("Lake Baikal") and raw coordinates ("29.65, -82.32") all work.
3. **Arrival.** The globe turns and the camera drops in. A drop of pigment lands on the place and spreads.
4. **The stroke (signature moment).** The camera pulls back and a loaded brush paints the parallel all the way around the globe. As it passes each matching place, a small bloom opens there.
5. **Place page.** A painted card with photos, climate, live weather, sun facts and a short description.
6. **The line.** The list of places that share the latitude, plus the mirror line in the other hemisphere. Selecting one flies there and opens a side-by-side comparison.
7. **Report.** One click makes an illustrated field-journal report.

## 3. Features

### Version 1 (must have)

| Feature | Detail |
|---|---|
| Place search | Cities, landmarks, natural features, coordinates |
| Watercolor globe | Drag, zoom, idle drift, live day/night edge |
| Latitude line | Painted stroke, adjustable band width (default ±0.5°, about 35 miles each way) |
| Latitude neighbors | Balanced selection, see section 6 |
| Mirror line | Same latitude in the opposite hemisphere, seasons flipped |
| Place page | Description, population, elevation, time zone, local time |
| Climate | Köppen class in plain words, 12-month temperature and rain chart |
| Weather | Current conditions and 7-day forecast |
| Sun facts | Day length today, longest and shortest day, noon sun height |
| Photos | 4 to 8 per place, with credits |
| Compare | Two places side by side, climate curves overlaid |
| Report | PDF through the browser's print dialog, and self-contained HTML |
| Quality | High and low paint quality, chosen automatically, with a switch |

### Version 1.5 (the ideas that make it special)

- **The four relatives.** Ancient Greek geographers had names for this. Show all of them for any place:
  - *Perioikoi*: same latitude, opposite side of the globe (your noon is their midnight)
  - *Antoikoi*: same longitude, mirrored latitude (same clock, opposite season)
  - *Antipodes*: straight through the Earth
  - *You*
  Most of these points land in ocean, so also show the nearest inhabited place and its distance.
- **Walk the line.** The globe unrolls into a long horizontal painting: a watercolor elevation profile of the entire parallel, mountains and seas included. Scroll to travel around the world. This is the second signature moment.
- **Climate twin and climate stranger.** Of everyone on your line, who has the climate most like yours, and who has the least? Rank by distance between monthly temperature and rainfall curves.
- **Why so different?** A short explanation built from data: elevation, distance to ocean, west or east coast, desert belt or monsoon.
- **Year dial.** A slider for the date. The sun angle, day/night edge and light on the globe change together, and every place on the line stays in step.

### Later (pick favorites)

- **Mystery postcard.** A game: see a photo and climate chart, guess whether the place is north or south of yours, then guess its latitude.
- **Quiet corners.** Small, little-known places on your line, for travel ideas off the beaten path.
- **Future climate.** Your place's projected Köppen class for 2071 to 2099, and which present-day place on the globe already has that class.
- **Same stars.** The night sky for your latitude. In the northern hemisphere the North Star's height above the horizon is roughly your latitude.
- **Human latitude.** What share of the world's city population lives north of you, or inside your band?
- **Wall print.** Export the globe and line as a high-resolution art print (18 x 24 inches at 300 dpi).
- **Passport.** Mark places you have been and see which latitudes you have covered.
- **Ambient mode.** Full screen, no controls, the globe slowly painting random parallels.
- **Longitude mode.** Same idea, turned 90 degrees.
- **Sound.** Brush on paper, water, soft tones. Off by default.

## 4. Art direction: "a field journal that paints itself"

**Approved Dec 22, 2026. The images in `design/` are the visual target.** When words and images disagree, follow the images.

| File | Use it for |
|---|---|
| `design/1-the-line.jpg` to `6-report-cover.jpg` | Layout, color, type and mood of each screen |
| `design/7-how-paint-moves.jpg` | The four stages of every paint transition |
| `design/style-a-app.jpg` | How the globe looks **at rest** |
| `design/style-c-motion.jpg` | How the globe looks **while paint is wet** |
| `design/style-b-not-used.jpg` | Rejected. Kept only so nobody drifts toward it |
| `design/recipe/paint.py` | The code that painted these images. Port the ideas, not the code |

**The core rule: wet is loose, dry is calm.** Anything moving or arriving uses style C: paint runs past its edges, with ragged fronts and dark rims. As it dries, the edges pull in and it settles into style A.

In the mockups, the small landscapes on the place and compare screens are stand-ins. **The app shows real photographs there.**

The whole app is one sheet of cold-press paper. Things are not displayed, they are **painted in**, and they leave by drying and fading or being washed away.

### Palette

| Role | Pigment | Hex |
|---|---|---|
| Paper | Cold-press white | `#F4F3EE` |
| Ink and text | Indigo | `#26334D` |
| Deep ocean | Prussian blue | `#1F4E79` |
| Shallow ocean | Cerulean | `#7FB2C4` |
| Forest | Sap green | `#6F8648` |
| Dry land | Yellow ochre | `#C9A05A` |
| Mountains | Burnt umber | `#7A5A48` |
| Night | Payne's grey | `#2A3140` |
| **Your latitude** | **Vermilion** | `#D9472B` |

**Rule: vermilion belongs to the selected latitude and nothing else.** Wherever the user sees it (globe, charts, list, report), it means "your line." The mirror line uses a thinner, fainter, dry-brushed version of the same pigment.

**Line weight:** slim. About 1.5% of the globe's radius at full thickness, varying a little like a real brush stroke, as in `design/1-the-line.jpg`. Keep it easy to see on both dark ocean and pale land. Paint it **opaque** (like gouache). A transparent red turns brown over blue.

### Type
- Place names and headings: **Averia Serif Libre**. Its soft, slightly blurred letterforms look like ink on damp paper.
- Body and data: **Alegreya Sans**, tabular figures for numbers.
- Bundle both fonts locally. Text is always crisp and never passes through the paint effects.

### Paint rules
1. **Pigment sticks to the world, paper sticks to the screen.** Washes and brush texture are anchored to the globe's surface. Paper grain is fixed to the screen. Mixing these up makes the texture appear to swim as the globe turns.
2. **Dark edges.** Real washes dry darker at the rim. Coastlines, blooms and cards all get this.
3. **Granulation.** Pigment settles in the paper's valleys, most visibly in ocean blues and umber.
4. **Leave white.** Clouds, snow and highlights are bare paper, never white paint.
5. **Imperfect registration.** Color drifts slightly outside pencil lines.
6. **White gaps.** Leave an uneven sliver of bare paper between ocean and land. This does more for the watercolor look than any filter.
7. **Patches of near-white ocean.** Pale areas keep the globe light. An evenly painted ocean looks heavy.

### Motion

| Moment | Behavior | Rough length |
|---|---|---|
| Opening | Pencil sketch, then washes bleed in | 3 s, skippable |
| Fly to place | Curved path, pulls back for long hops, eases in | 1.5 to 2.5 s |
| Globe paints in | Pencil, first drop, wet and overflowing, then dries back to the outline | 3 s |
| Place bloom | Drop lands, spreads with a noisy wet edge, dries darker at the rim | 1 s |
| The stroke | Brush circles the globe, neighbors bloom as it passes | 4 s, skippable |
| Panels | Wash spreads to fill a shape, text fades in once "dry" | 0.4 s |
| Photos | See below | 1.2 s |
| Globe to ribbon | The sphere peels open along the far meridian and flattens | 2.5 s |

**Photos are photos.** At rest they are sharp and unfiltered, with only a torn-paper edge. The watercolor lives in how they arrive and leave:

1. **Sketch and first wash.** Faint pencil outlines taken from the photo, with the first color spreading from the center.
2. **Painted.** A loose watercolor version of the same photo fills in and spills past the frame.
3. **Coming into focus.** Real detail grows outward from the center, behind the same ragged front.
4. **Just the photo.** The edges pull in and dry.

Leaving runs quickly in reverse (about 0.5 s). When moving from one photo to the next, the new one bleeds in over the old one, never through blank paper. Stagger a group of photos by about 0.15 s. The painted version is made on the fly in a shader (smoothing, reduced colors, pigment variation), so no second image is needed.

Any input interrupts any animation. Respect the system Reduce Motion setting by swapping movement for short fades.

## 5. Architecture

**A static site. Everything runs in the browser and no server is needed.** It is hosted on GitHub Pages under `/same-sun/`. Deploying always needs the owner's explicit go-ahead.

| Layer | Choice | Why |
|---|---|---|
| UI | TypeScript, React, Vite | Standard and fast to iterate |
| 3D | three.js with React Three Fiber, **WebGL2 and GLSL** | The published painterly examples we can learn from use this |
| Animation | GSAP for timelines, shader uniforms for paint | Interruptible sequences |
| State | Zustand | Small |
| Place and climate data | Compact static files, split by latitude and by name, loaded on demand | Works on any static host, keeps the first load small |
| Live data | Open-Meteo and Wikimedia, called directly from the browser | No keys, no server |
| Cache | Cache Storage and IndexedDB in the browser, through a service worker | Repeat visits and offline use |
| Local tools | Node scripts and SQLite, at build time. A small Node server is optional, for local use only | Prepares the static files. The app must never depend on it |
| Charts | Hand-built SVG | Must look painted, so no chart library |
| PDF | The browser's print dialog, with a print stylesheet | One HTML template for both formats |
| Hosting | GitHub Pages, built by a workflow that is started by hand | Data files are made during the build, so they stay out of git |
| Desktop | Optional, decided in phase 6 | The site can already be installed from the browser |

### The watercolor renderer

Do **not** rely on a single full-screen filter over a normal globe. It will look like a filtered globe. Build the paint into the materials, then unify with a light final pass.

1. **Globe material.** Inputs: land/ocean mask, elevation, biome color, and a *distance-to-coast* texture. The distance texture drives edge darkening and the wash gradient into open water.
2. **Pigment variation.** Layered noise in 3D object space, so there are no seams or pinching at the poles.
3. **Subtractive color.** Treat each pigment as something that absorbs light and multiply the layers over paper: `paper * exp(-sum(density * absorption))`. Ordinary alpha blending looks like plastic. The latitude line is the one exception and sits on top as opaque paint.
4. **Reveal mask.** One shared noise-threshold function with a wet front and a drying rim, reused for blooms, the stroke, panels and photos. Give it a `wetness` value from 0 to 1 that controls how far paint runs past its edges, so every element can go from style C to style A. This is what makes the app feel like one hand painted it.
5. **Line stroke.** A tube or ribbon slightly above the surface with a dry-brush texture and a 0 to 1 progress value.
6. **Final pass.** Mild Kuwahara smoothing, screen-fixed paper grain, slight color bleed.

**Performance target:** 60 fps on the laptop display, never below 30 fps on the 4K monitor. Kuwahara cost rises quickly with resolution, so cap pixel ratio and run it at reduced scale if needed.

**Quality modes.** High is the approved look. Low is for phones and older laptops: smaller textures, lower pixel ratio, fewer paint layers and no Kuwahara pass, aiming for 30 fps or better. The app picks one from the device, steps down if the frame rate will not hold, and lets the user choose. Low must still look painted.

**First load.** Under 3 MB transferred before the globe has painted, fonts included. Finer textures, search files and place files come after that, only when needed. Measure it in every phase.

**Paths.** Every asset and data path is relative to the site's base, so the app works at `/same-sun/` and at the root. Test the production build under `/same-sun/`.

**Debug panel.** Include a hidden panel (press `D`) with frame rate and live shader controls.

### Folder layout

```
same-sun/
  README.md
  LICENSE          MIT, covers the code only
  CREDITS.md       data, fonts and their licenses
  CLAUDE.md
  PLAN.md
  design/          approved mockups and paint recipe
  apps/web/        UI, scene, shaders
  apps/server/     optional local server over the same data, not used by the site
  packages/core/   pure logic: sun math, search, ranking, climate distance (fully tested)
  data/raw/        downloads (git-ignored)
  data/build/      processed textures, SQLite and static data files (git-ignored)
  scripts/         repeatable data preparation
```

## 6. Data

Principle: **bundle what never changes, fetch only what is live, cache everything.**

### Bundled (static files, made by `npm run setup`)

| Need | Source | Notes |
|---|---|---|
| Places | GeoNames `cities15000`, plus `cities500` for small places | CC BY, credit required |
| Coastlines, rivers, lakes | Natural Earth | Public domain |
| Elevation | NOAA ETOPO 2022, downsampled | Globe relief and the ribbon profile |
| Climate class, now and future | Beck et al. 2023 Köppen-Geiger maps | Paper is CC BY; confirm the terms on the data download page |
| Monthly temperature and rain | Climate archives published with the same Beck et al. dataset | Use a coarse version. Precompute 24 numbers per place |
| Sun math | Calculated in code | Use a tested library or standard NOAA formulas |

**File layout.** The well-known places (`cities15000` and natural features) form one compact search file, loaded when the user reaches for the search field. Smaller towns are split into files by the first letters of their name. Full place records with climate are split by latitude, so a band needs only the few files it touches.

Bundling the monthly climate matters: the climate twin feature compares hundreds of places at once, which would be slow and wasteful through a web API.

### Live

| Need | Source | Constraints |
|---|---|---|
| Weather | Open-Meteo | No key. Free tier is **non-commercial**, up to 10,000 calls a day. Called from the browser |
| City search fallback | Open-Meteo geocoding | Local GeoNames search goes first |
| Landmark search | Wikipedia search with coordinates | Debounce typing |
| Descriptions | Wikipedia summaries | CC BY-SA, link back |
| Photos | Wikimedia Commons, by article and by nearby coordinates | Store author, license and link with **every** photo |

**Wikimedia:** global rate limits took effect during 2026. Browsers cannot set `User-Agent`, so send Wikimedia's `Api-User-Agent` header with the app name and the repo URL as contact, never an email. Run requests in series or small batches, honor retry headers, and cache. Read the current "Wikimedia APIs/Rate limits" page before writing the adapter.

Cache lifetimes, in the browser: weather 30 minutes, descriptions and photo lists 30 days, image files until cleared.

### Choosing latitude neighbors (do not skip this)

Sorting by population does not work. A test on GeoNames data for Gainesville, FL (29.65° N, ±0.5°) returned about 610 cities, and roughly 20 of the 28 largest were in China. The list has to be curated by code:

1. Take every place in the band.
2. Divide the globe into 12 longitude slices of 30 degrees and pick the best candidates from each.
3. Score on population, closeness to the exact latitude, whether it has a good article and photos, and climate contrast with the origin.
4. Cap at 2 per country, unless the band has too few countries to fill the list.
5. Return about 12 highlights. Keep the full list available, sortable and filterable.
6. If the band is nearly empty (far south, for example), widen it in steps and **say so on screen**.

### Known answers for testing

From the same dataset, for Gainesville, FL:

- **Lhasa, Tibet is at 29.65° N, 91.1° E.** Same latitude to two decimals, and nearly the opposite side of the planet. This is the demo case.
- Also in the band: Cairo, Giza, Chongqing, Ningbo, Houston, San Antonio, Shiraz, Suez.
- Mirror line: Durban, Porto Alegre, Maseru, La Serena, about 103 cities in all.
- The antipode falls in the Indian Ocean.

Counts may shift slightly with dataset updates, so test with a tolerance.

Also test: Quito (near the equator, where the mirror line almost overlaps), Longyearbyen (polar day and night), Ushuaia (sparse band), Suva (near the date line), "Springfield" (ambiguous), Machu Picchu (landmark), and Lake Baikal (large area, so state which point is used).

### Public repo rules

- **Code is MIT. Data is not.** Each source keeps its own license, listed in `CREDITS.md` and on an in-app credits page.
- **Do not commit datasets, cached photos or generated reports.** One command, `npm run setup`, downloads and prepares everything for anyone who clones the repo.
- **Contact info for API headers is the repo URL.** Never an email address or a name.
- **The deployed site redistributes processed data,** so the in-app credits page must be there before the first deploy.
- **Do not deploy without asking.** No workflow may run on push.
- **Commit with the personal GitHub identity**, set for this repo only, using GitHub's no-reply email address. Check this before the first commit, since author details stay in git history.
- Screenshots in the README should show the globe and paint, or photos whose license and credit are stated beside them.

## 7. The report

Styled as pages from a naturalist's field journal. Letter size, 6 to 8 pages.

1. **Cover.** Painted globe with the vermilion line, place name, coordinates, date
2. **The place.** Description, key facts, photos
3. **Climate and weather.** Annual chart, plain-language summary, conditions at time of printing
4. **The sun.** Day length through the year, noon sun height
5. **The line.** Map strip with the 12 highlighted places
6. **Twin and stranger.** Side-by-side comparisons, and why they differ
7. **The mirror and the four relatives**
8. **Sources and photo credits**

**Writing:** version 1 uses well-written templates filled with real data. Optional later: a setting to have Claude write the narrative through the API using the user's own key, given only the app's collected facts and told to add none of its own.

## 8. Build phases

Each phase ends with something to look at. Stop for review after phases 0, 2 and 4.

**Phase 0: Prove the look.** One page, one globe, no data beyond coastlines and elevation. Watercolor material, paper, one painted parallel, one bloom, one sample photo arriving, debug panel. *Done when:* a still frame sits comfortably beside `design/style-a-app.jpg`, the globe and photo both move through the four stages in `design/7-how-paint-moves.jpg`, turning the globe causes no swimming texture, and it holds frame rate. **If this is not beautiful, keep working here. Nothing else matters until it is.**

**Phase 1: Data foundation.** Preparation scripts, SQLite, search, neighbor selection, sun math, climate distance. *Done when:* the known answers in section 6 pass as automated tests.

**Phase 2: The core loop.** Search, fly, bloom, stroke, neighbors, place page with climate and sun facts. Runs from static files alone, under `/same-sun/`, with both quality modes. *Done when:* typing "Gainesville" and picking Florida leads to Lhasa in under 10 seconds, with no instructions, and the first load meets its budget.

**Phase 3: Live content.** Weather, descriptions, photos with credits, all called from the browser. Browser caching, a service worker, offline behavior, credits page. *Done when:* pulling the network cable degrades the app gracefully and never leaves a blank panel.

**Phase 4: Compare and report.** Side-by-side view, print stylesheet for PDF, downloadable HTML. *Done when:* the PDF is something you would hand to a friend.

**Phase 5: The special features.** Four relatives, twin and stranger, year dial, then walk the line.

**Phase 6: Polish and package.** README with a short screen recording and setup steps, a test of `npm run setup` from a fresh clone, a hand-started GitHub Pages workflow, app icon, keyboard control, Reduce Motion, contrast check, performance on 4K.

## 9. Risks

| Risk | Response |
|---|---|
| Watercolor looks like a cheap filter | Phase 0 comes first; paint in the materials |
| Paint effects are slow at 4K or on phones | Reduced-scale passes, capped pixel ratio, low quality mode |
| The site is slow to open | First load budget, files split and loaded on demand |
| Browser storage is cleared or full | Treat the cache as a bonus, never as the only copy |
| Photos are irrelevant or ugly | Prefer the article's lead image; filter out maps, flags, logos and tiny files; allow hiding one |
| Beautiful but hard to read | Text sits outside the paint effects; minimum 4.5:1 contrast |
| Too many features | Phases 0 to 4 are a complete app on their own |
| Private details or licensed data end up in the public repo | Public repo rules in section 6; review the staged files before the first push |

## 10. Working rules for Claude Code

Copy these into `CLAUDE.md`.

- Work one phase at a time and commit at each working step.
- Look at your work. After any visual change, take a screenshot and compare it side by side with the matching image in `design/` before calling it done.
- Never invent a fact, photo credit or data value. If data is missing, say so in the interface.
- All logic in `packages/core` has unit tests. Shaders are judged by screenshot.
- Read the current official documentation before writing each API adapter.
- This repo is public. No keys, personal details, datasets or cached photos in git. Follow the public repo rules in section 6.
- Do not push, deploy or make the repo public without asking.
- The app must run fully in the browser. Never make it depend on the Node server.
- Make small choices yourself and record them in `DECISIONS.md`. Ask before changing the stack, the art direction or a phase's scope.
- Units: Fahrenheit and miles by default, with a metric switch.
- Avoid em-dashes and generic AI phrasing in interface and report text.

## 11. Starting prompt

> Read PLAN.md in full and look at every image in design/. Set up a local repo following the public repo rules in section 6, confirm with me which git name and email to use, and create CLAUDE.md from section 10. Then build Phase 0 only. The goal is a turning 3D globe that matches design/style-a-app.jpg at rest and design/style-c-motion.jpg while the paint is wet. Take screenshots as you go, critique them honestly against those images, and keep iterating. Show me the result with the debug panel before starting Phase 1.
