# CLAUDE.md

Demo server for comparing map renderers (MapLibre GL+OpenFreeMap/MapTiler, Mapbox GL JS, Google Maps Platform). Leaflet+OSM was removed on purpose; don't re-add it.

## Layout
- `server.js` is the Express app. It serves `public/` (extensionless `.html`) and `/vendor/<pkg>/` from `node_modules/<pkg>/dist`. It also serves `/config.js`, which sets `window.MAP_CONFIG` from `.env`.
- `public/common.js` holds shared ES module helpers: the nav, the stats panel, the style picker, the missing-key placeholder, the style URL constants, the Google loader (`loadGoogleMaps`, `addGoogleSpotMarker`, `GOOGLE_*`), and the spots UI (`setupSpots`, `loadSpots`, `spotPopup`, `spotColor`).
- `public/{index,maplibre,mapbox,google,compare}.html` are the pages. Page logic lives in inline `<script type="module">`. `public/mapbox-frame.html` is the Mapbox pane that the compare page embeds in an iframe.
- Custom spots: `/api/spots` (GET/POST/DELETE) in `server.js`, persisted to `data/spots.json` (gitignored). Memory is the source of truth. Writes are serialized and use a temp file plus rename. The server validates input, and the category list lives in `publicConfig.spotCategories`.
  - Each page passes `setupSpots(panelEl, mapEl, addMarker)` a library-specific `addMarker(spot, popupEl) => removeFn`, then calls the returned `onMapClick(lat, lng)` from its map click handler. It returns true when the click placed a spot (Google uses this to `e.stop()` its POI info window). The compare page only displays spots.

## Conventions
- No bundler. Libraries come from npm and are served from `node_modules`, so versions are pinned by the lockfile.
  - Mapbox GL loads as a UMD `<script>` tag and exposes the global `mapboxgl`.
  - MapLibre GL v6 is **ESM only** and has named exports: `import * as maplibregl from '/vendor/maplibre-gl/maplibre-gl.mjs'`. It finds its worker through `import.meta.url`.
  - Google Maps can't be bundled: `loadGoogleMaps()` injects the bootstrap script (`v=weekly&loading=async&callback=`) once, then pages call `google.maps.importLibrary(...)`. Key rejections arrive via `window.gm_authFailure`, re-dispatched as the `google-maps-auth-failure` event.
- Google specifics: `renderingType: VECTOR` needs `tiltInteractionEnabled`/`headingInteractionEnabled` set explicitly; Advanced Markers need a map ID (`GOOGLE_MAPS_MAP_ID`, default `DEMO_MAP_ID`). Places results must not be persisted (Google ToS), so they're never saved as spots.
- Only public, browser-safe values go into `MAP_CONFIG`. The Mapbox token must start with `pk.`; otherwise the server drops it.
- The server binds to `127.0.0.1` by default (`HOST` env) because the spots API has no auth.
- The default view is central Bengaluru (12.9716, 77.5946, z13).
- Compare page sync: views use GL zoom, and `googleZoom = glZoom + 1` (`GOOGLE_ZOOM_OFFSET`, 256px tiles). A `syncing` flag stops feedback loops; Google's adapter also ignores its own camera events for 250 ms after `set()` because it clamps tilt and fires events async.
- **MapLibre and Mapbox GL can't share a document.** MapLibre runs `register('Object', Object)`, which sets a permanent `Object._classRegistryKey`. Mapbox's worker serializer then throws `Cannot read properties of undefined (reading 'omit')` and draws a blank map. That's why the compare page loads Mapbox in a same-origin iframe (`public/mapbox-frame.html`), which exposes `window.connectPane({ onMove, onLoad }) => { get, set }`.
- Build DOM with `textContent`, not `innerHTML`.

## Commands
- `npm run dev` (node --watch) / `npm start`
- Headless check: `--virtual-time-budget` in headless Chrome stalls MapLibre tile workers. Use Playwright with real waits instead.
