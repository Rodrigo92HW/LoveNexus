# Oppenheimer Labs — The Dial

Character companion for **Jessica Oppenheimer (The Dial)**, a custom PTA3 class. It's a phone web app (a PWA) laid out for an iPhone 16 Pro. It runs offline and stores everything on the device.

Run these from the LoveNexus root (see its README):

```
npm run dev:dial  # dev server, also reachable on your LAN
npm test          # every app's tests, including the Dial Engine (mandatory cases A–K)
npm run build     # production build of every app; this one lands in dist/the-dial/
```

## Installing on the iPhone

iOS only runs a web app offline when it is served over **HTTPS**. A plain `http://<pc-ip>` address works in Safari, but not offline.

1. Host `dist/the-dial/` on any static HTTPS host. The LoveNexus deploy workflow publishes it to GitHub Pages on every push to `main`.
2. Open the URL in **Safari** (not Chrome), tap **Share → Add to Home Screen**.
3. Launch it from the Home Screen icon. It opens full-screen and works with no connection.

The save lives in the storage of the installed app. Use **Settings → Export JSON** for backups (on iPhone this opens the share sheet: choose *Save to Files*), or to move the save to another address or device.

## Layout

- `src/jessica/` is the Jessica module. Shared code (journal, persistence, dice, Health and Thresholds, UI kit) lives in LoveNexus `shared/`.
  - `schema.ts` holds the Zod save format and **every provisional rule as editable data** (Dial order, increments, limits, Tier requirements, control thresholds, HP and Technology Grade costs).
  - `engine.ts` is the Dial Engine. It has no React and is pure apart from `exec`, which runs each operation atomically.
  - `features.ts` is the Feature library as data. Each Feature's numbers come from its `calc()`.
  - `screens/` holds The Dial, Features, Workshop and Settings.

