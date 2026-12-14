#!/usr/bin/env node
/**
 * Descarga única del contexto real de Residencias Caroní y lo guarda en coordenadas locales
 * del modelo (metros; X = Este, Z = Sur, origen = centro del edificio), listo para el Estudio 3D.
 *
 *  - Topografía cercana (700 × 700 m, paso 20 m) y El Ávila real (12 × 7 km, paso 250 m)
 *    desde Google Elevation API con VITE_GOOGLE_MAPS_API_KEY de .env (no se imprime).
 *  - Huellas de edificios y ejes viales desde OpenStreetMap (Overpass API, ODbL:
 *    © OpenStreetMap contributors).
 *
 * Uso:  node scripts/context/fetch-altamira-context.mjs [--lat <lat> --lng <lng> --confirmado]
 * Salida: src/data/altamira-context.json  (el resultado se versiona; no hace falta
 * volver a descargar salvo que se quiera actualizar el contexto)
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'src', 'data', 'altamira-context.json');

// Origen = centro del lote/edificio. Por defecto ALTAMIRA_EXACT_COORDS (useMaps3DGeodeticConfig.ts),
// (centro del lote calibrado en el Entorno 3D). Pasar --confirmado para dibujar las calles.
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const ORIGIN = {
  lat: Number(arg('--lat') ?? 10.5079272),
  lng: Number(arg('--lng') ?? -66.8546056),
};
const ORIGIN_CONFIRMED = process.argv.includes('--confirmado');
// El GLB está girado -0.8° respecto al Norte geográfico (GLB_TRUE_NORTH_CORRECTION_DEG)
const MODEL_HEADING_DEG = -0.8;

const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LNG = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

function readEnvKey(name) {
  const env = fs.readFileSync(path.join(ROOT, '.env'), 'utf8');
  const m = env.match(new RegExp(`^${name}=(.+)$`, 'm'));
  if (!m) throw new Error(`Falta ${name} en .env`);
  return m[1].trim().replace(/^["']|["']$/g, '');
}

/** lat/lng -> coordenadas locales del modelo (x Este, z Sur), deshaciendo el giro del GLB */
function toLocal(lat, lng) {
  const east = (lng - ORIGIN.lng) * M_PER_DEG_LNG;
  const north = (lat - ORIGIN.lat) * M_PER_DEG_LAT;
  const h = (-MODEL_HEADING_DEG * Math.PI) / 180;
  const e = east * Math.cos(h) + north * Math.sin(h);
  const n = -east * Math.sin(h) + north * Math.cos(h);
  return [Math.round(e * 10) / 10, Math.round(-n * 10) / 10];
}

/**
 * Corrección de OSM respecto a los mosaicos fotorrealistas de Google en este sector: la
 * Av. Antonio José Istúriz está trazada ~9 m al norte de su posición real (atravesaba el lote).
 * Se desplazan calles y edificios de OSM perpendicularmente a esa vía (rumbo ~-13°).
 */
const OSM_ALIGN = { east: 2.0, south: 8.8 };
function toLocalOsm(lat, lng) {
  const [x, z] = toLocal(lat, lng);
  return [Math.round((x + OSM_ALIGN.east) * 10) / 10, Math.round((z + OSM_ALIGN.south) * 10) / 10];
}

/** coordenadas locales -> lat/lng (inversa de toLocal) */
function toGeo(x, z) {
  const h = (MODEL_HEADING_DEG * Math.PI) / 180;
  const e0 = x;
  const n0 = -z;
  const east = e0 * Math.cos(h) + n0 * Math.sin(h);
  const north = -e0 * Math.sin(h) + n0 * Math.cos(h);
  return { lat: ORIGIN.lat + north / M_PER_DEG_LAT, lng: ORIGIN.lng + east / M_PER_DEG_LNG };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function elevations(points, key) {
  const out = [];
  const CHUNK = 256;
  for (let i = 0; i < points.length; i += CHUNK) {
    const chunk = points.slice(i, i + CHUNK);
    const locations = chunk.map((p) => `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`).join('|');
    const url = `https://maps.googleapis.com/maps/api/elevation/json?locations=${encodeURIComponent(locations)}&key=${key}`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.status !== 'OK') throw new Error(`Elevation API: ${data.status} ${data.error_message || ''}`);
    out.push(...data.results.map((r) => r.elevation));
    await sleep(120);
  }
  return out;
}

async function grid(name, x0, x1, z0, z1, step, key) {
  const xs = [];
  const zs = [];
  for (let x = x0; x <= x1 + 1e-6; x += step) xs.push(x);
  for (let z = z0; z <= z1 + 1e-6; z += step) zs.push(z);
  const pts = [];
  for (const z of zs) for (const x of xs) pts.push(toGeo(x, z));
  console.log(`[contexto] ${name}: ${xs.length}×${zs.length} = ${pts.length} puntos`);
  const h = await elevations(pts, key);
  return { x0, z0, step, nx: xs.length, nz: zs.length, heights: h.map((v) => Math.round(v * 10) / 10) };
}

async function overpass(radiusM) {
  const dLat = radiusM / M_PER_DEG_LAT;
  const dLng = radiusM / M_PER_DEG_LNG;
  const bbox = [ORIGIN.lat - dLat, ORIGIN.lng - dLng, ORIGIN.lat + dLat, ORIGIN.lng + dLng]
    .map((v) => v.toFixed(6))
    .join(',');
  const query = `[out:json][timeout:90];(way["building"](${bbox});way["highway"](${bbox}););out tags geom;`;
  // Overpass público suele saturarse (502/504): reintentos con espera creciente y espejos
  const mirrors = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  let lastErr;
  for (let attempt = 0; attempt < 6; attempt++) {
    const url = mirrors[attempt % mirrors.length];
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'caroni-context-builder/1.0' },
        body: `data=${encodeURIComponent(query)}`,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()).elements || [];
    } catch (e) {
      lastErr = e;
      console.log(`[contexto] Overpass ${new URL(url).host}: ${e.message}; reintento`);
      await sleep(4000 * (attempt + 1));
    }
  }
  throw new Error(`Overpass no disponible: ${lastErr?.message}`);
}

function levelsToHeight(tags) {
  const h = parseFloat(tags.height);
  if (Number.isFinite(h) && h > 0) return { height: h, estimated: false };
  const lv = parseFloat(tags['building:levels']);
  if (Number.isFinite(lv) && lv > 0) return { height: lv * 3.2 + 0.8, estimated: false };
  return { height: null, estimated: true };
}

const ROAD_WIDTH = {
  motorway: 14, trunk: 14, primary: 12, secondary: 10, tertiary: 9,
  residential: 7, unclassified: 7, living_street: 6, service: 4.5,
  footway: 2, path: 1.6, steps: 2, pedestrian: 5,
};

async function main() {
  const key = readEnvKey('VITE_GOOGLE_MAPS_API_KEY');
  // OSM primero: si falla, no se gastan consultas de elevación
  const elements = await overpass(360);

  const site = await elevations([ORIGIN], key);
  const siteElevation = Math.round(site[0] * 10) / 10;
  console.log(`[contexto] cota del sitio: ${siteElevation} m s.n.m.`);

  const near = await grid('topografía cercana', -350, 350, -350, 350, 20, key);
  const avila = await grid('El Ávila', -6000, 6000, -7000, -400, 250, key);

  const buildings = [];
  const roads = [];
  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry) continue;
    const pts = el.geometry.map((g) => toLocalOsm(g.lat, g.lon));
    const tags = el.tags || {};
    if (tags.building) {
      if (pts.length < 4) continue;
      const { height, estimated } = levelsToHeight(tags);
      buildings.push({ id: el.id, footprint: pts.slice(0, -1), height, estimated });
    } else if (tags.highway && ROAD_WIDTH[tags.highway] !== undefined) {
      roads.push({ id: el.id, kind: tags.highway, name: tags.name || null, width: ROAD_WIDTH[tags.highway], path: pts });
    }
  }
  console.log(`[contexto] OSM: ${buildings.length} edificios, ${roads.length} vías`);

  const out = {
    meta: {
      generatedAt: new Date().toISOString(),
      origin: ORIGIN,
      // Sólo con origen confirmado el Estudio dibuja las calles reales (si no, cruzarían el edificio)
      originConfirmed: ORIGIN_CONFIRMED,
      osmAlignMeters: OSM_ALIGN,
      modelHeadingDeg: MODEL_HEADING_DEG,
      axes: 'x = Este, z = Sur (metros, coordenadas del GLB)',
      siteElevationMsl: siteElevation,
      sources: [
        'Topografía: Google Elevation API',
        'Edificios y vías: © OpenStreetMap contributors (ODbL)',
      ],
    },
    terrain: { ...near, heights: near.heights.map((h) => Math.round((h - siteElevation) * 10) / 10) },
    avila: { ...avila, heights: avila.heights.map((h) => Math.round((h - siteElevation) * 10) / 10) },
    buildings,
    roads,
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`[contexto] guardado ${path.relative(ROOT, OUT)} (${(fs.statSync(OUT).size / 1024).toFixed(0)} KB)`);
}

main().catch((e) => {
  console.error('[contexto] error:', e.message);
  process.exit(1);
});
