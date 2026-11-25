/**
 * Render de calidad en reposo para el Estudio 3D.
 *
 * Mientras la maqueta se mueve se dibuja con el render directo (rápido). Cuando la escena se
 * asienta, el bucle usa esta cadena: oclusión ambiental GTAO (sombras de contacto en juntas,
 * aleros, jardineras y pies de columna) y salida con el tone mapping del renderer.
 * Se carga bajo demanda (import dinámico) y sólo en escritorio con GPU real.
 */
import type { Camera, Scene, WebGLRenderer } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export interface HqRenderer {
  render(): void;
  setSize(width: number, height: number): void;
  dispose(): void;
}

/** Parámetros en metros: la maqueta está a escala real (planta tipo ~30 m, piso a piso 4 m). */
const GTAO_SETTINGS = {
  radius: 1.4,
  distanceExponent: 1.6,
  thickness: 2.5,
  scale: 1.0,
  samples: 16,
  distanceFallOff: 1.0,
};
const DENOISE_SETTINGS = {
  lumaPhi: 10,
  depthPhi: 2,
  normalPhi: 3,
  radius: 5,
  radiusExponent: 1,
  rings: 2,
  samples: 16,
};
const AO_BLEND = 0.9;

export function createHqRenderer(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  width: number,
  height: number
): HqRenderer {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(width, height);

  composer.addPass(new RenderPass(scene, camera));

  const gtao = new GTAOPass(scene, camera, width, height);
  gtao.updateGtaoMaterial(GTAO_SETTINGS);
  gtao.updatePdMaterial(DENOISE_SETTINGS);
  gtao.blendIntensity = AO_BLEND;
  composer.addPass(gtao);

  // Aplica tone mapping y espacio de color tomando la exposición viva del renderer
  composer.addPass(new OutputPass());

  return {
    render: () => composer.render(),
    setSize: (w, h) => {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    },
    dispose: () => {
      gtao.dispose();
      composer.dispose();
    },
  };
}
