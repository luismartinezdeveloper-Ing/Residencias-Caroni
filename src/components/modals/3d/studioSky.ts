/**
 * Cielo del Estudio 3D: degradado vertical por hora del día (cenit → horizonte).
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

/** Textura de cielo cacheada por modo (se crea una sola vez por sesión del estudio). */
export function getStudioSkyTexture(mode: SolarTimeMode): THREE.Texture | null {
  const hit = cache.get(mode);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { zenith, horizon } = STUDIO_SKY[mode];
  const z = `#${new THREE.Color(zenith).getHexString()}`;
  const h = `#${new THREE.Color(horizon).getHexString()}`;
  // Equirectangular: arriba = cenit, mitad = horizonte, abajo = nadir (oculto por el terreno)
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, z);
  grad.addColorStop(0.22, z);
  grad.addColorStop(0.47, h);
  grad.addColorStop(1, h);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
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
