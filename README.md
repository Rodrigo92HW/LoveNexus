# LoveNexus

Phone companion apps for the For Love PTA3 campaign, one per character. They live in one repository and share one toolchain. Each app stands alone: it has its own address, Home Screen icon, offline cache and save, and none imports another.

| App | Character | Folder | Address once deployed |
| --- | --- | --- | --- |
| Terra Exchange | The Gambler | `apps/terra-exchange` | `…github.io/LoveNexus/terra-exchange/` |
| Oppenheimer Labs — The Dial | Jessica Oppenheimer | `apps/the-dial` | `…github.io/LoveNexus/the-dial/` |
| Spider-Man — Stones | Spider-Man | `apps/spidey` | `…github.io/LoveNexus/spidey/` |

```
npm install
npm test            # every app's tests
npm run dev:terra   # one app's dev server (also dev:dial, dev:spidey)
npm run build       # type-checks everything, then builds each app into dist/<app>/
```

`shared/` holds what several apps use: the journal (atomic operations, undo, history), persistence and export, dice, the Health and Threshold engines, and the UI kit. Apps import it as `@shared/...`; each app skins the UI kit through its own `index.css`.

`.github/workflows/deploy.yml` runs the tests, builds every app, and publishes `dist/` to GitHub Pages on every push to `main`. `home/index.html` is the site's front page, a card per app; the build copies it to `dist/index.html`.

## Adding a character

1. Copy an app folder to `apps/<new-app>/`. Change its `index.html` title, its `vite.config.ts` (manifest names, colours, and `outDir: '../../dist/<new-app>'`), its icons and its `src/`. Keep `resolve: { tsconfigPaths: true }` and the `@source "../../../shared"` line in its `index.css` if it uses `shared/`.
2. Use a new localStorage key in its store. All apps share one origin, so keys must not collide.
3. Add `dev:<name>` and a `vite build apps/<new-app>` step to `package.json`, before the step that copies `home/index.html`. `npm test` finds the new app by itself.
4. Add a card for it to `home/index.html`.
