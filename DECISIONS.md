# Decisions

Small choices made while building, newest phase last.

## Phase 0

- **The globe is drawn by one shader on a flat sheet, not on a sphere mesh.** Each pixel works out where it sits on the sphere. Wet paint has to run past the silhouette, and a mesh stops there.
- **The latitude line is drawn in that same shader** instead of as a separate ribbon (PLAN section 5, item 5). It keeps an even weight as it turns over the edge and cannot flicker against the surface.
- **Flat (orthographic) view**, like the mockups.
- **The outline of the wash is fixed to the sheet; everything inside it is fixed to the globe.** An outline anchored to the globe would crawl as it turns.
- **Granulation is 55% pigment (turns with the globe) and 45% paper (stays put).** Adjustable in the debug panel.
- **Land color comes from elevation, latitude and Natural Earth's desert and glacier outlines.** Phase 0 has no climate data. Phase 1's Köppen classes should replace this. Until then, green and ochre are painterly and not a climate claim.
- **50 m Natural Earth coastlines.** Finer ones look fussy at globe scale. Revisit for close views in Phase 2.
- **One paint unit is 1/750 of the globe's radius,** the pixel size used in `design/recipe/paint.py`, so its numbers carry over.
- **Smoothing is a small Kuwahara pass at about half strength.** The paint is in the material, so the filter only settles it.
- **Paint resolution steps down by itself** if the frame rate stays under 50.
- **Any input speeds a running animation to its end** instead of cutting it off.
- **Paint defaults were set by eye at the Phase 0 review:** darker edges and a deeper ocean than the first pass.

## Phase 1

- **Climate is sampled at 0.1°, not the coarser grid the plan suggested.** Setup reads single files out of the published archives, so finer data costs 54 MB instead of 1.5 GB. Köppen classes come from the 1 km map.
- **Climate values describe a grid cell about 7 miles across,** not a weather station. In steep mountains they can differ from a town's own record. Coastal places with no land cell take the nearest one within about 20 miles; farther than that is stored as missing.
- **"Cities on your line" counts `cities15000`** (towns over 15,000 people, plus capitals), which matches the plan's figure of about 610 for Gainesville. Smaller towns appear in search, and fill in where a band is sparse.
- **Highlight score:** size 50%, climate contrast 20%, closeness 15%, article and photos 15%. The last is left out until Phase 3 can look it up. Closeness counts little because everything in the band is already close, and heavier weights put villages ahead of Cairo.
- **Highlights keep apart:** 100 miles from each other, 150 from the origin. Capitals rank as at least a city of a million, because city limits can undercount them (Kuwait City).
- **Sparse bands** try smaller towns first, then widen through 1, 2, 3, 5 and 8 degrees. The result carries a `widened` flag the interface must show.
- **Large features use the point farthest from their edges.** An average point can land outside a curved lake.
- **Lakes, ranges and deserts come from Natural Earth and work offline.** Built landmarks such as the Machu Picchu ruins need Wikipedia (Phase 3). Until then that search finds the town below the ruins.
- **Sun math uses the NOAA formulas directly.** Day length takes only latitude and date, on purpose.
- **SQLite and the test runner are the ones built into Node 24+,** so there is nothing native to compile.

## Static site (Dec 22, 2026)

The owner chose GitHub Pages hosting. This replaces the local server in the original plan.

- **No server at run time.** The browser loads static data files and calls Open-Meteo and Wikimedia itself. Search, neighbor selection and sun math run in the page, from `packages/core`.
- **SQLite stays as a build tool.** `npm run setup` still builds `places.db`, then writes the static files from it. The Node server is optional and local.
- **Data files are still not committed.** The site's build makes them, so git holds code only. The deployed site does redistribute them, which CC BY allows with credit.
- **Contact for API headers is the repo URL,** `https://github.com/epoirier-atmo/same-sun`, through `Api-User-Agent`. This replaces the `.env` contact setting, so `.env` is gone.
- **PDFs come from the print dialog.** The browser adds its own margins and headers unless the user turns them off, so the print stylesheet has to look right either way.
- **Deploying is started by hand,** and only after the owner says so. No workflow exists yet.

## Phase 2

- **First load is 1.55 MB at full quality and 0.88 MB on low** (measured from the built site, compressed). Search and place files add about 1.6 MB once someone starts typing, or a few seconds after the globe is painted.
- **Maps are WebP at quality 90 in two sizes.** 16 MB became 1.2 MB with no difference visible in side-by-side screenshots.
- **Low quality** uses the small maps, a pixel ratio of at most 1.25, fewer glazes and strokes, and no Kuwahara pass. Touch devices with small screens, under 8 GB of memory or 4 or fewer cores start on low. The choice is remembered once someone makes it.
- **A still globe is not repainted,** which saves battery.
- **Picking a place goes to the line first,** with Lhasa-like surprises at the top. The place page is one click away. The mockups show both screens but not the order.
- **The short list** is the most striking match (same latitude, far around the planet), then the best known of the 12 highlights. Everyone else is under "See all".
- **When a band has to be widened, the text stops saying "shares its sun",** because at 8 degrees away it is no longer true.
- **"Lhasa, Tibet"** follows the approved mockup. The place page says "Tibet, China", as in GeoNames. Lists use states for the US, Canada and Australia, and countries elsewhere.
- **Left out until they work:** the "Walk the line" and "Make a report" buttons, photos, and the live day and night edge, which moves to Phase 5 with the year dial.
- **The address bar holds the place,** so links can be shared and the back button works.

## Phase 3

- **Real climate colors are the default for the land,** chosen by the owner from the side-by-side. They come from the 1991 to 2020 Köppen classes, so green and ochre now mean something. The climate map loads with the other two, which adds about 85 KB.
- **Settings, Advanced holds the 15 style sliders** from the Phase 0 debug panel. Changes are kept in the browser. Only what differs from the defaults is saved.
- **The neighbor order stays as it was approved.** The plan's 15% score for a good article and photos would need a lookup for every candidate and would reshuffle the list after it appears.
- **A wrong description is worse than none.** A Wikipedia article is used only if its own coordinates are close to ours: 15 miles for towns, more for lakes and deserts. Articles without coordinates are never used.
- **Photos come from the article first,** in reading order with the lead image first, then from within 5 km. Dropped: maps, flags, logos, satellite images, small files, extreme shapes, anything without a free license, and anything without a name to credit where the license asks for one. At most two by one photographer when there is a choice.
- **The page shows three photos, like the mockup.** Selecting one opens it large, with all of them, the full credit and a way to hide it.
- **Each photo has its own small canvas on the page,** painted by one hidden WebGL canvas. They scroll and clip with the text and will print in Phase 4. Photos in the globe's canvas could do none of that.
- **Order on the place page follows the mockup:** photos, facts, charts. The description and the forecast come after them.
- **Landmarks come from Wikipedia as you type,** after a pause of a third of a second and only from three letters up. They have no climate record of their own, so their page shows the nearest town's year and says so.
- **The page keeps weather for 30 minutes and text and photo lists for 30 days,** and photos until cleared, up to 400. Without a connection older answers are shown, and a forecast says how old it is. After a day it is not shown at all.
- **The service worker only keeps the app and the map data already used.** Its version covers code and data together, so the two cannot drift apart. It does not run while developing.
- **Wikimedia requests go one at a time.** Waiting times it asks for are honored, and after two refusals the app stops asking until the time is up.
- **Puyang in Zhejiang has no listed population.** GeoNames gives it the 3.59 million people of Puyang in Henan. Fixed by hand in `scripts/places.mjs`.
- **The Phase 0 sample photo no longer ships with the site.** It is used only to compare with `design/7-how-paint-moves.jpg`.

## Phase 4

- **The comparison opens from the place page,** not straight from the line. A place on the line leads to its page, and the page has "Compare with". Links and the back button work for the comparison and the report too.
- **Two globes share one canvas.** Each paints its own half of the sheet, so there is no second WebGL context and it still runs at 60 fps at 4K.
- **The headline is the biggest difference the data shows:** height first (over 1,000 m), then the widest monthly temperature gap, then rain. Places across the equator say "Opposite seasons", and places outside the band say "Nearly the same sun".
- **"Why they differ" only says what the numbers support.** Height uses the usual cooling of 6.5 °C per kilometer. When height does not explain it, the text says so and names the usual reasons.
- **Twin and stranger must be at least 1,000 miles away.** Closer than that, the twin is usually just the next town over. No stranger is named when it is barely different from the twin.
- **The report is painted once, at twice screen resolution,** as ordinary pictures. It prints without WebGL and works in the downloaded file.
- **The map strip is two rows,** each half way around the planet, starting a little west of home. One row across a letter page would be too small to read.
- **8 pages for most places, 6 for open ocean.** Pages that would have nothing on them are left out.
- **The downloaded page is one file of about 5 MB** with its own fonts, pictures and styles. It makes no requests.
- **Letter paper, no margins.** A4 also gives one page per page, with a thin white band at the top and bottom.
- **The report's code loads only when someone asks for one.** First load is 1,658 KB, or 938 KB in low quality.
- **The three Greek relatives and the twin appear in the report now.** Exploring them on the globe is still Phase 5.

## Phase 5

- **Photos of well known sights come right after the article's lead photo.** They are the lead photos of the most read Wikipedia articles within 4 to 12 km of a town. Popular also means crimes, battles and prisons, so an article has to be described as something to look at. One more request per town, and the page works without it. How often a photo is used on Wikipedia was tried first and was worse: it put a road intersection on top for Gainesville.
- **Walk the line, relatives and the year dial start from the line screen.** The place page has "Walk the line" too, as in the mockup. The walk and the relatives have their own links. The year dial does not.
- **The ground comes from ETOPO 2022 in one file per degree of latitude,** 101 KB each, 180 files. A walk reads one to three of them and nothing is loaded before that. Rows are 5 arc-minutes apart, about 6 miles.
- **Shapes are softened for painting.** Each column takes the highest ground within about 15 arc-minutes, then is smoothed, or mountains would be thinner than a brush stroke. The sea floor is smoothed more. Numbers in the text use the original data.
- **The two ridges behind the line are real too:** the ground about 70 and 150 miles to the north, drawn 16% and 32% taller so they show. A peak there is not on the line itself.
- **Town heights are from GeoNames, the ground from ETOPO,** so a town in a valley can sit below the painted ground.
- **Water is painted as deep as it is, to scale with itself but not with the mountains.** Land gets a pale wash below the line, as in the mockup. It means nothing.
- **Names over the line** come from Natural Earth and show only when they fit. When there is no room for every town, home comes first, then the largest.
- **The year dial keeps the time of day and changes the date.** Daylight on it is for the whole line. The night side is painted with the real position of the sun.
- **The relatives give time by the sun,** not by the clock, because most of them are at sea.
- **Distance to the sea is measured along the line,** west and east. Water has to be at least 100 miles wide to count.

## Phase 6

- **No desktop app.** The site can be installed from the browser with its own icon and works offline, so a separate app would add upkeep and little else.
- **The icon, the link preview and the README clip are painted by the app itself.** Scripts make them again. They show no photos, so they need no credits.
- **Publishing is started by hand** and runs the setup, type check and tests first. Downloads are cached between runs, to go easy on the public servers.
- **Link previews need a full web address,** so the workflow passes it in. A local build leaves those two tags out.
- **Arrow keys turn the globe** unless something else has the focus. Esc closes what is on top, then goes back to the line.
- **Without WebGL 2 there is no globe,** but search, places, charts and photos still work, and a message says so.
- **Text contrast was measured from screenshots** of every screen, against what is really painted behind each word: at least 4.5 to 1, or 3 to 1 for large text.
- **Checked in Chromium, WebKit and Firefox.** WebKit is the engine in Safari, but not Safari itself.

## After launch: phones

- **Two fingers pinch to zoom, and nothing is flung after a pinch.** Before, two fingers were read as one finger jumping back and forth, which could spin the globe 35 times. The logic now lives in `packages/core/src/gesture.ts`, with tests.
- **A flick coasts about 45 degrees at most,** and stopping before letting go leaves the globe still.
- **A drag can start on a place name.** Only a tap opens it.
- **On phones the four actions sit right under the headline,** and the year dial takes their place when it is open, so the night side stays in view.
- **A place page on a phone keeps two buttons under the thumb.** Reports, search and settings are one step back, on the line.

## Phones scroll the page

- **On phones the page itself scrolls, not a panel inside it.** Safari only puts its bars away for the page. Tested in Safari on an iPhone 18 Pro Max simulator: the bars shrink upright and disappear sideways.
- **The globe shrinks into the header as you read,** and a tap on the small one brings it back. Scrolling is the control, so there is no extra button for it.
- **Sideways, the globe is on the left and the words on the right.** Any window up to 500 pixels high gets this layout.
- **The canvas sits in a box that really is the size of the visible part.** With a clip-path, iPhones still gave touches on the hidden part to the globe, and the page would not scroll.
- **Full screen is in Settings where the browser allows it.** iPhones do not allow it for pages, so there Settings explains Add to Home Screen, which opens without the browser around it.
- **The site says it is light only,** so browsers do not darken the paper on their own.

## The lay of the land

- A painted map of the ground around a place, asked for after launch. Heights come from Terrain Tiles, everything else from OpenFreeMap. Neither needs a key. Tiles are only fetched when someone opens this view or moves the map, four at a time, and kept in the browser (at most 900).
- It zooms from about 7 to 420 miles across and opens at 30. Closer in, the heights have no more detail to give. Farther out, the globe does it better.
- Each view is painted as one sheet in a web worker, a little larger than the window. Moving past its edge or zooming half a step paints a new one, which bleeds in over the old.
- Our own small vector tile reader (`packages/core/src/mvt.ts`) replaces a map library. It gave the same answer as the standard one on 618 real features.
- Flat ground is painted steeper than it is, and the page says by how much.
- Lake names are only in the tiles one zoom step closer, so up to 12 of those are fetched, chosen by how much lake they hold.
- Peaks are only named where the ground really rises (over 150 m of relief). In flat country the map data calls every bump a peak.
- Around the 180th meridian near Fiji the height data holds sea floor under dry land. Where dry land reads lower than 500 m below sea level, which is lower than any on Earth, that ground is painted flat and the page says so.
- On phones Safari's own pinch gestures are blocked over the paint, so a pinch never opens the tab overview.

## How this was made

- The story opens from Credits and sources, and from Settings. Its address is `#made`.
- There are no pictures or recordings in it. Scrolling moves the real globe through each stage, so it always shows the current paint.
- Each chapter is one entry in `apps/web/src/ui/Made.tsx`: a time, a title, a few sentences and what the globe should look like. A new feature gets a new entry.
- The times are those of the commits. The text only says what the commits and these notes can back up.
- The thread beside the text is ink, because red belongs to the latitude line.
- With reduced motion, the globe jumps from stage to stage.

## Closing and photos

- Everything that opens closes with an X in its upper right corner, on phones and desktop alike. "Back to" buttons and the Close buttons at the bottom are gone. Esc still works, and so does a click beside a dialog.
- The photo viewer keeps one size, whatever the photo, so its buttons stay where they are. A long caption scrolls in its own space.
- Photos sit side by side in one scrolling reel, so a swipe, a trackpad, the arrow keys and the buttons all move them. It stops at both ends.
