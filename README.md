# Same Sun

Two places on the same latitude share the same day length and noon sun on every date of the year, and little else. Same Sun is a watercolor globe for exploring that.

This is a hobby project that runs on your own computer. Phases 0 and 1 of [PLAN.md](PLAN.md) are done: the painted globe, and the place data behind it. The two are not connected yet, so there is no search box on screen.

## Run it

Needs Node 24 or newer.

```
npm install
npm run setup   # downloads about 170 MB of public data and prepares it
npm run dev     # then open http://127.0.0.1:5180
```

Drag to turn the globe. Press `D` for the debug panel: frame rate, the four stages of each paint transition, and live shader controls.

`npm run shots` (with the dev server running) saves the globe beside the design references in `shots/`. It needs `npx playwright install chromium` once.

`npm test` checks the sun, climate, search and neighbor logic against known answers. Run setup first.

## License

Code is MIT. Data, photos and fonts keep their own licenses: see [CREDITS.md](CREDITS.md).
