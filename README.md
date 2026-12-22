# Same Sun

Two places on the same latitude share the same day length and noon sun on every date of the year, and little else. Same Sun is a watercolor globe for exploring that.

![Typing Gainesville paints its latitude around a watercolor globe, which then unrolls into the ground along that line](docs/same-sun.webp)

It is a hobby project and a static site: everything runs in the browser, with no server, account or tracking.

- **Find your line.** Search for a place or a landmark, watch its latitude get painted around the globe, and meet the places that share it, with their climate, sun, weather, photos and a short description.
- **Compare** any two places side by side.
- **Walk the line.** The globe unrolls, and you travel all the way around over real mountains and sea floor.
- **See the lay of the land:** the ground around a place, painted, to drag and zoom from about 7 to 420 miles across.
- **Meet the relatives:** the three people who live opposite you, and your climate twin and stranger.
- **Turn the year** and watch the night side move.
- **Make a report** to print, save as a PDF or download as a single web page.

Places you have opened also work without a connection. The idea and the art direction are in [PLAN.md](PLAN.md), and the choices made along the way in [DECISIONS.md](DECISIONS.md).

## Run it

Needs Node 24 or newer.

```
npm install
npm run setup   # downloads about 170 MB of public data and prepares it, about 2 minutes
npm run dev     # then open http://127.0.0.1:5180
```

Type a place, or coordinates such as `29.65, -82.32`. Drag to turn the globe, scroll to zoom, and click any name to read about it. From the keyboard, the arrow keys turn it, `+` and `-` zoom, and `Esc` goes back. Settings has metric units and a lighter paint mode for phones and older laptops. Press `D` for the debug panel.

To see the site exactly as it is built, run `npm run build` and then `npm run preview`, which serves it under `/same-sun/`. That small local server is optional. Any static host works.

`npm run shots` (with the dev server running) saves the globe beside the design references in `shots/`. It needs `npx playwright install chromium` once.

`npm test` checks the sun, climate, search and neighbor logic against known answers. Run setup first.

`node scripts/icons.mjs` paints the app icon again and `node scripts/record.mjs` records the clip above, both with the dev server running.

## Publish it

[Publish the site](.github/workflows/pages.yml) builds everything and puts it on GitHub Pages. It never runs on its own. In the repository, set Settings, Pages, Source to GitHub Actions once. Then open Actions, choose "Publish the site" and select Run workflow.

## License

Code is MIT. Data, photos and fonts keep their own licenses: see [CREDITS.md](CREDITS.md).
