# map-render

A small Express server for comparing web map rendering stacks side by side:

| Page | Stack | Key needed |
| --- | --- | --- |
| `/maplibre` | MapLibre GL + OpenFreeMap (Liberty / Bright / Positron) or MapTiler (Streets / Outdoor / Hybrid / Dataviz) | `MAPTILER_API_KEY` for MapTiler styles only |
| `/mapbox` | Mapbox GL JS (Standard 3D, Streets, Outdoors, Satellite, Dark) | `MAPBOX_ACCESS_TOKEN` |
| `/google` | Google Maps JavaScript API: vector map, map types, traffic/transit/bicycling layers, Advanced Markers, Places nearby search | `GOOGLE_MAPS_API_KEY` |
| `/compare` | OpenFreeMap, MapTiler, Mapbox and Google in a 2×2 grid with synced camera and load timings | as above |
| `/` | Overview and comparison table | — |

Each demo page shows the center, zoom, time to first load, and the last clicked coordinate. MapLibre and Mapbox pages have a style picker; Google has a map-type picker and layer toggles.

## Google Maps setup

1. In Google Cloud, enable **Maps JavaScript API** and (for nearby search) **Places API (New)**.
2. Create an API key, restrict it to those APIs and to HTTP referrer `http://127.0.0.1:3000/*` (plus `http://localhost:3000/*` if you use that).
3. Set `GOOGLE_MAPS_API_KEY` in `.env`. Optionally set `GOOGLE_MAPS_MAP_ID`. If you leave it out, the app uses Google's shared `DEMO_MAP_ID` (see below).

### Why a map ID?

A map ID is not a key or a secret. It points to a map configuration stored in your Google Cloud project, and the browser sends it with every map load. This demo needs one for these reasons:

- **Advanced Markers require it.** Every pin here is an `AdvancedMarkerElement`: saved spots, Places results and the hello marker. Without a map ID, Google logs a warning and doesn't draw them. The older `google.maps.Marker` works without a map ID, but Google has deprecated it.
- **Cloud-based map styling hangs off it.** You design colours, POI density and label visibility in the Cloud Console under *Map Styles* and attach the style to the map ID. Restyling then needs no code change or redeploy. A map that has a map ID ignores the inline JSON `styles` option.
- **It can set the default renderer.** A JavaScript map ID can be *Vector* (with tilt and rotation toggles) or *Raster*. This app passes `renderingType: VECTOR` explicitly, so vector rendering doesn't depend on the map ID. Without that option, the map ID's setting decides.

For `DEMO_MAP_ID` versus your own map ID:

- **`DEMO_MAP_ID`** is a shared ID that Google provides for testing and code samples. It makes Advanced Markers work right away, but it can't be styled and isn't meant for production.
- **Your own map ID** is created in Cloud Console → *Google Maps Platform* → *Map Management* → *Create map ID*. Pick type *JavaScript* and choose *Vector*. Optionally attach a map style, then set `GOOGLE_MAPS_MAP_ID` and restart the server.

No billing account? A [Maps Demo Key](https://developers.google.com/maps/documentation/javascript/demo-key) works for prototyping, limited to about 100 requests a day per API and without reviews/photos.

On `/google`, **Nearby places** runs a Places Nearby Search for the visible area (cafes, restaurants, bars, parks, attractions, fun), top 20 by popularity. Each search is a billed request. Results are not saved as spots because Google's terms restrict caching Places content.

## Custom spots

On `/maplibre`, `/mapbox` and `/google`, click **+ Add spot**, click the map, and enter a name, category and optional note. Spots go to `data/spots.json` on this server (the file is gitignored). Every page shows them, and the compare page shows them read-only. Open a spot's popup to delete it.

- API: `GET /api/spots`, `POST /api/spots` `{ name, category, note?, lat, lng }`, `DELETE /api/spots/:id`.
- Categories: `cafe`, `food`, `bar`, `park`, `fun`, `other`.
- Limits: name up to 80 characters, note up to 280, at most 1000 spots.
- The API has **no auth**. The server listens on `127.0.0.1` by default. If you set `HOST=0.0.0.0` to share it on your LAN, anyone on the network can add or delete spots.
- Spots exist only on this server. To add a place for everyone, edit [OpenStreetMap](https://www.openstreetmap.org) (OpenFreeMap, MapTiler and Mapbox pick up edits on their own refresh schedules) or suggest it on Google Maps.

## Run

```bash
npm install
cp .env.example .env   # then fill in the keys you have
npm run dev            # or: npm start
```

Open http://localhost:3000.

Pages that need a missing key show a placeholder. Everything else still works.

## Configuration (`.env`)

| Var | Purpose |
| --- | --- |
| `PORT` | Server port (default `3000`) |
| `HOST` | Bind address (default `127.0.0.1`; use `0.0.0.0` to share on your LAN) |
| `MAPTILER_API_KEY` | MapTiler key: https://cloud.maptiler.com/account/keys/ |
| `MAPBOX_ACCESS_TOKEN` | Mapbox **public** token (`pk.…`): https://account.mapbox.com/access-tokens/ |
| `GOOGLE_MAPS_API_KEY` | Google Maps Platform browser key: https://console.cloud.google.com/google/maps-apis/credentials |
| `GOOGLE_MAPS_MAP_ID` | Optional Google map ID for Advanced Markers and cloud styling (default `DEMO_MAP_ID`; see [Why a map ID?](#why-a-map-id)) |
| `DEFAULT_LAT` / `DEFAULT_LNG` / `DEFAULT_ZOOM` | Initial view (default: central Bengaluru, `12.9716, 77.5946`, zoom 13) |

All keys end up in the browser through `/config.js`, which is how these providers are designed to work. Restrict them by URL or referrer in the provider dashboards. The server will not expose a token unless it starts with `pk.`, so a secret `sk.` token stays on the server.

## Notes

- Mapbox GL JS v2+ is proprietary and billed per map load. MapLibre GL is the BSD-licensed fork of v1.
- Google Maps bills per map load and per Places request after the monthly free usage. A Places request is billed at the highest SKU among the fields it asks for (this demo asks for ratings, a higher tier).
- `DEFAULT_ZOOM` is in GL units (512px tiles). Google uses 256px tiles, so the Google pages add 1 to match the scale.
