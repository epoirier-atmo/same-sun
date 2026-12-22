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
