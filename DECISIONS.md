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
