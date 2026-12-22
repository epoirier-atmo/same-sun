# Design references

Approved mockups for Same Sun. PLAN.md, section 4, says what each image is for.

These are still images made offline in Python. They show the target look, not a working app.

## The recipe

`recipe/paint.py` is the painter behind the mockups. It is reference material and is not meant to ship. The useful parts to port to shaders:

- `Sheet.out`: subtractive pigment over paper, with the opaque red line added last
- `Sheet.shape`: a wash with a dark rim and paper grain
- `globe`: layer order, white coast gaps, bare-paper patches in the ocean, and `run`, which sets how far wet paint spills

It reads `ne_50m_land.geojson`, `ne_50m_lakes.geojson`, `2_no_clouds_4k.jpg` and `elev_bump_4k.jpg` from `./data/`.

## Credits

- Coastlines and lakes: Natural Earth, public domain
- Earth color and elevation images: from github.com/turban/webgl-earth. Check their terms before using those files in the app; the plan calls for other sources.
- Climate figures: Wikipedia articles on Gainesville, Florida and Lhasa
- Sample photo in `7-how-paint-moves.jpg`: danielbuechele, CC BY 2.0, https://www.flickr.com/photos/danielbuechele/6061409035/ (altered to show the transition)
