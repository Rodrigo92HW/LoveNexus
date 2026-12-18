# Spider-Man — Stones System

Character companion for **Spider-Man**, a custom PTA3 character whose Stones improve his Statistics, biological powers, webbing and Stark Suit. It's a phone web app (a PWA) that runs offline and stores everything on the device.

Run these from the LoveNexus root:

```
npm run dev:spidey  # dev server, also reachable on your LAN
npm test            # every app's tests, including the Stone Engine (mandatory cases A–M)
npm run build       # production build of every app; this one lands in dist/spidey/
```

Install: open the deployed address in Safari (iPhone: Share → Add to Home Screen) or Chrome (Android: ⋮ → Install app). It needs HTTPS to work offline. Use **Settings → Export JSON** for backups.

## Layout

- `src/spidey/schema.ts`: the Zod save format and the class rules as editable data (progression table, HP per Stone, redistribution rules).
- `src/spidey/stones.ts`: the Stone Engine. Reserves per level, the two independent pools, redistribution cost (a Stone moved from A to B costs 1) and validation. Pure functions.
- `src/spidey/features.ts`: Features, Web maneuvers and Webbing formulations as data, each with its own formulas.
- `src/spidey/engine.ts`: atomic operations (shared journal, full-state undo), derived values, the allocation preview and the Web Action Builder. HP and Thresholds go through the shared Health engine.
- `src/spidey/screens/`: Overview, Stones, Friendly Neighbor, Web Lab, Stark Suit, Settings.
