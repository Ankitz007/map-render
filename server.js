import dotenv from 'dotenv';
import express from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

dotenv.config({ quiet: true });

const root = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.disable('x-powered-by');

const num = (value, fallback) => {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
};

let mapboxToken = process.env.MAPBOX_ACCESS_TOKEN?.trim() ?? '';
if (mapboxToken && !mapboxToken.startsWith('pk.')) {
  console.warn('[map-render] MAPBOX_ACCESS_TOKEN is not a public "pk." token; refusing to expose it to the browser.');
  mapboxToken = '';
}

// Everything here is sent to the browser. Only put public, URL-restricted keys in it.
const publicConfig = {
  center: {
    lat: num(process.env.DEFAULT_LAT, 12.9716),
    lng: num(process.env.DEFAULT_LNG, 77.5946),
  },
  zoom: num(process.env.DEFAULT_ZOOM, 13),
  maptilerKey: process.env.MAPTILER_API_KEY?.trim() ?? '',
  mapboxToken,
  googleMapsKey: process.env.GOOGLE_MAPS_API_KEY?.trim() ?? '',
  // DEMO_MAP_ID is Google's shared test map ID (enables Advanced Markers). Use your own in production.
  googleMapId: process.env.GOOGLE_MAPS_MAP_ID?.trim() || 'DEMO_MAP_ID',
  spotCategories: ['cafe', 'food', 'bar', 'park', 'fun', 'other'],
};

app.get('/config.js', (_req, res) => {
  res
    .type('application/javascript')
    .set('Cache-Control', 'no-store')
    .send(`window.MAP_CONFIG = ${JSON.stringify(publicConfig)};\n`);
});

app.get('/healthz', (_req, res) => res.json({ ok: true }));
app.get('/favicon.ico', (_req, res) => res.status(204).end());

// --- Custom spots: stored only on this server, in data/spots.json ---------
const SPOTS_FILE = path.join(root, 'data', 'spots.json');
const MAX_SPOTS = 1000;

async function readSpots() {
  try {
    const data = JSON.parse(await readFile(SPOTS_FILE, 'utf8'));
    if (!Array.isArray(data)) throw new Error(`${SPOTS_FILE} must contain a JSON array`);
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err; // Don't start with an empty list and overwrite a corrupt-but-recoverable file.
  }
}

const spots = await readSpots();

// Writes are serialized; each one snapshots the full in-memory list (write temp file, then rename).
let writeChain = Promise.resolve();
function persistSpots() {
  const write = writeChain.then(async () => {
    await mkdir(path.dirname(SPOTS_FILE), { recursive: true });
    const tmp = `${SPOTS_FILE}.tmp`;
    await writeFile(tmp, `${JSON.stringify(spots, null, 2)}\n`);
    await rename(tmp, SPOTS_FILE);
  });
  writeChain = write.catch(() => {});
  return write;
}

function parseSpot(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const note = typeof body?.note === 'string' ? body.note.trim() : '';
  const { category, lat, lng } = body ?? {};
  if (!name || name.length > 80) return { error: 'name must be 1-80 characters' };
  if (note.length > 280) return { error: 'note must be at most 280 characters' };
  if (!publicConfig.spotCategories.includes(category)) return { error: 'unknown category' };
  if (typeof lat !== 'number' || !(lat >= -90 && lat <= 90)) return { error: 'invalid lat' };
  if (typeof lng !== 'number' || !(lng >= -180 && lng <= 180)) return { error: 'invalid lng' };
  return { spot: { name, category, note, lat, lng } };
}

app.get('/api/spots', (_req, res) => res.json(spots));

app.post('/api/spots', express.json({ limit: '4kb' }), async (req, res, next) => {
  const { spot, error } = parseSpot(req.body);
  if (error) return res.status(400).json({ error });
  if (spots.length >= MAX_SPOTS) return res.status(409).json({ error: `limit of ${MAX_SPOTS} spots reached` });
  const saved = { id: randomUUID(), ...spot, createdAt: new Date().toISOString() };
  spots.push(saved);
  try {
    await persistSpots();
  } catch (err) {
    spots.splice(spots.indexOf(saved), 1);
    return next(err);
  }
  res.status(201).json(saved);
});

app.delete('/api/spots/:id', async (req, res, next) => {
  const i = spots.findIndex((s) => s.id === req.params.id);
  if (i === -1) return res.status(404).json({ error: 'not found' });
  const [removed] = spots.splice(i, 1);
  try {
    await persistSpots();
  } catch (err) {
    spots.splice(i, 0, removed);
    return next(err);
  }
  res.status(204).end();
});

// Serve map libraries from node_modules so versions are pinned by package-lock.json.
const vendor = (pkg) => express.static(path.join(root, 'node_modules', pkg, 'dist'), { maxAge: '1d' });
app.use('/vendor/maplibre-gl', vendor('maplibre-gl'));
app.use('/vendor/mapbox-gl', vendor('mapbox-gl'));

app.use(express.static(path.join(root, 'public'), { extensions: ['html'] }));

// Client errors (e.g. malformed JSON) get a short JSON reply; only real failures are logged.
app.use((err, _req, res, _next) => {
  const statusCode = err.status ?? err.statusCode ?? 500;
  if (statusCode >= 500) console.error(err);
  res.status(statusCode).json({ error: statusCode >= 500 ? 'internal error' : err.message });
});

const port = num(process.env.PORT, 3000);
// Defaults to localhost because /api/spots has no auth. Set HOST=0.0.0.0 to share on your LAN.
const host = process.env.HOST?.trim() || '127.0.0.1';
app.listen(port, host, () => {
  console.log(`[map-render] http://${host === '0.0.0.0' ? 'localhost' : host}:${port} (listening on ${host})`);
  console.log(`  Custom spots: ${spots.length} loaded from ${path.relative(root, SPOTS_FILE)}`);
  console.log(`  MapTiler key: ${publicConfig.maptilerKey ? 'set' : 'missing (MapTiler styles disabled)'}`);
  console.log(`  Mapbox token: ${publicConfig.mapboxToken ? 'set' : 'missing (Mapbox demo disabled)'}`);
  console.log(`  Google Maps key: ${publicConfig.googleMapsKey ? `set (map ID ${publicConfig.googleMapId})` : 'missing (Google demo disabled)'}`);
});
