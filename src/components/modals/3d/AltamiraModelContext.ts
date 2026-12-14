/**
 * Residencias Caroní — contexto "maqueta de autor" construido con datos reales.
 *
 * Lenguaje de maqueta física de concurso: el entorno es deliberadamente abstracto y monocromo para
 * que el edificio sea lo único con materiales reales.
 * - Topografía real (Google Elevation API, 680 × 680 m) cortada en capas de 2 m, como cartón
 *   cortado a láser: cada cota es una lámina plana y el canto de cada capa se ve en tono kraft.
 *   El zócalo termina en un corte recto con canto de nogal y se apoya sobre una mesa oscura.
 * - Calles reales de OpenStreetMap (© OpenStreetMap contributors, ODbL) grabadas sobre las láminas
 *   (una textura de máscara dibujada en un canvas), con la acera de la plataforma del edificio.
 * - Edificios vecinos de OpenStreetMap como volúmenes blancos mate, sin fachada.
 * - Arbolado abstracto: esferas sobre tallos finos (copa ancha, copa alta y palmas), instanciado.
 * - El Ávila real a su distancia y altura verdaderas (12 × 7 km), con láminas de 40 m dibujadas en
 *   el shader y bruma atmosférica propia (la niebla de la escena lo borraría a varios kilómetros).
 *
 * Los datos se generan con scripts/context/fetch-altamira-context.mjs (src/data/altamira-context.json).
 */
import * as THREE from './three';
import type { SolarTimeMode } from './ArchitecturalScene';
import contextData from '../../../data/altamira-context.json';
import { STUDIO_SKY } from './studioSky';

export interface AltamiraContextController {
  rootGroup: THREE.Group;
  updateContextSolarMode: (mode: SolarTimeMode, deltaFactor?: number, cameraPosition?: THREE.Vector3) => void;
  getAvilaFurthestPointDistance: (cameraPosition: THREE.Vector3) => number;
  avilaMesh: THREE.Mesh;
  updateCameraPosition: (cameraPos: THREE.Vector3) => void;
}

interface HeightGrid {
  x0: number;
  z0: number;
  step: number;
  nx: number;
  nz: number;
  heights: number[];
}
interface OsmBuilding {
  footprint: number[][];
  height: number | null;
  estimated: boolean;
}
interface OsmRoad {
  kind: string;
  name: string | null;
  width: number;
  path: number[][];
}

const DATA = contextData as unknown as {
  meta: { originConfirmed?: boolean };
  terrain: HeightGrid;
  avila: HeightGrid;
  buildings: OsmBuilding[];
  roads: OsmRoad[];
};

// Plataforma nivelada del edificio (huella 52.5 × 46.2 m) y transición al terreno natural
const PAD_HALF_X = 27.6;
const PAD_HALF_Z = 24.4;
const PAD_TRANSITION = 7.5;
// Zócalo de la maqueta
const PLINTH_HALF = 340;
const TERRACE_M = 2; // espesor de cada lámina
const TERRACE_CELL = 4; // resolución de la malla que se corta en láminas
const PLINTH_BASE_BELOW = 6; // canto de nogal bajo la lámina más baja
const AVILA_TERRACE_M = 40;

const PALETTE = {
  // Albedos calibrados al rig de luz del edificio con AgX (los valores de papel se queman a blanco)
  terraceTop: 0xa69d88,
  terraceEdge: 0x7c6d57,
  plinthSide: 0x5b4a39,
  table: 0x4a4036,
  road: 0x86807a,
  roadEdge: 0x645b4e,
  paving: 0xd3ccbc,
  neighbor: 0xd3cdc0,
  canopy: 0x7d8c6a,
  palm: 0x8a9777,
  trunk: 0x7d705c,
  avilaBase: 0xa79c86,
  avilaRidge: 0xb9b09c,
};
// Bruma del Ávila = horizonte del cielo del estudio (misma fuente: sin costuras)
const SKY_BY_MODE: Record<SolarTimeMode, number> = {
  morning: STUDIO_SKY.morning.horizon,
  golden: STUDIO_SKY.golden.horizon,
  night: STUDIO_SKY.night.horizon,
};
const SUN_BY_MODE: Record<SolarTimeMode, { dir: [number, number, number]; color: number; ambient: number }> = {
  morning: { dir: [34, 48, 38], color: 0xfffdf8, ambient: 0x5d6470 },
  golden: { dir: [-48, 16.5, 34], color: 0xff9a4a, ambient: 0x3d2a22 },
  night: { dir: [18, 42, -28], color: 0x34466b, ambient: 0x0a0d16 },
};

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

function sampleGrid(g: HeightGrid, x: number, z: number): number {
  const fx = Math.max(0, Math.min(g.nx - 1.0001, (x - g.x0) / g.step));
  const fz = Math.max(0, Math.min(g.nz - 1.0001, (z - g.z0) / g.step));
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const h = (i: number, j: number) => g.heights[j * g.nx + i];
  const a = h(ix, iz) * (1 - tx) + h(ix + 1, iz) * tx;
  const b = h(ix, iz + 1) * (1 - tx) + h(ix + 1, iz + 1) * tx;
  return a * (1 - tz) + b * tz;
}

/** Cota real del terreno (m respecto al sitio), con la plataforma del edificio nivelada en Y = 0. */
export function sampleSiteElevation(x: number, z: number): number {
  const natural = sampleGrid(DATA.terrain, x, z);
  const dx = Math.max(0, Math.abs(x) - PAD_HALF_X);
  const dz = Math.max(0, Math.abs(z) - PAD_HALF_Z);
  return natural * smoothstep(0, PAD_TRANSITION, Math.hypot(dx, dz));
}

/** Cota de la lámina de maqueta sobre la que se apoya un punto. */
function terraceElevation(x: number, z: number): number {
  return Math.floor(sampleSiteElevation(x, z) / TERRACE_M) * TERRACE_M;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pointInPolygon(x: number, z: number, poly: number[][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function distToSegment(px: number, pz: number, a: number[], b: number[]): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2));
  return Math.hypot(px - (a[0] + t * dx), pz - (a[1] + t * dz));
}

function insidePad(x: number, z: number, margin: number): boolean {
  return Math.abs(x) < PAD_HALF_X + margin && Math.abs(z) < PAD_HALF_Z + margin;
}

// ─── Corte en láminas ──────────────────────────────────────────────────────────────────────────
// La superficie se triangula en una malla regular; dentro de cada triángulo la cota es lineal, así
// que cada lámina es el triángulo recortado entre dos cotas (Sutherland–Hodgman sobre un escalar) y
// el canto es el segmento de la curva de nivel, extruido una lámina hacia abajo.

type TerraceVertex = [x: number, z: number, h: number];

interface MeshBuffers {
  pos: number[];
  nrm: number[];
}

const newBuffers = (): MeshBuffers => ({ pos: [], nrm: [] });

/** Punto de la curva de nivel sobre una arista; simétrico para que triángulos vecinos no dejen rendijas. */
function crossAt(p: TerraceVertex, q: TerraceVertex, t: number): TerraceVertex {
  const [a, b] = p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]) ? [p, q] : [q, p];
  const s = (t - a[2]) / (b[2] - a[2]);
  return [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, t];
}

function clipPolygon(poly: TerraceVertex[], t: number, keepAbove: boolean): TerraceVertex[] {
  const out: TerraceVertex[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const inP = keepAbove ? p[2] >= t : p[2] <= t;
    const inQ = keepAbove ? q[2] >= t : q[2] <= t;
    if (inP) out.push(p);
    if (inP !== inQ) out.push(crossAt(p, q, t));
  }
  return out;
}

function pushTop(buf: MeshBuffers, poly: TerraceVertex[], y: number): void {
  for (let i = 1; i < poly.length - 1; i++) {
    for (const v of [poly[0], poly[i], poly[i + 1]]) {
      buf.pos.push(v[0], y, v[1]);
      buf.nrm.push(0, 1, 0);
    }
  }
}

/** Cara vertical de p a q entre yTop e yBottom, orientada hacia (nx, nz). */
function pushWall(
  buf: MeshBuffers,
  p: [number, number],
  q: [number, number],
  yTop: number,
  yBottom: number,
  nx: number,
  nz: number
): void {
  const bx = q[0] - p[0];
  const bz = q[1] - p[1];
  // Normal de (pTop, pBottom, qTop) ∝ (-bz, 0, bx): si no mira hacia n, se invierte el sentido
  if (-bz * nx + bx * nz < 0) [p, q] = [q, p];
  const quad: Array<[number, number, number]> = [
    [p[0], yTop, p[1]],
    [p[0], yBottom, p[1]],
    [q[0], yTop, q[1]],
    [q[0], yTop, q[1]],
    [p[0], yBottom, p[1]],
    [q[0], yBottom, q[1]],
  ];
  for (const v of quad) {
    buf.pos.push(v[0], v[1], v[2]);
    buf.nrm.push(nx, 0, nz);
  }
}

function terraceTriangle(tri: TerraceVertex[], step: number, tops: MeshBuffers, walls: MeshBuffers): void {
  const hs = tri.map((v) => v[2]);
  const k0 = Math.floor(Math.min(...hs) / step);
  const k1 = Math.floor(Math.max(...hs) / step);
  if (k0 === k1) {
    pushTop(tops, tri, k0 * step);
    return;
  }
  // Gradiente de la cota en el triángulo: el canto mira cuesta abajo
  const [p0, p1, p2] = tri;
  const dx1 = p1[0] - p0[0];
  const dz1 = p1[1] - p0[1];
  const dh1 = p1[2] - p0[2];
  const dx2 = p2[0] - p0[0];
  const dz2 = p2[1] - p0[1];
  const dh2 = p2[2] - p0[2];
  const det = dx1 * dz2 - dx2 * dz1 || 1e-9;
  const gx = (dh1 * dz2 - dh2 * dz1) / det;
  const gz = (dx1 * dh2 - dx2 * dh1) / det;
  const gl = Math.hypot(gx, gz) || 1;
  for (let k = k0; k <= k1; k++) {
    let poly = tri;
    if (k > k0) poly = clipPolygon(poly, k * step, true);
    if (k < k1) poly = clipPolygon(poly, (k + 1) * step, false);
    if (poly.length >= 3) pushTop(tops, poly, k * step);
    if (k > k0) {
      const t = k * step;
      const iso: Array<[number, number]> = [];
      for (let e = 0; e < 3; e++) {
        const a = tri[e];
        const b = tri[(e + 1) % 3];
        if (a[2] >= t !== b[2] >= t) {
          const c = crossAt(a, b, t);
          iso.push([c[0], c[1]]);
        }
      }
      if (iso.length === 2) pushWall(walls, iso[0], iso[1], t, t - step, -gx / gl, -gz / gl);
    }
  }
}

/** Corta en láminas la superficie `sample` sobre el rectángulo [x0, x1] × [z0, z1]. */
function buildTerraces(
  sample: (x: number, z: number) => number,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  cell: number,
  step: number,
  tops: MeshBuffers,
  walls: MeshBuffers
): { heights: Float32Array; nx: number; nz: number; dx: number; dz: number } {
  const nx = Math.round((x1 - x0) / cell) + 1;
  const nz = Math.round((z1 - z0) / cell) + 1;
  const dx = (x1 - x0) / (nx - 1);
  const dz = (z1 - z0) / (nz - 1);
  const heights = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) heights[j * nx + i] = sample(x0 + i * dx, z0 + j * dz);
  }
  const v = (i: number, j: number): TerraceVertex => [x0 + i * dx, z0 + j * dz, heights[j * nx + i]];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = v(i, j);
      const b = v(i + 1, j);
      const c = v(i, j + 1);
      const d = v(i + 1, j + 1);
      // Orden (a, c, b): normal hacia +Y
      terraceTriangle([a, c, b], step, tops, walls);
      terraceTriangle([b, c, d], step, tops, walls);
    }
  }
  return { heights, nx, nz, dx, dz };
}

function toGeometry(buf: MeshBuffers): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(buf.pos), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(buf.nrm), 3));
  return geo;
}

/**
 * Máscara de calles y acera dibujada una vez en un canvas que cubre el zócalo:
 * R = calzada, G = canto grabado de la calle, B = acera de la plataforma del edificio.
 */
function buildGroundMask(roads: OsmRoad[]): THREE.Texture {
  const size = 2048;
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext('2d') ?? null;
  if (!canvas || !ctx) {
    const empty = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    empty.needsUpdate = true;
    return empty;
  }
  canvas.width = size;
  canvas.height = size;
  const ppm = size / (PLINTH_HALF * 2);
  const px = (m: number) => (m + PLINTH_HALF) * ppm;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgb(0,0,255)';
  const pave = 3;
  ctx.fillRect(px(-PAD_HALF_X - pave), px(-PAD_HALF_Z - pave), (PAD_HALF_X + pave) * 2 * ppm, (PAD_HALF_Z + pave) * 2 * ppm);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const strokeAll = (extra: number, style: string) => {
    ctx.strokeStyle = style;
    for (const r of roads) {
      ctx.lineWidth = (r.width + extra) * ppm;
      ctx.beginPath();
      r.path.forEach(([x, z], i) => (i === 0 ? ctx.moveTo(px(x), px(z)) : ctx.lineTo(px(x), px(z))));
      ctx.stroke();
    }
  };
  strokeAll(0.9, 'rgb(0,255,0)');
  strokeAll(0, 'rgb(255,0,0)');
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false; // v = 0 en la fila superior del canvas = z mínimo
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function addTerraceTopShader(mat: THREE.MeshStandardMaterial, mask: THREE.Texture): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uMask = { value: mask };
    shader.uniforms.uRoad = { value: new THREE.Color(PALETTE.road) };
    shader.uniforms.uRoadEdge = { value: new THREE.Color(PALETTE.roadEdge) };
    shader.uniforms.uPaving = { value: new THREE.Color(PALETTE.paving) };
    shader.uniforms.uHalf = { value: PLINTH_HALF };
    shader.uniforms.uStep = { value: TERRACE_M };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTerrPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vTerrPos;
        uniform sampler2D uMask;
        uniform vec3 uRoad;
        uniform vec3 uRoadEdge;
        uniform vec3 uPaving;
        uniform float uHalf;
        uniform float uStep;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // Láminas alternas apenas distintas: el relieve se lee también en planta
          float lvl = floor(vTerrPos.y / uStep + 0.5);
          diffuseColor.rgb *= 1.0 + (mod(lvl, 2.0) - 0.5) * 0.05;
          vec3 m = texture2D(uMask, (vTerrPos.xz + uHalf) / (2.0 * uHalf)).rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, uPaving, m.b);
          diffuseColor.rgb = mix(diffuseColor.rgb, uRoadEdge, m.g * 0.85);
          diffuseColor.rgb = mix(diffuseColor.rgb, uRoad, m.r);
        }`
      );
  };
}

/** Zócalo en láminas con corte recto de nogal. Devuelve la cota de la base (donde apoya la mesa). */
function buildPlinth(group: THREE.Group, roads: OsmRoad[]): number {
  const tops = newBuffers();
  const walls = newBuffers();
  const { heights, nx, nz, dx, dz } = buildTerraces(
    sampleSiteElevation,
    -PLINTH_HALF,
    -PLINTH_HALF,
    PLINTH_HALF,
    PLINTH_HALF,
    TERRACE_CELL,
    TERRACE_M,
    tops,
    walls
  );
  let minH = Infinity;
  for (const h of heights) minH = Math.min(minH, h);
  const baseY = Math.floor(minH / TERRACE_M) * TERRACE_M - PLINTH_BASE_BELOW;

  // Canto exterior: a lo largo de cada borde la cota es lineal entre nodos; se parte en cada curva
  // de nivel para que el perfil del corte muestre las láminas escalonadas.
  const sides = newBuffers();
  const borders: Array<{ pts: Array<[number, number, number]>; n: [number, number] }> = [
    { pts: [], n: [0, -1] },
    { pts: [], n: [0, 1] },
    { pts: [], n: [-1, 0] },
    { pts: [], n: [1, 0] },
  ];
  for (let i = 0; i < nx; i++) {
    borders[0].pts.push([-PLINTH_HALF + i * dx, -PLINTH_HALF, heights[i]]);
    borders[1].pts.push([-PLINTH_HALF + i * dx, PLINTH_HALF, heights[(nz - 1) * nx + i]]);
  }
  for (let j = 0; j < nz; j++) {
    borders[2].pts.push([-PLINTH_HALF, -PLINTH_HALF + j * dz, heights[j * nx]]);
    borders[3].pts.push([PLINTH_HALF, -PLINTH_HALF + j * dz, heights[j * nx + nx - 1]]);
  }
  for (const { pts, n } of borders) {
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, az, ah] = pts[s];
      const [bx, bz, bh] = pts[s + 1];
      const cuts = [0, 1];
      const lo = Math.min(ah, bh);
      const hi = Math.max(ah, bh);
      for (let k = Math.floor(lo / TERRACE_M) + 1; k * TERRACE_M <= hi; k++) {
        if (bh !== ah) cuts.push((k * TERRACE_M - ah) / (bh - ah));
      }
      cuts.sort((a, b) => a - b);
      for (let c = 0; c < cuts.length - 1; c++) {
        const t0 = cuts[c];
        const t1 = cuts[c + 1];
        if (t1 - t0 < 1e-6) continue;
        const hMid = ah + (bh - ah) * ((t0 + t1) / 2);
        const yTop = Math.floor(hMid / TERRACE_M) * TERRACE_M;
        pushWall(
          sides,
          [ax + (bx - ax) * t0, az + (bz - az) * t0],
          [ax + (bx - ax) * t1, az + (bz - az) * t1],
          yTop,
          baseY,
          n[0],
          n[1]
        );
      }
    }
  }

  const topMat = new THREE.MeshStandardMaterial({ color: PALETTE.terraceTop, roughness: 0.93, metalness: 0, envMapIntensity: 0.3 });
  addTerraceTopShader(topMat, buildGroundMask(roads));
  const topMesh = new THREE.Mesh(toGeometry(tops), topMat);
  topMesh.name = 'MaquetaLaminas';
  const wallMesh = new THREE.Mesh(
    toGeometry(walls),
    new THREE.MeshStandardMaterial({ color: PALETTE.terraceEdge, roughness: 0.95, metalness: 0, envMapIntensity: 0.3 })
  );
  wallMesh.name = 'MaquetaCantosLaminas';
  const sideMesh = new THREE.Mesh(
    toGeometry(sides),
    new THREE.MeshStandardMaterial({ color: PALETTE.plinthSide, roughness: 0.7, metalness: 0, envMapIntensity: 0.4 })
  );
  sideMesh.name = 'MaquetaCantoZocalo';
  for (const mesh of [topMesh, wallMesh, sideMesh]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return baseY;
}

/** Mesa sobre la que apoya la maqueta; la niebla de la escena la funde con el horizonte. */
function buildTable(group: THREE.Group, y: number): void {
  // Sin iluminación (cubre media pantalla y el costo es de relleno de píxeles), y dibujada después
  // del zócalo para que la prueba de profundidad descarte lo que la maqueta ya tapa.
  const table = new THREE.Mesh(new THREE.CircleGeometry(9000, 96), new THREE.MeshBasicMaterial({ color: PALETTE.table }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = y - 0.02;
  table.renderOrder = 1;
  table.name = 'MaquetaMesa';
  group.add(table);
}

/** Vecinos de OpenStreetMap como volúmenes blancos mate (sin ventanas: maqueta, no render). */
function buildNeighbors(group: THREE.Group, buildings: OsmBuilding[]): void {
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.neighbor, roughness: 0.9, metalness: 0, envMapIntensity: 0.3 });
  for (const b of buildings) {
    if (b.footprint.length < 3) continue;
    const inPlinth = b.footprint.every(([x, z]) => Math.abs(x) < PLINTH_HALF - 1 && Math.abs(z) < PLINTH_HALF - 1);
    if (!inPlinth || b.footprint.some(([x, z]) => insidePad(x, z, 2))) continue;
    const ground = Math.min(...b.footprint.map(([x, z]) => terraceElevation(x, z))) - TERRACE_M;
    const height = (b.height ?? 9) + TERRACE_M;
    const shape = new THREE.Shape(b.footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, ground, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'MaquetaVecino';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// ─── Arbolado de maqueta ───────────────────────────────────────────────────────────────────────
// Esferas mate sobre tallos finos, como los árboles de una maqueta de concurso: copa ancha (samán),
// copa alta (jabillo) y palma (chaguaramo, copa pequeña sobre un tallo alto). Una InstancedMesh por
// forma y una para todos los tallos.

type TreeSpot = { x: number; z: number; kind: 'broad' | 'tall' | 'palm' };

function buildTrees(group: THREE.Group, roads: OsmRoad[], buildings: OsmBuilding[]): void {
  const rand = mulberry32(20261124);
  const COUNT = 380;
  const roadSegs: Array<[number[], number[], number]> = [];
  for (const r of roads) for (let i = 0; i < r.path.length - 1; i++) roadSegs.push([r.path[i], r.path[i + 1], r.width / 2 + 2.5]);
  const spots: TreeSpot[] = [];
  for (let tries = 0; tries < COUNT * 12 && spots.length < COUNT; tries++) {
    const x = (rand() * 2 - 1) * (PLINTH_HALF - 8);
    const z = (rand() * 2 - 1) * (PLINTH_HALF - 8);
    // Respiro alrededor del edificio: ningún árbol tapa la fachada desde las cámaras del estudio
    if (insidePad(x, z, 16)) continue;
    if (roadSegs.some(([a, b, w]) => distToSegment(x, z, a, b) < w)) continue;
    if (buildings.some((bd) => pointInPolygon(x, z, bd.footprint))) continue;
    // Arboledas: un campo suave decide dónde se agrupan los árboles (no un reparto uniforme)
    const grove = 0.5 + 0.5 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) * Math.cos((x - z) * 0.009);
    if (rand() > grove * grove * 1.6) continue;
    const pick = rand();
    spots.push({ x, z, kind: pick < 0.18 ? 'palm' : pick < 0.45 ? 'tall' : 'broad' });
  }

  const sphere = new THREE.SphereGeometry(1, 18, 12);
  const stemGeo = new THREE.CylinderGeometry(1, 1, 1, 6);
  stemGeo.translate(0, 0.5, 0);
  const canopyMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, envMapIntensity: 0.3 });
  const broads = spots.filter((s) => s.kind === 'broad');
  const talls = spots.filter((s) => s.kind === 'tall');
  const palms = spots.filter((s) => s.kind === 'palm');
  const broadMesh = new THREE.InstancedMesh(sphere, canopyMat(), broads.length);
  const tallMesh = new THREE.InstancedMesh(sphere, canopyMat(), talls.length);
  const palmMesh = new THREE.InstancedMesh(sphere, canopyMat(), palms.length);
  const stems = new THREE.InstancedMesh(
    stemGeo,
    new THREE.MeshStandardMaterial({ color: PALETTE.trunk, roughness: 0.85, metalness: 0 }),
    spots.length
  );

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3();
  const tint = new THREE.Color();
  const canopy = new THREE.Color(PALETTE.canopy);
  const palmCol = new THREE.Color(PALETTE.palm);
  let stemIdx = 0;
  const placeStem = (x: number, y: number, z: number, h: number, r: number) => {
    m.compose(pos.set(x, y, z), q.identity(), scl.set(r, h, r));
    stems.setMatrixAt(stemIdx++, m);
  };

  const place = (
    mesh: THREE.InstancedMesh,
    list: TreeSpot[],
    shape: () => { stemH: number; stemR: number; sx: number; sy: number },
    base: THREE.Color
  ) => {
    list.forEach(({ x, z }, i) => {
      const y = terraceElevation(x, z);
      const { stemH, stemR, sx, sy } = shape();
      placeStem(x, y, z, stemH + sy * 0.5, stemR);
      m.compose(pos.set(x, y + stemH + sy * 0.85, z), q.identity(), scl.set(sx, sy, sx));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tint.copy(base).offsetHSL(0, 0, (rand() - 0.5) * 0.06));
    });
  };

  place(
    broadMesh,
    broads,
    () => {
      const r = 3 + rand() * 1.8;
      return { stemH: 2.6 + rand() * 1.2, stemR: 0.14, sx: r, sy: r * 0.82 };
    },
    canopy
  );
  place(
    tallMesh,
    talls,
    () => {
      const r = 2 + rand() * 1;
      return { stemH: 2.2 + rand() * 1, stemR: 0.12, sx: r, sy: r * 1.45 };
    },
    canopy
  );
  place(
    palmMesh,
    palms,
    () => {
      const r = 1.7 + rand() * 0.5;
      return { stemH: 10 + rand() * 6, stemR: 0.16, sx: r, sy: r * 0.8 };
    },
    palmCol
  );

  for (const mesh of [broadMesh, tallMesh, palmMesh, stems]) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  broadMesh.name = 'MaquetaArbolesCopaAncha';
  tallMesh.name = 'MaquetaArbolesCopaAlta';
  palmMesh.name = 'MaquetaPalmas';
  stems.name = 'MaquetaTallos';
  group.add(stems, broadMesh, tallMesh, palmMesh);
}

function buildAvila(tableY: number): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform>; bounds: THREE.Box3; peak: THREE.Vector3 } {
  const g = DATA.avila;
  const xMin = g.x0;
  const xMax = g.x0 + (g.nx - 1) * g.step;
  const zFar = g.z0;
  const zNear = g.z0 + (g.nz - 1) * g.step;
  // Los bordes del área descargada bajan hasta la mesa: sin cortes rectos en la silueta y con un
  // respiro de mesa entre el zócalo y las faldas de la montaña.
  const sample = (x: number, z: number) => {
    const edgeFade = smoothstep(xMax, xMax - 1500, Math.abs(x)) * smoothstep(zFar, zFar + 1200, z);
    const nearFade = smoothstep(zNear, zNear - 900, z);
    const real = sampleGrid(g, x, z) * edgeFade;
    return Math.max(tableY, tableY + (real - tableY) * nearFade);
  };
  // Malla continua (cortar 12 × 7 km en láminas cuesta >150 mil triángulos): las láminas se dibujan
  // en el shader como bandas de cota alternas con su canto.
  const sub = 2;
  const nx = (g.nx - 1) * sub + 1;
  const nz = (g.nz - 1) * sub + 1;
  const step = g.step / sub;
  const pos = new Float32Array(nx * nz * 3);
  const bounds = new THREE.Box3();
  const peak = new THREE.Vector3(0, -Infinity, 0);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = xMin + i * step;
      const z = zFar + j * step;
      const y = sample(x, z);
      const k = (j * nx + i) * 3;
      pos[k] = x;
      pos[k + 1] = y;
      pos[k + 2] = z;
      bounds.expandByPoint(new THREE.Vector3(x, y, z));
      // Cumbre del Pico Ávila (Hotel Humboldt): máximo del sector occidental
      if (x > -3600 && x < -1200 && y > peak.y) peak.set(x, y, z);
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      const b = a + 1;
      const c = a + nx;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const uniforms: Record<string, THREE.IUniform> = {
    uSunDir: { value: new THREE.Vector3(...SUN_BY_MODE.morning.dir).normalize() },
    uSunColor: { value: new THREE.Color(SUN_BY_MODE.morning.color) },
    uAmbient: { value: new THREE.Color(SUN_BY_MODE.morning.ambient) },
    uHazeColor: { value: new THREE.Color(SKY_BY_MODE.morning) },
    uBaseColor: { value: new THREE.Color(PALETTE.avilaBase) },
    uRidgeColor: { value: new THREE.Color(PALETTE.avilaRidge) },
    uHazeDensity: { value: 1.5e-4 },
    uStep: { value: AVILA_TERRACE_M },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uAmbient;
      uniform vec3 uHazeColor;
      uniform vec3 uBaseColor;
      uniform vec3 uRidgeColor;
      uniform float uHazeDensity;
      uniform float uStep;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 base = mix(uBaseColor, uRidgeColor, smoothstep(700.0, 1600.0, vWorldPos.y));
        // Láminas: bandas de cota alternas y el canto de cada una como línea fina (mismo lenguaje que el zócalo)
        float y = vWorldPos.y / uStep;
        base *= 1.0 + (mod(floor(y), 2.0) - 0.5) * 0.06;
        float edge = 1.0 - min(abs(fract(y - 0.5) - 0.5) / max(fwidth(y), 1e-4), 1.0);
        base *= 1.0 - edge * 0.22;
        float ndl = max(dot(n, normalize(uSunDir)), 0.0);
        vec3 col = base * (uAmbient + uSunColor * ndl);
        // Perspectiva aérea sólo por distancia: las faldas bajan visibles hasta el horizonte
        float dist = length(vWorldPos - cameraPosition);
        float haze = clamp(1.0 - exp(-dist * uHazeDensity), 0.0, 0.94);
        gl_FragColor = vec4(mix(col, uHazeColor, haze), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    fog: false,
    // Con tone mapping, igual que el cielo de fondo y la niebla del terreno: la bruma se funde con el horizonte
    toneMapped: true,
  });
  const mesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(geo, mat);
  mesh.name = 'AvilaReal';
  return { mesh, uniforms, bounds, peak };
}

export function createAltamiraModelContext(): AltamiraContextController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'AltamiraMaquetaContexto';

  const roadsVisible = DATA.meta.originConfirmed === true;
  const roads = roadsVisible ? DATA.roads : [];
  const tableY = buildPlinth(rootGroup, roads);
  buildTable(rootGroup, tableY);
  buildNeighbors(rootGroup, DATA.buildings);
  buildTrees(rootGroup, roads, DATA.buildings);

  const avila = buildAvila(tableY);
  rootGroup.add(avila.mesh);

  // Faro nocturno en la cumbre del Pico Ávila (Hotel Humboldt)
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xffe89a, transparent: true, opacity: 0, fog: false });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(18, 12, 8), beaconMat);
  beacon.position.copy(avila.peak).add(new THREE.Vector3(0, 40, 0));
  rootGroup.add(beacon);

  let currentMode: SolarTimeMode = 'morning';
  const target = {
    sunDir: new THREE.Vector3(),
    sunColor: new THREE.Color(),
    ambient: new THREE.Color(),
    haze: new THREE.Color(),
  };

  const updateContextSolarMode = (mode: SolarTimeMode, deltaFactor = 0.08) => {
    currentMode = mode;
    const s = SUN_BY_MODE[mode];
    target.sunDir.set(...s.dir).normalize();
    target.sunColor.set(s.color);
    target.ambient.set(s.ambient);
    target.haze.set(SKY_BY_MODE[mode]);
    const k = Math.min(1, deltaFactor);
    (avila.uniforms.uSunDir.value as THREE.Vector3).lerp(target.sunDir, k).normalize();
    (avila.uniforms.uSunColor.value as THREE.Color).lerp(target.sunColor, k);
    (avila.uniforms.uAmbient.value as THREE.Color).lerp(target.ambient, k);
    (avila.uniforms.uHazeColor.value as THREE.Color).lerp(target.haze, k);
    // El faro sólo late al atardecer y de noche
    const wantsBeacon = currentMode !== 'morning';
    const pulse = 0.55 + 0.45 * Math.sin(performance.now() * 0.004);
    beaconMat.opacity += ((wantsBeacon ? pulse : 0) - beaconMat.opacity) * Math.max(k, 0.2);
    beacon.visible = beaconMat.opacity > 0.02;
  };

  const corners = [
    new THREE.Vector3(avila.bounds.min.x, avila.bounds.max.y, avila.bounds.min.z),
    new THREE.Vector3(avila.bounds.max.x, avila.bounds.max.y, avila.bounds.min.z),
    new THREE.Vector3(avila.bounds.min.x, avila.bounds.max.y, avila.bounds.max.z),
    new THREE.Vector3(avila.bounds.max.x, avila.bounds.max.y, avila.bounds.max.z),
  ];

  return {
    rootGroup,
    updateContextSolarMode,
    getAvilaFurthestPointDistance: (cameraPosition: THREE.Vector3) =>
      Math.max(...corners.map((c) => c.distanceTo(cameraPosition))),
    avilaMesh: avila.mesh,
    updateCameraPosition: () => {
      /* la bruma usa cameraPosition del shader; no requiere estado */
    },
  };
}
