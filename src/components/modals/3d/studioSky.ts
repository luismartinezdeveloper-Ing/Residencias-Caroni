/**
 * Cielo del Estudio 3D: degradado vertical por hora del día (cenit → horizonte) con cúmulos
 * pintados en canvas (y estrellas de noche), sin descargar texturas.
 *
 * El horizonte es el mismo color de la niebla y de la bruma del Ávila, para que el terreno lejano,
 * la montaña y el cielo se fundan sin costuras. Se dibuja como fondo equirectangular (no es una
 * malla de la escena), así no interfiere con el pase de oclusión ambiental del render de calidad.
 * Ingeniería de Software: Ing. Luis Martinez
 */
import * as THREE from './three';
import type { SolarTimeMode } from './ArchitecturalScene';

export const STUDIO_SKY: Record<SolarTimeMode, { zenith: number; horizon: number; fogDensity: number }> = {
  morning: { zenith: 0x5a8fc4, horizon: 0xd3e0ea, fogDensity: 0.0011 },
  golden: { zenith: 0x4c5b82, horizon: 0xe3b48c, fogDensity: 0.0016 },
  night: { zenith: 0x070b14, horizon: 0x1c2638, fogDensity: 0.0024 },
};

const cache = new Map<SolarTimeMode, THREE.Texture>();

/** Cúmulos y estrellas pintados sobre el degradado: color de luz, de sombra y opacidad por hora. */
const CLOUDS: Record<SolarTimeMode, { lit: string; shade: string; alpha: number; count: number; stars: number }> = {
  morning: { lit: '255,255,255', shade: '150,168,190', alpha: 0.85, count: 34, stars: 0 },
  golden: { lit: '255,214,178', shade: '176,140,150', alpha: 0.7, count: 30, stars: 0 },
  night: { lit: '58,70,96', shade: '18,24,38', alpha: 0.45, count: 22, stars: 520 },
};

function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Bocanada suave repetida a ambos lados para que el panorama de 360° no tenga costura. */
function puff(ctx: CanvasRenderingContext2D, w: number, x: number, y: number, rx: number, ry: number, rgb: string, alpha: number): void {
  for (const ox of [-w, 0, w]) {
    const cx = x + ox;
    if (cx + rx < 0 || cx - rx > w) continue;
    ctx.save();
    ctx.translate(cx, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, `rgba(${rgb},${alpha})`);
    g.addColorStop(0.55, `rgba(${rgb},${alpha * 0.55})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Textura de cielo cacheada por modo (se crea una sola vez por sesión del estudio). */
export function getStudioSkyTexture(mode: SolarTimeMode): THREE.Texture | null {
  const hit = cache.get(mode);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const W = canvas.width;
  const H = canvas.height;
  const { zenith, horizon } = STUDIO_SKY[mode];
  const zc = new THREE.Color(zenith);
  const hc = new THREE.Color(horizon);
  const mid = zc.clone().lerp(hc, 0.55);
  const hex = (c: THREE.Color) => `#${c.getHexString()}`;
  // Equirectangular: arriba = cenit, mitad = horizonte, abajo = nadir (oculto por el terreno)
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, hex(zc));
  grad.addColorStop(0.18, hex(zc));
  grad.addColorStop(0.36, hex(mid));
  grad.addColorStop(0.47, hex(hc));
  grad.addColorStop(1, hex(hc));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const rand = seededRandom(mode === 'morning' ? 101 : mode === 'golden' ? 202 : 303);
  const look = CLOUDS[mode];

  // Estrellas: sólo en la mitad alta y más tenues cerca del horizonte
  for (let i = 0; i < look.stars; i++) {
    const y = Math.pow(rand(), 1.6) * H * 0.44;
    const a = 0.25 + rand() * 0.65 * (1 - y / (H * 0.5));
    ctx.fillStyle = `rgba(235,240,255,${a.toFixed(3)})`;
    ctx.fillRect(rand() * W, y, rand() < 0.08 ? 2 : 1, 1);
  }

  // Cúmulos: más grandes y aplastados al acercarse al horizonte (perspectiva), sombra en la base
  for (let c = 0; c < look.count; c++) {
    const cy = H * (0.29 + Math.pow(rand(), 0.7) * 0.17);
    const nearHorizon = (cy - H * 0.29) / (H * 0.17);
    const size = (26 + rand() * 46) * (1 - nearHorizon * 0.45);
    const flat = 0.42 - nearHorizon * 0.18;
    const cx = rand() * W;
    const puffs = 6 + Math.floor(rand() * 8);
    const pts: Array<[number, number, number]> = [];
    for (let p = 0; p < puffs; p++) {
      const t = (p / (puffs - 1)) * 2 - 1;
      pts.push([
        cx + t * size * (1.6 + rand() * 0.8),
        cy - Math.max(0, 1 - Math.abs(t)) * size * flat * (0.6 + rand() * 0.6),
        size * (0.55 + rand() * 0.55) * (1 - Math.abs(t) * 0.35),
      ]);
    }
    for (const [x, y, r] of pts) puff(ctx, W, x, y + r * flat * 0.45, r * 1.05, r * flat, look.shade, look.alpha * 0.38);
    for (const [x, y, r] of pts) puff(ctx, W, x, y, r, r * flat, look.lit, look.alpha);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  cache.set(mode, tex);
  return tex;
}

/** Aplica cielo + niebla del modo a la escena. */
export function applyStudioSky(scene: THREE.Scene, mode: SolarTimeMode): void {
  const { horizon, fogDensity } = STUDIO_SKY[mode];
  scene.background = getStudioSkyTexture(mode) ?? new THREE.Color(horizon);
  scene.fog = new THREE.FogExp2(horizon, fogDensity);
}
