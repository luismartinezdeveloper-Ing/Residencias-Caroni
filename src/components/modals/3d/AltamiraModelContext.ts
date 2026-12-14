/**
 * Residencias Caroní — contexto "maqueta de autor" construido con datos reales.
 *
 * - Zócalo topográfico real (Google Elevation API, 700 × 700 m) cortado como una maqueta física,
 *   en crema mate con curvas de nivel cada 2 m (maestras cada 10 m).
 * - El Ávila real a su distancia y altura verdaderas (12 × 7 km) con bruma atmosférica propia:
 *   la niebla exponencial de la escena lo borraría a varios kilómetros.
 * - Calles reales y huellas de edificios de OpenStreetMap (© OpenStreetMap contributors, ODbL).
 *   Las calles sólo se dibujan cuando el origen del lote está confirmado (meta.originConfirmed).
 * - Arbolado abstracto en una sola llamada de dibujo, con semilla fija.
 *
 * Los datos se generan con scripts/context/fetch-altamira-context.mjs (src/data/altamira-context.json).
 * El edificio es lo único con color: el contexto acompaña, no compite.
 */
import * as THREE from './three';
import type { SolarTimeMode } from './ArchitecturalScene';
import contextData from '../../../data/altamira-context.json';
import { STUDIO_SKY } from './studioSky';

export interface AltamiraContextController {
  rootGroup: THREE.Group;
  updateContextSolarMode: (mode: SolarTimeMode, deltaFactor?: number, cameraPosition?: THREE.Vector3) => void;
  setAvilaDebugMode: (enabled: boolean) => void;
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
const PLINTH_STEP = 5; // las curvas salen del shader: la malla no necesita más densidad
const PLINTH_DEPTH_BELOW_MIN = 8;
// Curvas de nivel (desfasadas 1 m para que la plataforma Y=0 no quede sobre una línea)
const CONTOUR_MINOR_M = 2;
const CONTOUR_MAJOR_M = 10;

const PALETTE = {
  // Albedos de maqueta calibrados al rig de luz del edificio (sol 2.15 + cielo + IBL): con valores
  // de papel (≈0xe9e3d5) el contexto se quemaba a blanco; así se lee crema cartón con AgX.
  terrain: 0xa99a7c,
  plinthSide: 0x938469,
  road: 0x9d9076,
  neighbor: 0xcfc7b6,
  // Arbolado de maqueta: salvia apagada y uniforme (acompaña, no compite con el edificio)
  canopy: 0x7f8a70,
  trunk: 0x8a8070,
  contour: 0x8c7452,
  avilaBase: 0x6f8460,
  avilaRidge: 0x8f9a86,
  avilaContour: 0x5f6a55,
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

/** Curvas de nivel en el material del terreno (espacio objeto: no se mueven en el despiece). */
function addContourLines(mat: THREE.MeshStandardMaterial): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uContourColor = { value: new THREE.Color(PALETTE.contour) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vCaroniY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCaroniY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vCaroniY;\nuniform vec3 uContourColor;')
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float yMinor = (vCaroniY - 1.0) / ${CONTOUR_MINOR_M.toFixed(1)};
          float yMajor = (vCaroniY - 1.0) / ${CONTOUR_MAJOR_M.toFixed(1)};
          float lMinor = 1.0 - min(abs(fract(yMinor - 0.5) - 0.5) / max(fwidth(yMinor), 1e-4), 1.0);
          float lMajor = 1.0 - min(abs(fract(yMajor - 0.5) - 0.5) / max(fwidth(yMajor) * 1.4, 1e-4), 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uContourColor, max(lMinor * 0.38, lMajor * 0.7));
        }`
      );
  };
}

function buildPlinth(group: THREE.Group): number {
  const n = Math.round((PLINTH_HALF * 2) / PLINTH_STEP) + 1;
  const pos = new Float32Array(n * n * 3);
  let minY = Infinity;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -PLINTH_HALF + i * PLINTH_STEP;
      const z = -PLINTH_HALF + j * PLINTH_STEP;
      const y = sampleSiteElevation(x, z);
      minY = Math.min(minY, y);
      const k = (j * n + i) * 3;
      pos[k] = x;
      pos[k + 1] = y;
      pos[k + 2] = z;
    }
  }
  const idx: number[] = [];
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // IBL atenuado en todo el contexto: el reflejo del cielo aplanaba el relieve y las curvas
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.terrain, roughness: 0.96, metalness: 0, envMapIntensity: 0.35 });
  addContourLines(mat);
  const top = new THREE.Mesh(geo, mat);
  top.name = 'MaquetaTerreno';
  top.receiveShadow = true;
  group.add(top);

  // Cantos cortados del zócalo: la sección del terreno queda a la vista, como en una maqueta física
  const baseY = minY - PLINTH_DEPTH_BELOW_MIN;
  const side: number[] = [];
  const sideIdx: number[] = [];
  const edges: Array<(t: number) => [number, number]> = [
    (t) => [-PLINTH_HALF + t, -PLINTH_HALF],
    (t) => [PLINTH_HALF, -PLINTH_HALF + t],
    (t) => [PLINTH_HALF - t, PLINTH_HALF],
    (t) => [-PLINTH_HALF, PLINTH_HALF - t],
  ];
  for (const edge of edges) {
    const start = side.length / 3;
    for (let s = 0; s < n; s++) {
      const [x, z] = edge(s * PLINTH_STEP);
      side.push(x, sampleSiteElevation(x, z), z, x, baseY, z);
    }
    for (let s = 0; s < n - 1; s++) {
      const a = start + s * 2;
      sideIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(side), 3));
  sideGeo.setIndex(sideIdx);
  sideGeo.computeVertexNormals();
  const sideMesh = new THREE.Mesh(
    sideGeo,
    new THREE.MeshStandardMaterial({ color: PALETTE.plinthSide, roughness: 0.98, side: THREE.DoubleSide, envMapIntensity: 0.35 })
  );
  sideMesh.name = 'MaquetaCantos';
  group.add(sideMesh);
  return baseY;
}

/** Mesa de presentación bajo el zócalo: la niebla de la escena la funde con el horizonte. */
function buildTable(group: THREE.Group, y: number): void {
  // Fondo uniforme que la niebla disuelve: sin iluminación (cubre media pantalla y el costo es de
  // relleno de píxeles), y dibujado después del zócalo para que la prueba de profundidad descarte
  // lo que el terreno ya tapa.
  const table = new THREE.Mesh(
    new THREE.CircleGeometry(9000, 64),
    new THREE.MeshBasicMaterial({ color: PALETTE.plinthSide })
  );
  table.rotation.x = -Math.PI / 2;
  table.position.y = y - 0.05;
  table.renderOrder = 1;
  table.name = 'MaquetaMesa';
  group.add(table);
}

function insidePad(x: number, z: number, margin: number): boolean {
  return Math.abs(x) < PAD_HALF_X + margin && Math.abs(z) < PAD_HALF_Z + margin;
}

function buildRoads(group: THREE.Group, roads: OsmRoad[]): void {
  const pos: number[] = [];
  const idx: number[] = [];
  for (const road of roads) {
    const half = road.width / 2;
    let prevPair: number | null = null;
    for (let s = 0; s < road.path.length - 1; s++) {
      const a = road.path[s];
      const b = road.path[s + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.01) continue;
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      const steps = Math.max(1, Math.ceil(len / 4));
      for (let k = s === 0 ? 0 : 1; k <= steps; k++) {
        const t = k / steps;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t;
        if (Math.abs(x) > PLINTH_HALF || Math.abs(z) > PLINTH_HALF || insidePad(x, z, 1)) {
          prevPair = null;
          continue;
        }
        const base = pos.length / 3;
        for (const sgn of [-1, 1]) {
          const vx = x + nx * half * sgn;
          const vz = z + nz * half * sgn;
          pos.push(vx, sampleSiteElevation(vx, vz) + 0.08, vz);
        }
        if (prevPair !== null) idx.push(prevPair, base, prevPair + 1, prevPair + 1, base, base + 1);
        prevPair = base;
      }
    }
  }
  if (!idx.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      color: PALETTE.road,
      roughness: 0.94,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  mesh.name = 'MaquetaCalles';
  mesh.receiveShadow = true;
  group.add(mesh);
}

function buildNeighbors(group: THREE.Group, buildings: OsmBuilding[]): void {
  const mat = new THREE.MeshStandardMaterial({ color: PALETTE.neighbor, roughness: 0.9, envMapIntensity: 0.35 });
  for (const b of buildings) {
    if (b.footprint.length < 3) continue;
    const inPlinth = b.footprint.every(([x, z]) => Math.abs(x) < PLINTH_HALF && Math.abs(z) < PLINTH_HALF);
    if (!inPlinth || b.footprint.some(([x, z]) => insidePad(x, z, 2))) continue;
    const ground = Math.min(...b.footprint.map(([x, z]) => sampleSiteElevation(x, z))) - 1;
    const height = (b.height ?? 9) + 1;
    const shape = new THREE.Shape(b.footprint.map(([x, z]) => new THREE.Vector2(x, -z)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, ground, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

function buildTrees(group: THREE.Group, roads: OsmRoad[], buildings: OsmBuilding[]): void {
  const rand = mulberry32(20261124);
  const COUNT = 420;
  const roadSegs: Array<[number[], number[], number]> = [];
  for (const r of roads) for (let i = 0; i < r.path.length - 1; i++) roadSegs.push([r.path[i], r.path[i + 1], r.width / 2 + 2.5]);
  const spots: Array<[number, number, number]> = [];
  for (let tries = 0; tries < COUNT * 12 && spots.length < COUNT; tries++) {
    const x = (rand() * 2 - 1) * (PLINTH_HALF - 6);
    const z = (rand() * 2 - 1) * (PLINTH_HALF - 6);
    // Respiro alrededor del edificio: ningún árbol tapa la fachada desde las cámaras del estudio
    if (insidePad(x, z, 16)) continue;
    if (roadSegs.some(([a, b, w]) => distToSegment(x, z, a, b) < w)) continue;
    if (buildings.some((bd) => pointInPolygon(x, z, bd.footprint))) continue;
    // Arboledas: un campo suave decide dónde se agrupan los árboles (no un reparto uniforme)
    const grove = 0.5 + 0.5 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) * Math.cos((x - z) * 0.009);
    if (rand() > grove * grove * 1.6) continue;
    spots.push([x, z, 1.7 + rand() * 1.4]);
  }
  // 80 triángulos por copa: a escala de maqueta no se distingue de 320 y ahorra ~150k triángulos
  const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.16, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const canopies = new THREE.InstancedMesh(
    canopyGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, envMapIntensity: 0.35 }),
    spots.length
  );
  const trunks = new THREE.InstancedMesh(
    trunkGeo,
    new THREE.MeshStandardMaterial({ color: PALETTE.trunk, roughness: 0.9 }),
    spots.length
  );
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const base = new THREE.Color(PALETTE.canopy);
  const tint = new THREE.Color();
  spots.forEach(([x, z, r], i) => {
    const y = sampleSiteElevation(x, z);
    const trunkH = r * 0.9;
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, trunkH, 1));
    trunks.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(x, y + trunkH + r * 0.75, z), q, new THREE.Vector3(r, r * 0.86, r));
    canopies.setMatrixAt(i, m);
    tint.copy(base).offsetHSL(0, (rand() - 0.5) * 0.03, (rand() - 0.5) * 0.04);
    canopies.setColorAt(i, tint);
  });
  canopies.castShadow = true;
  canopies.receiveShadow = true;
  canopies.name = 'MaquetaArboles';
  trunks.name = 'MaquetaTroncos';
  group.add(trunks, canopies);
}

function buildAvila(tableY: number): { mesh: THREE.Mesh; uniforms: Record<string, THREE.IUniform>; bounds: THREE.Box3; peak: THREE.Vector3 } {
  const g = DATA.avila;
  // Doble resolución con interpolación bilineal: silueta más suave sin pedir más datos
  const sub = 2;
  const nx = (g.nx - 1) * sub + 1;
  const nz = (g.nz - 1) * sub + 1;
  const step = g.step / sub;
  // Fila extra al sur: el canto cercano baja hasta la mesa (sin hueco de cielo bajo las faldas)
  const rows = nz + 1;
  const pos = new Float32Array(nx * rows * 3);
  const bounds = new THREE.Box3();
  const peak = new THREE.Vector3(0, -Infinity, 0);
  for (let j = 0; j < rows; j++) {
    const isSkirt = j === nz;
    for (let i = 0; i < nx; i++) {
      const x = g.x0 + i * step;
      const z = isSkirt ? g.z0 + (nz - 1) * step + 45 : g.z0 + j * step;
      // Los bordes del área descargada se desvanecen (sin cortes rectos en la silueta)
      const xMax = g.x0 + (g.nx - 1) * g.step;
      const zFar = g.z0;
      const edgeFade = smoothstep(xMax, xMax - 1500, Math.abs(x)) * smoothstep(zFar, zFar + 1200, z);
      const y = isSkirt ? tableY : sampleGrid(g, x, z) * edgeFade;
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
  for (let j = 0; j < rows - 1; j++) {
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
    uContourColor: { value: new THREE.Color(PALETTE.avilaContour) },
    uHazeDensity: { value: 1.5e-4 },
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
      uniform vec3 uContourColor;
      uniform float uHazeDensity;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec3 n = normalize(vNormalW);
        float h = vWorldPos.y;
        vec3 base = mix(uBaseColor, uRidgeColor, smoothstep(700.0, 1600.0, h));
        // Curvas cada 100 m: la montaña se lee como maqueta, igual que el zócalo
        float y = h / 100.0;
        float line = 1.0 - min(abs(fract(y - 0.5) - 0.5) / max(fwidth(y), 1e-4), 1.0);
        base = mix(base, uContourColor, line * 0.3);
        float ndl = max(dot(n, normalize(uSunDir)), 0.0);
        vec3 col = base * (uAmbient + uSunColor * ndl);
        // Perspectiva aérea sólo por distancia: las faldas bajan visibles hasta el horizonte
        // (si se aclaran con la altura, la montaña parece flotar sobre una franja de cielo)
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

  const tableY = buildPlinth(rootGroup);
  buildTable(rootGroup, tableY);
  const roadsVisible = DATA.meta.originConfirmed === true;
  if (roadsVisible) buildRoads(rootGroup, DATA.roads);
  buildNeighbors(rootGroup, DATA.buildings);
  buildTrees(rootGroup, roadsVisible ? DATA.roads : [], DATA.buildings);

  const avila = buildAvila(tableY);
  rootGroup.add(avila.mesh);
  const avilaMaterial = avila.mesh.material;
  const avilaDebugMaterial = new THREE.MeshBasicMaterial({ color: 0xff3b30, wireframe: true });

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
    setAvilaDebugMode: (enabled: boolean) => {
      avila.mesh.material = enabled ? avilaDebugMaterial : avilaMaterial;
    },
    getAvilaFurthestPointDistance: (cameraPosition: THREE.Vector3) =>
      Math.max(...corners.map((c) => c.distanceTo(cameraPosition))),
    avilaMesh: avila.mesh,
    updateCameraPosition: () => {
      /* la bruma usa cameraPosition del shader; no requiere estado */
    },
  };
}
