# Same Sun

Two places on the same latitude share the same day length and noon sun on every date of the year, and little else. Same Sun is a watercolor globe for exploring that.

It is a hobby project and a static site: everything runs in the browser, with no server, account or tracking. Phases 0 to 5 of [PLAN.md](PLAN.md) are done: search for a place or a landmark, watch its latitude get painted around the globe, and meet the places that share it, with their climate, sun, weather, photos and a short description. Places you have opened also work without a connection. Any two places can be compared side by side, and any place can become an illustrated report to print, save as a PDF or download as a single web page. You can also meet the three people who live opposite you, turn the year and watch the night side move, or unroll the globe and walk your line all the way around.

## Run it

Needs Node 24 or newer.

```
npm install
npm run setup   # downloads about 170 MB of public data and prepares it
npm run dev     # then open http://127.0.0.1:5180
```

Type a place, or coordinates such as `29.65, -82.32`. Drag to turn the globe, scroll to zoom, and click any name to read about it. Settings has metric units and a lighter paint mode for phones and older laptops. Press `D` for the debug panel.

To see the site exactly as it is built, run `npm run build` and then `npm run preview`, which serves it under `/same-sun/`. That small local server is optional. Any static host works.

`npm run shots` (with the dev server running) saves the globe beside the design references in `shots/`. It needs `npx playwright install chromium` once.

`npm test` checks the sun, climate, search and neighbor logic against known answers. Run setup first.

## License

Code is MIT. Data, photos and fonts keep their own licenses: see [CREDITS.md](CREDITS.md).
