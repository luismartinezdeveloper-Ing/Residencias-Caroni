/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — CARGADOR DEL MODELO 3D ARQUITECTÓNICO REAL
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Integra el modelo maestro GLB texturizado en Blender 5.2 LTS
 * ('/models/residencias_caroni_model.glb') en la escena de Three.js con:
 * - Tree-shaking completo (barril './three')
 * - Carga directa sin construir geometría procedural desperdiciada
 * - Pool de 10 materiales PBR calibrados compartidos entre las 1.411 mallas
 * - Guardas adaptativas de transmisión y PointLights para 60fps en móviles/WebGL
 * ============================================================================
 */

import * as THREE from './three';
import {
  SceneMaterials,
  SolarTimeMode,
  UnitAnchor,
  UnitMeshRegistry,
  buildCompleteBuildingScene,
  createArchitecturalLightingRig,
  createArchitecturalMaterials,
} from './ArchitecturalScene';
import {
  DEFAULT_ARCHITECTURAL_GLB_URL,
  STUDIO_ARCHITECTURAL_AO_URL,
  STUDIO_ARCHITECTURAL_GLB_URL,
  Progressive3DPipelineInstance,
} from './Progressive3DAssetPipeline';
import {
  ArchitecturalPbrShaderController,
  createArchitecturalPbrShaderController,
} from './ArchitecturalPbrShaders';

export interface ArchitecturalBuildingLoadResult {
  buildingRoot: THREE.Group;
  unitMeshesMap: UnitMeshRegistry;
  levelGroups: { [key: string]: THREE.Group };
  unitAnchors: UnitAnchor[];
  lightsGroup: THREE.Group;
  updateLightingMode: (mode: SolarTimeMode, immediate?: boolean) => void;
  transitionStep: (mode: SolarTimeMode, deltaFactor?: number) => boolean;
  isRealGLBModel: boolean;
  fallbackMaterials?: SceneMaterials | null;
}

export interface LoadArchitecturalBuildingOptions {
  modelUrl?: string;
  isLowPower?: boolean;
  maxAnisotropy?: number;
  onProgress?: (ratio: number) => void;
}

const UNIT_NODE_MAPPING: Record<
  string,
  {
    unitId: string;
    levelKey: 'pb' | 'p2' | 'p3' | 'mirador';
    code: string;
    name: string;
  }
> = {
  PB_Norte: {
    unitId: 'jardin-norte',
    levelKey: 'pb',
    code: 'RC-PB-N',
    name: 'Jardín Norte (Dúplex)',
  },
  PB_Sur: {
    unitId: 'jardin-sur',
    levelKey: 'pb',
    code: 'RC-PB-S',
    name: 'Jardín Sur (Dúplex)',
  },
  Nivel1_Norte: {
    unitId: 'residencia-02-norte',
    levelKey: 'p2',
    code: 'RC-2-N',
    name: 'Residencia 2-N',
  },
  Nivel1_Sur: {
    unitId: 'residencia-02-sur',
    levelKey: 'p2',
    code: 'RC-2-S',
    name: 'Residencia 2-S',
  },
  Nivel2_Norte: {
    unitId: 'residencia-03-norte',
    levelKey: 'p3',
    code: 'RC-3-N',
    name: 'Residencia 3-N',
  },
  Nivel2_Sur: {
    unitId: 'residencia-03-sur',
    levelKey: 'p3',
    code: 'RC-3-S',
    name: 'Residencia 3-S',
  },
  PH_Norte: {
    unitId: 'mirador-norte',
    levelKey: 'mirador',
    code: 'RC-PH-N',
    name: 'Mirador Norte (PH)',
  },
  PH_Sur: {
    unitId: 'mirador-sur',
    levelKey: 'mirador',
    code: 'RC-PH-S',
    name: 'Mirador Sur (PH)',
  },
};

interface PhotorealMaterialPool {
  glassMain: THREE.MeshPhysicalMaterial;
  glassBalcony: THREE.MeshPhysicalMaterial;
  /** Z2/Z3 · ventanas de las fachadas laterales: vidrio oscuro reflectante, como en los renders. */
  glassLateral: THREE.MeshPhysicalMaterial;
  poolWater: THREE.MeshPhysicalMaterial;
  wood: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  slate: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  granite: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  whiteFluted: THREE.MeshStandardMaterial;
  lawn: THREE.MeshStandardMaterial;
  mosaicBump: THREE.CanvasTexture;
}

/**
 * Generador pseudoaleatorio determinístico (Mulberry32) para crear mapas PBR
 * repetibles sin artefactos ni parpadeos entre reaperturas.
 */
function createSeededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createTiledCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  maxAnisotropy: number,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Textura procedural de Concreto Visto en Obra Limpia calibrada exactamente
 * al tono cálido-claro (#C9C5BC) de los renders exteriores de Residencias Caroní,
 * con vetas de vaciado mineral, juntas de encofrado y marcas sutiles de tirantes.
 */
function buildExposedConcreteMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = createSeededRandom(104729);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (aCtx && bCtx && rCtx) {
    // Base concreto visto obra limpia luminoso (fiel a RC-exterior.frontal y costado.izquierdo)
    aCtx.fillStyle = '#CAC6BD';
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = '#C8C8C8';
    rCtx.fillRect(0, 0, size, size);

    // Variación tonal por paneles de encofrado (2x4 paneles arquitectónicos)
    const panelCols = 2;
    const panelRows = 4;
    const pw = size / panelCols;
    const ph = size / panelRows;
    for (let r = 0; r < panelRows; r++) {
      for (let c = 0; c < panelCols; c++) {
        const delta = Math.round((rand() - 0.5) * 10);
        const cr = 202 + delta;
        const cg = 198 + delta;
        const cb = 189 + delta;
        aCtx.fillStyle = `rgb(${cr},${cg},${cb})`;
        aCtx.fillRect(c * pw, r * ph, pw, ph);

        const rv = 196 + Math.round((rand() - 0.5) * 18);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(c * pw, r * ph, pw, ph);
      }
    }

    // Veladuras minerales del concreto vaciado en sitio (mottling orgánico)
    for (let i = 0; i < 420; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 10 + rand() * 38;
      const isDark = rand() > 0.48;
      const alpha = 0.025 + rand() * 0.045;
      const grad = aCtx.createRadialGradient(x, y, 1, x, y, rad);
      grad.addColorStop(
        0,
        isDark ? `rgba(142, 138, 128, ${alpha})` : `rgba(232, 229, 222, ${alpha})`
      );
      grad.addColorStop(1, 'rgba(202, 198, 189, 0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

      const bVal = isDark ? 116 : 142;
      bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.06)`;
      bCtx.beginPath();
      bCtx.arc(x, y, rad * 0.5, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Micro-porosidad y grano mineral fino
    for (let i = 0; i < 3600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 1 + rand() * 2;
      const h = 1 + rand() * 2;
      const dark = rand() > 0.45;
      aCtx.fillStyle = dark ? 'rgba(115, 110, 102, 0.14)' : 'rgba(242, 240, 235, 0.12)';
      aCtx.fillRect(x, y, w, h);
      bCtx.fillStyle = dark ? 'rgba(92, 92, 92, 0.22)' : 'rgba(165, 165, 165, 0.18)';
      bCtx.fillRect(x, y, w, h);
    }

    // Juntas sutiles de formaleta arquitectónica + conos de tirantes
    aCtx.strokeStyle = 'rgba(128, 123, 114, 0.34)';
    aCtx.lineWidth = 1.5;
    bCtx.strokeStyle = 'rgba(55, 55, 55, 0.55)';
    bCtx.lineWidth = 2;
    rCtx.strokeStyle = 'rgba(238, 238, 238, 0.5)';
    rCtx.lineWidth = 2;

    for (let r = 0; r < panelRows; r++) {
      const y = r * ph;
      aCtx.beginPath();
      aCtx.moveTo(0, y);
      aCtx.lineTo(size, y);
      aCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.lineTo(size, y);
      rCtx.stroke();
    }
    for (let c = 0; c < panelCols; c++) {
      const x = c * pw;
      aCtx.beginPath();
      aCtx.moveTo(x, 0);
      aCtx.lineTo(x, size);
      aCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(x, 0);
      bCtx.lineTo(x, size);
      bCtx.stroke();
    }

    // Marcas circulares de tensores de encofrado (detalle icónico obra limpia)
    for (let r = 0; r < panelRows; r++) {
      for (let c = 0; c < panelCols; c++) {
        const cy = r * ph + ph * 0.5;
        const cx1 = c * pw + pw * 0.22;
        const cx2 = c * pw + pw * 0.78;
        [cx1, cx2].forEach((cx) => {
          aCtx.fillStyle = 'rgba(118, 114, 106, 0.32)';
          aCtx.beginPath();
          aCtx.arc(cx, cy, 3.2, 0, Math.PI * 2);
          aCtx.fill();
          bCtx.fillStyle = 'rgba(48, 48, 48, 0.55)';
          bCtx.beginPath();
          bCtx.arc(cx, cy, 3.4, 0, Math.PI * 2);
          bCtx.fill();
        });
      }
    }
  }

  return {
    map: createTiledCanvasTexture(albedoCanvas, 1, 1, maxAnisotropy, true),
    bumpMap: createTiledCanvasTexture(bumpCanvas, 1, 1, maxAnisotropy, false),
    roughnessMap: createTiledCanvasTexture(roughCanvas, 1, 1, maxAnisotropy, false),
  };
}

/**
 * Textura procedural de Cielorraso y Revestimiento en Madera Teca / Nogal
 * (listones machihembrados cálidos como en los aleros de RC-exterior.PB-patio y costado.izquierdo).
 */
function buildTeakSoffitMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = createSeededRandom(208391);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (aCtx && bCtx && rCtx) {
    const planks = 12;
    const plankH = size / planks;

    for (let p = 0; p < planks; p++) {
      const y = p * plankH;
      const tone = (rand() - 0.5) * 24;
      const r = Math.min(255, Math.max(85, Math.round(142 + tone)));
      const g = Math.min(255, Math.max(50, Math.round(88 + tone * 0.72)));
      const b = Math.min(255, Math.max(25, Math.round(48 + tone * 0.48)));

      aCtx.fillStyle = `rgb(${r},${g},${b})`;
      aCtx.fillRect(0, y, size, plankH);

      bCtx.fillStyle = '#888888';
      bCtx.fillRect(0, y, size, plankH);

      const rv = Math.round(98 + rand() * 34);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, size, plankH);

      // Vetas longitudinales finas por listón
      for (let f = 0; f < 22; f++) {
        const fy = y + rand() * plankH;
        const dark = rand() > 0.42;
        aCtx.strokeStyle = dark
          ? `rgba(68, 36, 16, ${0.08 + rand() * 0.14})`
          : `rgba(196, 142, 88, ${0.06 + rand() * 0.12})`;
        aCtx.lineWidth = 0.8 + rand() * 1.8;
        aCtx.beginPath();
        aCtx.moveTo(0, fy);
        aCtx.bezierCurveTo(
          size * 0.33,
          fy + (rand() - 0.5) * 4,
          size * 0.66,
          fy + (rand() - 0.5) * 4,
          size,
          fy
        );
        aCtx.stroke();
      }

      // Bisel machihembrado oscuro entre listones
      aCtx.fillStyle = 'rgba(42, 22, 10, 0.75)';
      aCtx.fillRect(0, y, size, 2.2);
      bCtx.fillStyle = '#242424';
      bCtx.fillRect(0, y, size, 2.8);
      rCtx.fillStyle = '#DCDCDC';
      rCtx.fillRect(0, y, size, 2.5);
    }
  }

  return {
    map: createTiledCanvasTexture(albedoCanvas, 1, 1, maxAnisotropy, true),
    bumpMap: createTiledCanvasTexture(bumpCanvas, 1, 1, maxAnisotropy, false),
    roughnessMap: createTiledCanvasTexture(roughCanvas, 1, 1, maxAnisotropy, false),
  };
}

/**
 * Textura procedural de Celosías en Terracota / Acero Corten Satinado
 * (listones verticales cálidos #A35634 de las fachadas de Residencias Caroní).
 */
function buildTerracottaCortenMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rand = createSeededRandom(319217);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (aCtx && bCtx) {
    aCtx.fillStyle = '#A45735';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Pátina vertical cepillada de cedro/corten arquitectónico
    for (let x = 0; x < size; x += 2) {
      const delta = (rand() - 0.5) * 20;
      const r = Math.min(255, Math.max(95, Math.round(164 + delta)));
      const g = Math.min(255, Math.max(48, Math.round(86 + delta * 0.65)));
      const b = Math.min(255, Math.max(28, Math.round(52 + delta * 0.45)));
      aCtx.fillStyle = `rgba(${r},${g},${b},0.48)`;
      aCtx.fillRect(x, 0, 2, size);

      const bv = Math.round(128 + delta * 1.1);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, 0, 2, size);
    }

    // Veladura cálida sutil
    for (let i = 0; i < 160; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 4 + rand() * 14;
      const h = 18 + rand() * 64;
      aCtx.fillStyle =
        rand() > 0.5 ? 'rgba(130, 56, 28, 0.12)' : 'rgba(204, 122, 78, 0.10)';
      aCtx.fillRect(x, y, w, h);
    }
  }

  return {
    map: createTiledCanvasTexture(albedoCanvas, 1, 1, maxAnisotropy, true),
    bumpMap: createTiledCanvasTexture(bumpCanvas, 1, 1, maxAnisotropy, false),
  };
}

/**
 * Textura procedural de Granito Flameado / Porcelanato Gris de Gran Formato
 * (terrazas y patio PB en RC-exterior.PB-patio.jpeg).
 */
function buildGranitePaverMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rand = createSeededRandom(442903);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (aCtx && bCtx) {
    aCtx.fillStyle = '#929492';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#848484';
    bCtx.fillRect(0, 0, size, size);

    const tiles = 4;
    const step = size / tiles;
    for (let r = 0; r < tiles; r++) {
      for (let c = 0; c < tiles; c++) {
        const d = Math.round((rand() - 0.5) * 12);
        aCtx.fillStyle = `rgb(${146 + d},${148 + d},${147 + d})`;
        aCtx.fillRect(c * step, r * step, step, step);
      }
    }

    // Moteado mineral fino de granito satinado
    for (let i = 0; i < 4800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const dark = rand() > 0.5;
      aCtx.fillStyle = dark ? 'rgba(84, 86, 86, 0.22)' : 'rgba(205, 206, 204, 0.18)';
      aCtx.fillRect(x, y, 1.5, 1.5);
      bCtx.fillStyle = dark ? 'rgba(110, 110, 110, 0.18)' : 'rgba(148, 148, 148, 0.16)';
      bCtx.fillRect(x, y, 1.5, 1.5);
    }

    // Juntas arquitectónicas de precisión
    aCtx.strokeStyle = 'rgba(72, 74, 74, 0.55)';
    aCtx.lineWidth = 2;
    bCtx.strokeStyle = '#303030';
    bCtx.lineWidth = 2.5;
    for (let i = 0; i <= tiles; i++) {
      const p = i * step;
      aCtx.beginPath();
      aCtx.moveTo(p, 0);
      aCtx.lineTo(p, size);
      aCtx.moveTo(0, p);
      aCtx.lineTo(size, p);
      aCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(p, 0);
      bCtx.lineTo(p, size);
      bCtx.moveTo(0, p);
      bCtx.lineTo(size, p);
      bCtx.stroke();
    }
  }

  return {
    map: createTiledCanvasTexture(albedoCanvas, 1, 1, maxAnisotropy, true),
    bumpMap: createTiledCanvasTexture(bumpCanvas, 1, 1, maxAnisotropy, false),
  };
}

/**
 * Textura procedural de Piedra Laja Negra Apilada (muros perimetrales y basamento).
 */
function buildStackedSlateMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rand = createSeededRandom(551021);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (aCtx && bCtx) {
    aCtx.fillStyle = '#1D1C1A';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2A2A2A';
    bCtx.fillRect(0, 0, size, size);

    const rows = 16;
    const rowH = size / rows;
    for (let r = 0; r < rows; r++) {
      let x = -Math.round(rand() * 24);
      const y = r * rowH;
      while (x < size) {
        const w = 28 + Math.round(rand() * 48);
        const shade = 34 + Math.round(rand() * 26);
        const warm = Math.round(rand() * 6);
        aCtx.fillStyle = `rgb(${shade + warm},${shade + Math.round(warm * 0.5)},${shade})`;
        aCtx.fillRect(x + 1, y + 1, w - 2, rowH - 2);

        const bumpShade = 95 + Math.round(rand() * 110);
        bCtx.fillStyle = `rgb(${bumpShade},${bumpShade},${bumpShade})`;
        bCtx.fillRect(x + 1, y + 1, w - 2, rowH - 2);

        x += w;
      }
    }
  }

  return {
    map: createTiledCanvasTexture(albedoCanvas, 1, 1, maxAnisotropy, true),
    bumpMap: createTiledCanvasTexture(bumpCanvas, 1, 1, maxAnisotropy, false),
  };
}

/**
 * Textura procedural de Follaje Tropical para las jardineras curvas en voladizo.
 */
function buildTropicalFoliageMaps(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rand = createSeededRandom(668109);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  if (aCtx && bCtx) {
    aCtx.fillStyle = '#2D521B';
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#505050';
    bCtx.fillRect(0, 0, size, size);

    const leafPalette = ['#2B4F19', '#3A6922', '#4D802D', '#629839', '#77AE46'];
    for (let i = 0; i < 650; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = 4 + rand() * 10;
      const ry = 2.5 + rand() * 5.5;
      const angle = rand() * Math.PI * 2;
      const col = leafPalette[Math.floor(rand() * leafPalette.length)];

      aCtx.save();
      aCtx.translate(x, y);
      aCtx.rotate(angle);
      aCtx.fillStyle = col;
      aCtx.beginPath();
      aCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();

      const bv = Math.round(105 + rand() * 115);
      bCtx.save();
      bCtx.translate(x, y);
      bCtx.rotate(angle);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.beginPath();
      bCtx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      bCtx.fill();
      bCtx.restore();
    }
  }

  return {
    map: createTiledCanvasTexture(albedoCanvas, 1, 1, maxAnisotropy, true),
    bumpMap: createTiledCanvasTexture(bumpCanvas, 1, 1, maxAnisotropy, false),
  };
}

/**
 * Textura procedural de ondas suaves de piscina (caustics/ripples).
 */
function buildWaterRippleBumpMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const rand = createSeededRandom(773123);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 180; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 8 + rand() * 24;
      const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
      grad.addColorStop(0, 'rgba(210, 210, 210, 0.24)');
      grad.addColorStop(0.6, 'rgba(95, 95, 95, 0.14)');
      grad.addColorStop(1, 'rgba(128, 128, 128, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return createTiledCanvasTexture(canvas, 3, 3, maxAnisotropy, false);
}

/**
 * Mapa de relieve de juntas para el mosaico venecita 16x16 de ambas piscinas.
 */
function buildPoolMosaicBumpMap(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#D8D8D8';
    ctx.fillRect(0, 0, size, size);
    const tiles = 16;
    const step = size / tiles;
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 2.4;
    for (let i = 0; i <= tiles; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();
    }
  }
  return createTiledCanvasTexture(canvas, 1, 1, maxAnisotropy, false);
}

/**
 * Crea un pool único de materiales PBR fotorrealistas con mapas procedurales
 * calibrados directamente a los renders oficiales de Residencias Caroní.
 * Mantiene el pool compartido para las mallas del GLB (draw calls mínimos)
 * y desactiva `transmission` en móviles / WebGL por software para sostener 60 FPS.
 */
function createPhotorealMaterialPool(
  isLowPower: boolean,
  maxAnisotropy: number,
  pbrShaders: ArchitecturalPbrShaderController
): PhotorealMaterialPool {
  const concreteMaps = buildExposedConcreteMaps(maxAnisotropy);
  const teakMaps = buildTeakSoffitMaps(maxAnisotropy);
  const cortenMaps = buildTerracottaCortenMaps(maxAnisotropy);
  const graniteMaps = buildGranitePaverMaps(maxAnisotropy);
  const slateMaps = buildStackedSlateMaps(maxAnisotropy);
  const foliageMaps = buildTropicalFoliageMaps(maxAnisotropy);
  const waterBump = buildWaterRippleBumpMap(maxAnisotropy);
  const mosaicBump = buildPoolMosaicBumpMap(maxAnisotropy);

  const pool: PhotorealMaterialPool = {
    glassMain: new THREE.MeshPhysicalMaterial({
      name: 'Caroni_Vidrio_Arquitectonico',
      // Vidrio oscuro reflectante como en los renders oficiales (gris Low-E casi espejado): el
      // interior apenas se intuye. Sin transmisión física: también ahorra el pase de transmisión.
      color: new THREE.Color(0x26343b),
      transmission: 0,
      opacity: 0.88,
      transparent: true,
      roughness: 0.03,
      metalness: 0.2,
      ior: 1.52,
      thickness: 0,
      specularIntensity: 1.0,
      specularColor: new THREE.Color(0xf6fbff),
      clearcoat: 1.0,
      clearcoatRoughness: 0.025,
      envMapIntensity: isLowPower ? 1.5 : 1.75,
      depthWrite: false,
    }),
    glassLateral: new THREE.MeshPhysicalMaterial({
      name: 'Caroni_Vidrio_Ventana_Lateral',
      // Oscuro reflectante como los ventanales y los renders oficiales (antes transparente). Casi
      // opaco: el .skp trae ventanas de una y de dos láminas, y con menos opacidad se veían distintas.
      color: new THREE.Color(0x26343b),
      transmission: 0,
      opacity: 0.96,
      transparent: true,
      roughness: 0.03,
      metalness: 0.2,
      ior: 1.52,
      thickness: 0,
      specularIntensity: 1.0,
      specularColor: new THREE.Color(0xf6fbff),
      clearcoat: 1.0,
      clearcoatRoughness: 0.025,
      envMapIntensity: isLowPower ? 1.5 : 1.75,
      depthWrite: false,
    }),
    glassBalcony: new THREE.MeshPhysicalMaterial({
      name: 'Caroni_Vidrio_Barandas',
      color: new THREE.Color(0x88a4b2),
      transmission: 0,
      opacity: 0.4,
      transparent: true,
      roughness: 0.04,
      metalness: 0.04,
      ior: 1.52,
      thickness: 0,
      specularIntensity: 0.95,
      specularColor: new THREE.Color(0xffffff),
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: isLowPower ? 1.25 : 1.45,
      depthWrite: false,
    }),
    poolWater: new THREE.MeshPhysicalMaterial({
      name: 'Caroni_Piscina_Agua',
      color: new THREE.Color(0x0b5566),
      bumpMap: waterBump,
      bumpScale: 0.03,
      // Sin transmisión: el vaso de la piscina no está modelado y el agua translúcida se veía
      // como una lámina celeste. Agua densa + reflejo del cielo HDRI.
      transmission: 0,
      opacity: 0.9,
      transparent: true,
      roughness: 0.035,
      ior: 1.333, // reflectancia física del agua (F0 ≈ 2 %): espejo solo en ángulo rasante
      // El cielo HDRI es muy luminoso: con más intensidad el agua vista desde arriba se volvía celeste
      clearcoat: 0.3,
      clearcoatRoughness: 0.04,
      envMapIntensity: 0.4,
      depthWrite: false,
    }),
    wood: new THREE.MeshStandardMaterial({
      name: 'Caroni_Madera_Teca',
      color: new THREE.Color(0xffffff),
      map: teakMaps.map,
      bumpMap: teakMaps.bumpMap,
      bumpScale: 0.035,
      roughnessMap: teakMaps.roughnessMap,
      roughness: 0.46,
      metalness: 0.04,
      envMapIntensity: 0.9,
    }),
    metal: new THREE.MeshStandardMaterial({
      name: 'Caroni_Carbon_Perfiles',
      color: new THREE.Color(0x3a3e44),
      metalness: 0.82,
      roughness: 0.26,
      envMapIntensity: 1.15,
    }),
    slate: new THREE.MeshStandardMaterial({
      name: 'Caroni_Piedra_Laja_Negra',
      color: new THREE.Color(0xffffff),
      map: slateMaps.map,
      bumpMap: slateMaps.bumpMap,
      bumpScale: 0.075,
      roughness: 0.84,
      metalness: 0.05,
      envMapIntensity: 0.55,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      name: 'Caroni_Terracota_Corten',
      color: new THREE.Color(0xffffff),
      map: cortenMaps.map,
      bumpMap: cortenMaps.bumpMap,
      bumpScale: 0.028,
      roughness: 0.44,
      metalness: 0.22,
      envMapIntensity: 0.88,
    }),
    foliage: new THREE.MeshStandardMaterial({
      name: 'Caroni_Vegetacion_Jardineras',
      color: new THREE.Color(0xffffff),
      map: foliageMaps.map,
      bumpMap: foliageMaps.bumpMap,
      bumpScale: 0.055,
      roughness: 0.62,
      metalness: 0.0,
      envMapIntensity: 0.58,
    }),
    granite: new THREE.MeshStandardMaterial({
      name: 'Caroni_Granito_Pisos',
      color: new THREE.Color(0xffffff),
      map: graniteMaps.map,
      bumpMap: graniteMaps.bumpMap,
      bumpScale: 0.022,
      roughness: 0.36,
      metalness: 0.05,
      envMapIntensity: 0.88,
    }),
    concrete: new THREE.MeshStandardMaterial({
      name: 'Caroni_Concreto_Visto',
      color: new THREE.Color(0xffffff),
      map: concreteMaps.map,
      bumpMap: concreteMaps.bumpMap,
      bumpScale: 0.042,
      roughnessMap: concreteMaps.roughnessMap,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.78,
    }),
    whiteFluted: new THREE.MeshStandardMaterial({
      name: 'Caroni_Piedra_Fluted_Blanca',
      color: new THREE.Color(0xe4e2dc),
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.82,
    }),
    lawn: new THREE.MeshStandardMaterial({
      name: 'Caroni_Cesped_Jardin',
      color: new THREE.Color(0x4e822b),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.55,
    }),
    mosaicBump,
  };

  // Inyectar shaders PBR GLSL (vidrio reflejante Fresnel, agua con cáusticas, mármol/travertino y concreto obra limpia)
  pbrShaders.applyReflectiveGlassShader(pool.glassMain, 'curtainWall');
  pbrShaders.applyReflectiveGlassShader(pool.glassBalcony, 'balcony');
  pbrShaders.applyReflectiveGlassShader(pool.glassLateral, 'curtainWall');
  pbrShaders.applyPoolWaterShader(pool.poolWater);
  pbrShaders.applyMarbleShader(pool.whiteFluted, 'travertine');
  pbrShaders.applyMarbleShader(pool.granite, 'granite');
  pbrShaders.applyExposedConcreteShader(pool.concrete);

  return pool;
}

/**
 * Calibra la nitidez anisotrópica, relieves bump/roughness de estudio y shaders PBR GLSL
 * sobre los albedos horneados en el GLB para mantener acabados de máxima fidelidad.
 */
function enhanceBakedPbrMaterial(
  mat: THREE.MeshStandardMaterial,
  maxAnisotropy: number,
  pbrShaders: ArchitecturalPbrShaderController,
  pool: PhotorealMaterialPool
): THREE.MeshStandardMaterial {
  const name = (mat.name || '').toLowerCase();
  const aniso = Math.max(1, maxAnisotropy);

  if (mat.map) {
    mat.map.colorSpace = THREE.SRGBColorSpace;
    mat.map.anisotropy = aniso;
    mat.map.needsUpdate = true;
  }
  if (mat.normalMap) {
    mat.normalMap.anisotropy = aniso;
    mat.normalMap.needsUpdate = true;
  }
  if (mat.roughnessMap) {
    mat.roughnessMap.anisotropy = aniso;
    mat.roughnessMap.needsUpdate = true;
  }
  if (mat.metalnessMap) {
    mat.metalnessMap.anisotropy = aniso;
    mat.metalnessMap.needsUpdate = true;
  }
  if (mat.aoMap) {
    mat.aoMap.anisotropy = aniso;
    mat.aoMap.needsUpdate = true;
  }

  // GLB del estudio: acabados PBR reales (color + rugosidad + normal) y AO horneado en TEXCOORD_1.
  // Se respetan tal cual: sin relieves ni vetas procedurales encima (duplicarían el detalle real).
  // Los paneles de piedra clara de las fachadas laterales traen color + normal y rugosidad fija.
  if (mat.normalMap && (mat.roughnessMap || name.includes('panel_piedra'))) {
    if (mat.roughnessMap) mat.roughness = 1.0;
    mat.metalness = 0.0;
    mat.bumpMap = null;
    mat.envMapIntensity = name.includes('cesped') ? 0.5 : 0.82;
    if (mat.aoMap) mat.aoMapIntensity = 1.0;
    mat.needsUpdate = true;
    return mat;
  }

  if (name.includes('carbon') || name.includes('perfil')) {
    mat.metalness = 0.82;
    mat.roughness = 0.26;
    mat.envMapIntensity = 1.28;
  } else if (name.includes('terracota') || name.includes('corten')) {
    if (!mat.bumpMap && pool.terracotta.bumpMap) {
      mat.bumpMap = pool.terracotta.bumpMap;
      mat.bumpScale = 0.028;
    }
    mat.roughness = 0.44;
    mat.metalness = 0.22;
    mat.envMapIntensity = 0.96;
  } else if (name.includes('madera') || name.includes('teca')) {
    if (!mat.bumpMap && pool.wood.bumpMap) {
      mat.bumpMap = pool.wood.bumpMap;
      mat.bumpScale = 0.036;
    }
    if (!mat.roughnessMap && pool.wood.roughnessMap) {
      mat.roughnessMap = pool.wood.roughnessMap;
    }
    mat.roughness = 0.46;
    mat.metalness = 0.04;
    mat.envMapIntensity = 0.94;
  } else if (name.includes('granito') || name.includes('piso')) {
    if (!mat.bumpMap && pool.granite.bumpMap) {
      mat.bumpMap = pool.granite.bumpMap;
      mat.bumpScale = 0.024;
    }
    mat.roughness = 0.36;
    mat.metalness = 0.05;
    mat.envMapIntensity = 0.98;
    pbrShaders.applyMarbleShader(mat, 'granite');
  } else if (
    name.includes('fluted') ||
    name.includes('blanca') ||
    name.includes('marmol') ||
    name.includes('travertino') ||
    name.includes('borde')
  ) {
    if (!mat.bumpMap && pool.granite.bumpMap) {
      mat.bumpMap = pool.granite.bumpMap;
      mat.bumpScale = 0.018;
    }
    mat.roughness = 0.56;
    mat.metalness = 0.04;
    mat.envMapIntensity = 0.95;
    pbrShaders.applyMarbleShader(mat, 'travertine');
  } else if (name.includes('concreto')) {
    if (!mat.bumpMap && pool.concrete.bumpMap) {
      mat.bumpMap = pool.concrete.bumpMap;
      mat.bumpScale = 0.042;
    }
    if (!mat.roughnessMap && pool.concrete.roughnessMap) {
      mat.roughnessMap = pool.concrete.roughnessMap;
    }
    mat.roughness = 0.82;
    mat.metalness = 0.02;
    mat.envMapIntensity = 0.86;
    pbrShaders.applyExposedConcreteShader(mat);
  } else if (name.includes('mosaico')) {
    if (!mat.bumpMap) {
      mat.bumpMap = pool.mosaicBump;
      mat.bumpScale = 0.018;
    }
    mat.roughness = 0.18;
    mat.metalness = 0.08;
    mat.envMapIntensity = 1.26;
  } else if (name.includes('laja') || name.includes('slate')) {
    if (!mat.bumpMap && pool.slate.bumpMap) {
      mat.bumpMap = pool.slate.bumpMap;
      mat.bumpScale = 0.075;
    }
    mat.roughness = 0.84;
    mat.metalness = 0.05;
    mat.envMapIntensity = 0.62;
  } else if (name.includes('vegetacion') || name.includes('cesped')) {
    if (!mat.bumpMap && pool.foliage.bumpMap) {
      mat.bumpMap = pool.foliage.bumpMap;
      mat.bumpScale = name.includes('cesped') ? 0.032 : 0.055;
    }
    mat.roughness = name.includes('cesped') ? 0.84 : 0.62;
    mat.metalness = 0.0;
    mat.envMapIntensity = 0.58;
  } else {
    mat.envMapIntensity = 0.84;
  }

  mat.needsUpdate = true;
  return mat;
}

/**
 * Asigna el material PBR calibrado a la malla importada:
 * - Vidrios y lámina de agua se elevan a MeshPhysicalMaterial con shaders Fresnel e IBL.
 * - Mallas opacas con mapas PBR horneados (incluyendo mosaico venecita y borde travertino de piscinas)
 *   conservan sus texturas reales potenciadas con mapas bump/roughness y shaders GLSL en espacio mundo.
 * - Luminarias LED submarinas conservan su material emisivo nativo glTF 2.0 modulado por hora solar.
 */
function applyPooledPhotorealMaterial(
  mesh: THREE.Mesh,
  pool: PhotorealMaterialPool,
  replacedMaterials: Set<THREE.Material>,
  enhancedBakedMaterials: Set<THREE.Material>,
  poolLedMaterials: Set<THREE.MeshStandardMaterial>,
  maxAnisotropy: number,
  pbrShaders: ArchitecturalPbrShaderController
): void {
  if (!mesh.material) return;
  const origMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  if (!(origMat instanceof THREE.MeshStandardMaterial)) return;

  const matName = (origMat.name || '').toLowerCase();
  const objName = (mesh.name || '').toLowerCase();

  let assigned: THREE.Material;

  const isPoolAccessory =
    matName.includes('mosaico') ||
    matName.includes('borde') ||
    matName.includes('luz') ||
    objName.includes('mosaico') ||
    objName.includes('borde') ||
    objName.includes('deck') ||
    objName.includes('zocalo') ||
    objName.includes('herraje') ||
    objName.includes('luces');

  if (
    !isPoolAccessory &&
    (matName.includes('agua') ||
      matName.includes('water') ||
      matName === 'caroni_piscina_agua' ||
      objName.includes('piscina_agua'))
  ) {
    if (origMat.normalMap && !pool.poolWater.normalMap) {
      origMat.normalMap.anisotropy = Math.max(1, maxAnisotropy);
      pool.poolWater.normalMap = origMat.normalMap;
      pool.poolWater.normalScale = new THREE.Vector2(0.45, 0.45);
      pool.poolWater.needsUpdate = true;
    }
    assigned = pool.poolWater;
    mesh.renderOrder = 18;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
  } else if (matName.includes('luz') || objName.includes('luces_led')) {
    origMat.emissive.setHex(0x52dcff);
    origMat.emissiveIntensity = 1.65;
    origMat.needsUpdate = true;
    poolLedMaterials.add(origMat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    return;
  } else if (matName.includes('antracita')) {
    // Franjas verticales opacas de las fachadas laterales (bandas antracita de los renders):
    // mate y no metálicas. Va ANTES de la rama de vidrio: estas franjas viven en objetos
    // "…_Vidrio_Barandas" y por el nombre del objeto recibían el vidrio azulado de baranda.
    if (origMat instanceof THREE.MeshStandardMaterial && !enhancedBakedMaterials.has(origMat)) {
      origMat.metalness = 0;
      origMat.roughness = 0.62;
      origMat.envMapIntensity = 0.35;
      origMat.transparent = false;
      origMat.opacity = 1;
      origMat.needsUpdate = true;
      enhancedBakedMaterials.add(origMat);
    }
    return;
  } else if (
    matName.includes('vidrio') ||
    matName.includes('glass') ||
    objName.includes('vidrio') ||
    objName.includes('glass') ||
    ((origMat as unknown as { transmission?: number }).transmission &&
      (origMat as unknown as { transmission: number }).transmission > 0.1) ||
    origMat.transparent
  ) {
    // El material manda sobre el nombre del objeto: las ventanas laterales viven en objetos
    // "…_Vidrio_Barandas" pero el GLB del estudio ya las marca como Vidrio_Arquitectonico.
    // "vidrio_claro" (ventanal de planta baja, render PB-patio) usa el vidrio claro de baranda.
    const isBalcony = matName.includes('vidrio_claro')
      ? true
      : matName.includes('arquitectonico')
        ? false
        : matName.includes('baranda') || objName.includes('baranda') || objName.includes('grupo#106');
    assigned = matName.includes('ventana_lateral')
      ? pool.glassLateral
      : isBalcony
        ? pool.glassBalcony
        : pool.glassMain;
    mesh.renderOrder = 20;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
  } else if (origMat.map) {
    // El GLB ya contiene mapas PBR horneados: preservarlos, inyectar bump/roughness y shaders GLSL
    if (!enhancedBakedMaterials.has(origMat)) {
      enhanceBakedPbrMaterial(origMat, maxAnisotropy, pbrShaders, pool);
      enhancedBakedMaterials.add(origMat);
    }
    return;
  } else if (matName.includes('fluted') || matName.includes('blanca')) {
    assigned = pool.whiteFluted;
  } else if (matName.includes('cesped')) {
    assigned = pool.lawn;
  } else if (
    matName.includes('madera') ||
    matName.includes('wood') ||
    matName.includes('teca') ||
    objName.includes('celosia') ||
    objName.includes('louver')
  ) {
    assigned = pool.wood;
  } else if (
    matName.includes('carbon') ||
    matName.includes('perfil') ||
    matName.includes('marco') ||
    matName.includes('bronce')
  ) {
    assigned = pool.metal;
  } else if (
    matName.includes('laja') ||
    matName.includes('slate') ||
    matName.includes('basamento') ||
    matName.includes('sotano')
  ) {
    assigned = pool.slate;
  } else if (
    matName.includes('terracota') ||
    matName.includes('corten') ||
    matName.includes('revestimiento')
  ) {
    assigned = pool.terracotta;
  } else if (
    matName.includes('vegetacion') ||
    matName.includes('planta') ||
    matName.includes('jardin')
  ) {
    assigned = pool.foliage;
  } else if (
    matName.includes('granito') ||
    matName.includes('piso') ||
    matName.includes('terraza')
  ) {
    assigned = pool.granite;
  } else {
    assigned = pool.concrete;
  }

  if (Array.isArray(mesh.material)) {
    mesh.material.forEach((m) => replacedMaterials.add(m));
  } else {
    replacedMaterials.add(origMat);
  }
  mesh.material = assigned;
}

/**
 * Genera un plano de sombra de contacto (Ambient Occlusion suave)
 * en la base del edificio para anclarlo fotográficamente al terreno.
 */
function createBuildingContactShadowPlane(): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 22, 128, 128, 128);
    grad.addColorStop(0.0, 'rgba(14, 13, 11, 0.72)');
    grad.addColorStop(0.38, 'rgba(20, 18, 15, 0.44)');
    grad.addColorStop(0.68, 'rgba(25, 22, 18, 0.16)');
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(60, 52);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const plane = new THREE.Mesh(geo, mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, 0.025, 0);
  plane.renderOrder = 2;
  return plane;
}

/**
 * Añade iluminación interior cálida arquitectónica (2850K) modulada según el modo solar
 * para revelar los espacios interiores a través de los ventanales Low-E como en los renders.
 */
function addWarmInteriorLighting(
  levelGroups: { [key: string]: THREE.Group },
  isLowPower: boolean
): THREE.PointLight[] {
  if (isLowPower) return [];

  const lightNorte = new THREE.PointLight(0xffe1b5, 2.2, 30, 1.25);
  lightNorte.position.set(-6.5, 9.5, -1.5);
  levelGroups.p2.add(lightNorte);

  const lightSur = new THREE.PointLight(0xffe1b5, 2.2, 30, 1.25);
  lightSur.position.set(6.5, 13.5, -1.5);
  levelGroups.p3.add(lightSur);

  return [lightNorte, lightSur];
}

/**
 * Aplica el atlas de oclusión ambiental horneado (…_studio_ao.webp) a las mallas opacas del GLB
 * del estudio que traen segundo juego de UV. Vidrios y agua quedan fuera (son transparentes).
 * Si la imagen falla, el modelo se muestra igual, sin AO.
 */
async function applyStudioAmbientOcclusion(root: THREE.Object3D, maxAnisotropy: number): Promise<void> {
  let aoTex: THREE.Texture;
  try {
    aoTex = await new THREE.TextureLoader().loadAsync(STUDIO_ARCHITECTURAL_AO_URL);
  } catch (err) {
    console.warn('[3D-PIPELINE] Atlas AO no disponible:', err);
    return;
  }
  aoTex.flipY = false;
  aoTex.colorSpace = THREE.NoColorSpace;
  aoTex.channel = 1;
  aoTex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const done = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.uv1) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std || !std.isMeshStandardMaterial || std.transparent || done.has(std)) continue;
      // caras hundidas por solape parcial (pipeline Blender): su zona tapada sale negra en el atlas
      if (std.name.toLowerCase().endsWith('_sinao')) continue;
      std.aoMap = aoTex;
      std.aoMapIntensity = 1.0;
      std.needsUpdate = true;
      done.add(std);
    }
  });
  // Mallas sin atlas AO (TEXCOORD_1) que comparten material con otras que sí lo tienen: sin uv1 el
  // shader muestrea el atlas en (0,0) y la malla sale negra. Llevan una copia del material sin aoMap.
  const noAoCopies = new Map<THREE.Material, THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || mesh.geometry?.attributes?.uv1) return;
    const swap = (m: THREE.Material) => {
      const std = m as THREE.MeshStandardMaterial;
      if (!std?.isMeshStandardMaterial || std.aoMap !== aoTex) return m;
      let copy = noAoCopies.get(std);
      if (!copy) {
        const c = std.clone();
        c.aoMap = null;
        noAoCopies.set(std, (copy = c));
      }
      return copy;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
}

/**
 * Carga e inicializa el modelo arquitectónico real de Residencias Caroní.
 * Solo construye el modelo procedural de respaldo si el GLB falla o no está disponible,
 * eliminando la generación innecesaria de geometrías y CanvasTextures en el flujo principal.
 */
export async function loadArchitecturalBuilding(
  assetPipeline: Progressive3DPipelineInstance | null,
  options?: LoadArchitecturalBuildingOptions
): Promise<ArchitecturalBuildingLoadResult> {
  const modelUrl = options?.modelUrl ?? DEFAULT_ARCHITECTURAL_GLB_URL;
  const isLowPower = Boolean(options?.isLowPower);
  const maxAnisotropy = options?.maxAnisotropy ?? (isLowPower ? 4 : 16);

  const buildProceduralFallback = (): ArchitecturalBuildingLoadResult => {
    const fallbackMaterials = createArchitecturalMaterials(maxAnisotropy);
    const fallbackScene = buildCompleteBuildingScene(fallbackMaterials);
    return {
      ...fallbackScene,
      isRealGLBModel: false,
      fallbackMaterials,
    };
  };

  if (!assetPipeline || typeof window === 'undefined') {
    return buildProceduralFallback();
  }

  try {
    // El estudio carga su GLB de alta calidad (PBR 2K + AO horneado, WebP + Draco). Si no está
    // disponible, usa el GLB básico compartido con Google Maps.
    let gltf;
    let usingStudioGlb = false;
    if (options?.modelUrl) {
      gltf = await assetPipeline.loadCompressedGLTF(modelUrl, options?.onProgress);
    } else {
      try {
        gltf = await assetPipeline.loadCompressedGLTF(STUDIO_ARCHITECTURAL_GLB_URL, options?.onProgress);
        usingStudioGlb = true;
      } catch (studioErr) {
        console.warn('[3D-PIPELINE] GLB del estudio no disponible, usando el GLB básico:', studioErr);
        gltf = await assetPipeline.loadCompressedGLTF(modelUrl, options?.onProgress);
      }
    }
    if (!gltf || !gltf.scene) {
      throw new Error('GLTF scene is empty');
    }

    const lightingRig = createArchitecturalLightingRig(null);
    const gltfRoot = gltf.scene;

    const buildingRoot = new THREE.Group();
    buildingRoot.name = 'ResidenciasCaroni_RealBuilding';

    const unitMeshesMap: UnitMeshRegistry = {
      'jardin-norte': [],
      'jardin-sur': [],
      'residencia-02-norte': [],
      'residencia-02-sur': [],
      'residencia-03-norte': [],
      'residencia-03-sur': [],
      'mirador-norte': [],
      'mirador-sur': [],
    };

    const levelGroups: { [key: string]: THREE.Group } = {
      sotano: new THREE.Group(),
      pb: new THREE.Group(),
      p2: new THREE.Group(),
      p3: new THREE.Group(),
      mirador: new THREE.Group(),
      pergola: new THREE.Group(),
    };

    levelGroups.sotano.name = 'Level_Sotano';
    levelGroups.pb.name = 'Level_PB';
    levelGroups.p2.name = 'Level_P2';
    levelGroups.p3.name = 'Level_P3';
    levelGroups.mirador.name = 'Level_Mirador';
    levelGroups.pergola.name = 'Level_Pergola';

    buildingRoot.add(levelGroups.sotano);
    buildingRoot.add(levelGroups.pb);
    buildingRoot.add(levelGroups.p2);
    buildingRoot.add(levelGroups.p3);
    buildingRoot.add(levelGroups.mirador);
    buildingRoot.add(levelGroups.pergola);

    const unitAnchors: UnitAnchor[] = [];
    const pbrShaders = createArchitecturalPbrShaderController();
    const materialPool = createPhotorealMaterialPool(isLowPower, maxAnisotropy, pbrShaders);
    const replacedMaterials = new Set<THREE.Material>();
    const enhancedBakedMaterials = new Set<THREE.Material>();
    const poolLedMaterials = new Set<THREE.MeshStandardMaterial>();

    // Recorrer los hijos principales del modelo importado
    const childrenList = [...gltfRoot.children];
    const reuseBox = new THREE.Box3();
    const reuseCenter = new THREE.Vector3();

    childrenList.forEach((node) => {
      const mapping = UNIT_NODE_MAPPING[node.name];

      if (mapping) {
        levelGroups[mapping.levelKey].add(node);

        node.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = !isLowPower;
            mesh.receiveShadow = !isLowPower;

            applyPooledPhotorealMaterial(
              mesh,
              materialPool,
              replacedMaterials,
              enhancedBakedMaterials,
              poolLedMaterials,
              maxAnisotropy,
              pbrShaders
            );

            mesh.userData = {
              ...(mesh.userData || {}),
              unitId: mapping.unitId,
              levelKey: mapping.levelKey,
              isRealModel: true,
            };

            unitMeshesMap[mapping.unitId].push(mesh);
          }
        });

        reuseBox.setFromObject(node);
        if (!reuseBox.isEmpty()) {
          reuseBox.getCenter(reuseCenter);
          unitAnchors.push({
            id: mapping.unitId,
            code: mapping.code,
            name: mapping.name,
            levelKey: mapping.levelKey,
            position: new THREE.Vector3(
              reuseCenter.x,
              reuseCenter.y + 0.5,
              Math.max(reuseCenter.z, reuseBox.max.z) + 1.2
            ),
          });
        }
      } else if (node.name === 'Estructura_Core') {
        levelGroups.sotano.add(node);
        node.traverse((child) => {
          if (child.name === 'Grupo#1.002') {
            child.visible = false;
            return;
          }
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = !isLowPower;
            mesh.receiveShadow = !isLowPower;
            applyPooledPhotorealMaterial(
              mesh,
              materialPool,
              replacedMaterials,
              enhancedBakedMaterials,
              poolLedMaterials,
              maxAnisotropy,
              pbrShaders
            );
            mesh.userData = {
              ...(mesh.userData || {}),
              isRealModel: true,
            };
          }
        });
      } else {
        reuseBox.setFromObject(node);
        reuseBox.getCenter(reuseCenter);
        node.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = !isLowPower;
            mesh.receiveShadow = !isLowPower;
            applyPooledPhotorealMaterial(
              mesh,
              materialPool,
              replacedMaterials,
              enhancedBakedMaterials,
              poolLedMaterials,
              maxAnisotropy,
              pbrShaders
            );
            mesh.userData = {
              ...(mesh.userData || {}),
              isRealModel: true,
            };
          }
        });

        if (reuseCenter.y > 22.0) {
          levelGroups.pergola.add(node);
        } else if (reuseCenter.y > 14.0) {
          levelGroups.p3.add(node);
        } else if (reuseCenter.y > 7.0) {
          levelGroups.p2.add(node);
        } else if (reuseCenter.y > 2.0) {
          levelGroups.pb.add(node);
        } else {
          levelGroups.sotano.add(node);
        }
      }
    });

    // Liberar los materiales originales del GLB que fueron sustituidos por el pool compartido
    replacedMaterials.forEach((m) => {
      try {
        m.dispose();
      } catch {
        // ignore
      }
    });
    replacedMaterials.clear();

    // Añadir sombra de contacto y luces interiores consolidadas moduladas por hora solar
    // Oclusión ambiental horneada en Blender (atlas único sobre TEXCOORD_1 del GLB del estudio)
    if (usingStudioGlb) {
      await applyStudioAmbientOcclusion(buildingRoot, maxAnisotropy);
    }

    levelGroups.sotano.add(createBuildingContactShadowPlane());
    const interiorLights = addWarmInteriorLighting(levelGroups, isLowPower);

    const colGlassMorning = new THREE.Color(0x26343b);
    const colGlassGolden = new THREE.Color(0x3a3029);
    const colGlassNight = new THREE.Color(0x1c2733);

    const syncPhotorealPoolWithSolar = (mode: SolarTimeMode, factor: number) => {
      const t = Math.max(0.01, Math.min(1.0, factor));
      pbrShaders.syncSolarMode(mode, t);
      const targetInterior = mode === 'night' ? 4.8 : mode === 'golden' ? 3.2 : 1.85;
      for (let i = 0; i < interiorLights.length; i++) {
        interiorLights[i].intensity = THREE.MathUtils.lerp(
          interiorLights[i].intensity,
          targetInterior,
          t
        );
      }
      const targetPoolLedIntensity = mode === 'night' ? 2.6 : mode === 'golden' ? 1.75 : 0.9;
      poolLedMaterials.forEach((ledMat) => {
        ledMat.emissiveIntensity = THREE.MathUtils.lerp(
          ledMat.emissiveIntensity,
          targetPoolLedIntensity,
          t
        );
      });
      const targetGlassCol =
        mode === 'golden' ? colGlassGolden : mode === 'night' ? colGlassNight : colGlassMorning;
      materialPool.glassMain.color.lerp(targetGlassCol, t);
      const targetEnvInt =
        mode === 'morning'
          ? isLowPower
            ? 1.5
            : 1.75
          : mode === 'golden'
          ? 1.45
          : 0.95;
      materialPool.glassMain.envMapIntensity = THREE.MathUtils.lerp(
        materialPool.glassMain.envMapIntensity,
        targetEnvInt,
        t
      );
    };

    const wrappedUpdateLightingMode = (mode: SolarTimeMode, immediate = false) => {
      lightingRig.updateLightingMode(mode, immediate);
      if (immediate) {
        syncPhotorealPoolWithSolar(mode, 1.0);
      }
    };

    const wrappedTransitionStep = (mode: SolarTimeMode, deltaFactor = 0.08): boolean => {
      const sunMoved = lightingRig.transitionStep(mode, deltaFactor);
      syncPhotorealPoolWithSolar(mode, deltaFactor);
      return sunMoved;
    };

    return {
      buildingRoot,
      unitMeshesMap,
      levelGroups,
      unitAnchors,
      lightsGroup: lightingRig.lightsGroup,
      updateLightingMode: wrappedUpdateLightingMode,
      transitionStep: wrappedTransitionStep,
      isRealGLBModel: true,
      fallbackMaterials: null,
    };
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn(
      '[3D-PIPELINE] No se pudo cargar el modelo GLB, activando fallback procedural:',
      err
    );
    return buildProceduralFallback();
  }
}
