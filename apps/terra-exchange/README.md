# Terra Exchange

Market tracker for **The Gambler** (custom PTA3 class). It's a phone web app (a PWA) laid out for a Samsung S20 FE. It runs offline and stores everything on the device.

Run these from the LoveNexus root (see its README):

```
npm run dev:terra # dev server, also reachable on your LAN
npm test          # every app's tests, including the Market Engine (mandatory cases A–K)
npm run build     # production build of every app; this one lands in dist/terra-exchange/
```

## Installing on the phone

Android only allows a PWA to install and work offline when it is served over **HTTPS**. Plain `http://<pc-ip>` does not qualify.

- **Recommended:** upload `dist/terra-exchange/` to any static HTTPS host (Netlify, Cloudflare Pages, GitHub Pages). Open the URL in Chrome on the phone, then choose ⋮ → *Add to Home screen* / *Install app*. After that it works with no connection.
- **Over USB:** run `npm run dev:terra`, then run `adb reverse tcp:5173 tcp:5173` and open `http://localhost:5173` on the phone.

Data stays in the browser storage of whichever address it was installed from. Use **Settings → Export JSON** for backups, or to move the save to another address.

## Layout

- `src/engine/`: the Market Engine (no React). Contains the formulas, atomic `commit`/`undo`/`preview`, all operations, the Zod save schema and the default settings.
- `src/store.ts`: Zustand store, plus autosave to localStorage.
- `src/screens/`: Market, Trade, Portfolio, Features, History, Settings.
