# Same Sun

Two places on the same latitude share the same day length and noon sun on every date of the year, and little else. Same Sun is a watercolor globe for exploring that.

This is a hobby project that runs on your own computer. It is at Phase 0 of [PLAN.md](PLAN.md): proving the look. There is no search or place data yet.

## Run it

Needs Node 22 or newer.

```
npm install
npm run setup   # downloads about 50 MB of public map data and builds the textures
npm run dev     # then open http://127.0.0.1:5180
```

Drag to turn the globe. Press `D` for the debug panel: frame rate, the four stages of each paint transition, and live shader controls.

`npm run shots` (with the dev server running) saves the globe beside the design references in `shots/`. It needs `npx playwright install chromium` once.

## License

Code is MIT. Data, photos and fonts keep their own licenses: see [CREDITS.md](CREDITS.md).
