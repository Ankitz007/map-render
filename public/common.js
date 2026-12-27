export const config = window.MAP_CONFIG;

// GL libraries use 512px tiles, Google Maps uses 256px tiles: same scale => googleZoom = glZoom + 1.
export const GOOGLE_ZOOM_OFFSET = 1;

export const GOOGLE_MAP_TYPES = {
  Roadmap: 'roadmap',
  Satellite: 'satellite',
  Hybrid: 'hybrid',
  Terrain: 'terrain',
};

let googleMapsPromise;

/**
 * Loads the Google Maps JavaScript API once (bootstrap loader, async). Resolves to `google.maps`;
 * get classes with `google.maps.importLibrary(...)`. Google calls `window.gm_authFailure` when the
 * key is rejected; this is re-dispatched as a `google-maps-auth-failure` window event.
 */
export function loadGoogleMaps() {
  googleMapsPromise ??= new Promise((resolve, reject) => {
    const callback = '__mapRenderGoogleReady';
    window[callback] = () => {
      delete window[callback];
      resolve(window.google.maps);
    };
    window.gm_authFailure = () => window.dispatchEvent(new Event('google-maps-auth-failure'));
    const params = new URLSearchParams({ key: config.googleMapsKey, v: 'weekly', loading: 'async', callback });
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?${params}`;
    script.async = true;
    script.onerror = () => reject(new Error('Could not load the Google Maps JavaScript API'));
    document.head.append(script);
  });
  return googleMapsPromise;
}

export const GOOGLE_AUTH_HELP =
  'Google rejected the API key. Check that Maps JavaScript API is enabled, billing (or a demo key) is set up, and the HTTP referrer restriction allows this origin. The browser console has the exact error.';

/** Draws a saved spot as an Advanced Marker. Returns a function that removes it. */
export function addGoogleSpotMarker(map, { AdvancedMarkerElement, PinElement }, infoWindow, spot, content) {
  const marker = new AdvancedMarkerElement({
    map,
    position: { lat: spot.lat, lng: spot.lng },
    title: spot.name,
    gmpClickable: true,
  });
  marker.append(new PinElement({ background: spotColor(spot.category), borderColor: '#fff', glyphColor: '#fff' }));
  marker.addEventListener('gmp-click', () => {
    infoWindow.setContent(content);
    infoWindow.open({ anchor: marker, map });
  });
  return () => {
    infoWindow.close();
    marker.map = null;
  };
}

export const OPENFREEMAP_STYLES = {
  'OpenFreeMap Liberty': 'https://tiles.openfreemap.org/styles/liberty',
  'OpenFreeMap Bright': 'https://tiles.openfreemap.org/styles/bright',
  'OpenFreeMap Positron': 'https://tiles.openfreemap.org/styles/positron',
};

export const maptilerStyles = (key) => ({
  'MapTiler Streets': `https://api.maptiler.com/maps/streets-v2/style.json?key=${encodeURIComponent(key)}`,
  'MapTiler Outdoor': `https://api.maptiler.com/maps/outdoor-v2/style.json?key=${encodeURIComponent(key)}`,
  'MapTiler Satellite Hybrid': `https://api.maptiler.com/maps/hybrid/style.json?key=${encodeURIComponent(key)}`,
  'MapTiler Dataviz': `https://api.maptiler.com/maps/dataviz/style.json?key=${encodeURIComponent(key)}`,
});

export const MAPBOX_STYLES = {
  'Mapbox Standard (3D)': 'mapbox://styles/mapbox/standard',
  'Mapbox Streets': 'mapbox://styles/mapbox/streets-v12',
  'Mapbox Outdoors': 'mapbox://styles/mapbox/outdoors-v12',
  'Mapbox Satellite Streets': 'mapbox://styles/mapbox/satellite-streets-v12',
  'Mapbox Dark': 'mapbox://styles/mapbox/dark-v11',
};

const PAGES = [
  ['/', 'Overview'],
  ['/maplibre', 'MapLibre GL'],
  ['/mapbox', 'Mapbox GL JS'],
  ['/google', 'Google Maps'],
  ['/compare', 'Compare (synced)'],
];

export function renderNav() {
  const here = location.pathname.replace(/\.html$/, '').replace(/\/index$/, '/') || '/';
  const bar = document.createElement('header');
  bar.className = 'topbar';
  const brand = document.createElement('strong');
  brand.textContent = 'map-render';
  bar.append(brand);
  for (const [href, label] of PAGES) {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = label;
    if (href === here) a.className = 'active';
    bar.append(a);
  }
  document.body.prepend(bar);
}

export function showMissing(container, envVar, what) {
  const box = document.createElement('div');
  box.className = 'missing';
  const msg = document.createElement('div');
  msg.append(`${what} needs `);
  const code = document.createElement('code');
  code.textContent = envVar;
  msg.append(code, ' in .env — then restart the server.');
  box.append(msg);
  container.append(box);
}

/** Creates a small stats panel; returns setters for live values. */
export function createPanel(container, title, note) {
  const panel = document.createElement('div');
  panel.className = 'panel';
  const h = document.createElement('h2');
  h.textContent = title;
  panel.append(h);

  const slot = document.createElement('div');
  panel.append(slot);

  const dl = document.createElement('dl');
  const fields = {};
  for (const name of ['Center', 'Zoom', 'Load', 'Clicked']) {
    const dt = document.createElement('dt');
    dt.textContent = name;
    const dd = document.createElement('dd');
    dd.textContent = '—';
    fields[name] = dd;
    dl.append(dt, dd);
  }
  panel.append(dl);

  if (note) {
    const p = document.createElement('p');
    p.textContent = note;
    panel.append(p);
  }
  container.append(panel);

  return {
    el: panel,
    slot,
    view(lat, lng, zoom) {
      fields.Center.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      fields.Zoom.textContent = zoom.toFixed(2);
    },
    loaded(ms) { fields.Load.textContent = `${Math.round(ms)} ms`; },
    clicked(lat, lng) { fields.Clicked.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`; },
  };
}

/** Builds a <select> from { label: url } groups. Disabled groups are shown but not selectable. */
export function styleSelect(groups, onChange) {
  const select = document.createElement('select');
  for (const { label, styles, disabled } of groups) {
    const og = document.createElement('optgroup');
    og.label = disabled ? `${label} (key missing)` : label;
    for (const [name, url] of Object.entries(styles)) {
      const opt = document.createElement('option');
      opt.value = url;
      opt.textContent = name;
      opt.disabled = Boolean(disabled);
      og.append(opt);
    }
    select.append(og);
  }
  select.addEventListener('change', () => onChange(select.value));
  return select;
}

// --- Custom spots (stored on this server via /api/spots) ------------------

const SPOT_COLORS = {
  cafe: '#9c5b2e',
  food: '#e8590c',
  bar: '#7048e8',
  park: '#2f9e44',
  fun: '#d6336c',
  other: '#495057',
};
export const spotColor = (category) => SPOT_COLORS[category] ?? SPOT_COLORS.other;

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const msg = await res.json().then((j) => j.error, () => null);
    throw new Error(msg || `${method} ${url} failed (${res.status})`);
  }
  return res.status === 204 ? null : res.json();
}

export const loadSpots = () => api('GET', '/api/spots');

/** Popup content for a spot. Pass onDelete to show a Delete button. */
export function spotPopup(spot, onDelete) {
  const el = document.createElement('div');
  el.className = 'spot-popup';
  const name = document.createElement('strong');
  name.textContent = spot.name;
  const meta = document.createElement('div');
  meta.className = 'muted';
  meta.textContent = spot.category;
  meta.style.color = spotColor(spot.category);
  el.append(name, meta);
  if (spot.note) {
    const note = document.createElement('p');
    note.textContent = spot.note;
    el.append(note);
  }
  if (onDelete) {
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Delete';
    del.addEventListener('click', () => {
      if (confirm(`Delete "${spot.name}"?`)) onDelete().catch((err) => alert(err.message));
    });
    el.append(del);
  }
  return el;
}

/**
 * Adds the "My spots" section to a panel and loads saved spots.
 * addMarker(spot, popupEl) must put a marker on the map and return a function that removes it.
 * Returns onMapClick(lat, lng); call it from the map's click handler. It returns true when the
 * click was used to place a spot.
 */
export function setupSpots(panelEl, mapEl, addMarker) {
  const section = document.createElement('section');
  section.className = 'spots';

  const head = document.createElement('div');
  head.className = 'spots-head';
  const title = document.createElement('strong');
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.textContent = '+ Add spot';
  head.append(title, addBtn);

  const hint = document.createElement('p');
  hint.textContent = 'Click the map where the spot is.';

  const form = document.createElement('form');
  const coords = document.createElement('div');
  coords.className = 'muted';
  const name = Object.assign(document.createElement('input'), {
    required: true, maxLength: 80, placeholder: 'Name, e.g. Third Wave Coffee',
  });
  const category = document.createElement('select');
  for (const c of config.spotCategories) category.append(new Option(c, c));
  const note = Object.assign(document.createElement('textarea'), {
    maxLength: 280, rows: 2, placeholder: 'Note (optional)',
  });
  const save = Object.assign(document.createElement('button'), { type: 'submit', textContent: 'Save' });
  const cancel = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Cancel' });
  const actions = document.createElement('div');
  actions.className = 'spots-actions';
  actions.append(save, cancel);
  form.append(coords, name, category, note, actions);

  const error = document.createElement('p');
  error.className = 'error';

  section.append(head, hint, form, error);
  panelEl.append(section);

  let count = 0;
  let pending = null; // { lat, lng } chosen on the map
  let mode = 'idle'; // idle | picking | form

  const render = () => {
    title.textContent = `My spots (${count})`;
    addBtn.hidden = mode !== 'idle';
    hint.hidden = mode !== 'picking';
    form.hidden = mode !== 'form';
    mapEl.classList.toggle('picking', mode !== 'idle');
    if (pending) coords.textContent = `${pending.lat.toFixed(5)}, ${pending.lng.toFixed(5)} (click map to move)`;
  };
  const setMode = (m) => {
    mode = m;
    error.textContent = '';
    if (m === 'idle') {
      pending = null;
      form.reset();
    }
    render();
  };

  const show = (spot) => {
    let remove = () => {};
    const popup = spotPopup(spot, async () => {
      await api('DELETE', `/api/spots/${encodeURIComponent(spot.id)}`);
      remove();
      count -= 1;
      render();
    });
    remove = addMarker(spot, popup);
    count += 1;
  };

  addBtn.addEventListener('click', () => setMode('picking'));
  cancel.addEventListener('click', () => setMode('idle'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    save.disabled = true;
    try {
      const spot = await api('POST', '/api/spots', {
        name: name.value, category: category.value, note: note.value, lat: pending.lat, lng: pending.lng,
      });
      show(spot);
      setMode('idle');
    } catch (err) {
      error.textContent = err.message;
    } finally {
      save.disabled = false;
    }
  });

  loadSpots()
    .then((spots) => spots.forEach(show))
    .catch((err) => { error.textContent = `Could not load spots: ${err.message}`; })
    .finally(render);
  render();

  return (lat, lng) => {
    if (mode === 'idle') return false;
    pending = { lat, lng };
    const firstPick = mode === 'picking';
    mode = 'form';
    render();
    if (firstPick) name.focus();
    return true;
  };
}
