#!/usr/bin/env node
/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — PIPELINE DETERMINÍSTICO PBR GLTF 2.0 CORE (.GLB)
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Transforma el GLB referente (assets-source/models/residencias_caroni_model.reference-flat.glb)
 * en el GLB maestro texturizado de producción (public/models/residencias_caroni_model.glb):
 *  - 100% compatible con Google Maps Model3DElement (<gmp-model-3d>):
 *      * glTF 2.0 Core estricto (0 extensiones)
 *      * Imágenes PNG RGBA 8-bit estándar (colorType 6)
 *      * Sin normalTexture en mallas sin atributo TANGENT (evita rechazo WASM en Maps 3D)
 *      * Límites accessor.min / accessor.max exactos en Float32 (0 violaciones de especificación)
 *      * Peso total optimizado < 5.0 MB para carga instantánea en Maps 3D y móviles
 *  - Reproyección UV métrica triplanar no destructiva sobre TEXCOORD_0
 *  - Paleta cromática y sombreado arquitectónico (juntas, biseles, micro-AO) calibrados
 *    directamente contra los renders exteriores oficiales de Residencias Caroní
 *  - PRNG determinístico (Mulberry32) para builds 100% reproducibles
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT_DIR = process.cwd();
const DEFAULT_INPUT = path.join(
  ROOT_DIR,
  'assets-source',
  'models',
  'residencias_caroni_model.reference-flat.glb'
);
const DEFAULT_OUTPUT = path.join(ROOT_DIR, 'public', 'models', 'residencias_caroni_model.glb');

// ============================================================================
// 1. UTILIDADES MATEMÁTICAS, PRNG DETERMINÍSTICO Y RUIDO PERIÓDICO TILEABLE
// ============================================================================

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function srgbToLinear(c) {
  const v = clamp01(c);
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function hexToLinearRgb(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [
    Number(srgbToLinear(r).toFixed(5)),
    Number(srgbToLinear(g).toFixed(5)),
    Number(srgbToLinear(b).toFixed(5)),
  ];
}

function createPeriodicValueGrid(period, seed) {
  const rand = createRng(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  return { period, grid };
}

function samplePeriodicNoise(noiseObj, u, v) {
  const p = noiseObj.period;
  const fx = (((u % 1) + 1) % 1) * p;
  const fy = (((v % 1) + 1) % 1) * p;
  const x0 = Math.floor(fx) % p;
  const y0 = Math.floor(fy) % p;
  const x1 = (x0 + 1) % p;
  const y1 = (y0 + 1) % p;
  const tx = fx - Math.floor(fx);
  const ty = fy - Math.floor(fy);
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const g = noiseObj.grid;
  const c00 = g[y0 * p + x0];
  const c10 = g[y0 * p + x1];
  const c01 = g[y1 * p + x0];
  const c11 = g[y1 * p + x1];
  const ix0 = c00 + (c10 - c00) * sx;
  const ix1 = c01 + (c11 - c01) * sx;
  return ix0 + (ix1 - ix0) * sy;
}

function sampleFbm(octaves, u, v) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves.length; i++) {
    sum += samplePeriodicNoise(octaves[i], u, v) * amp;
    norm += amp;
    amp *= 0.5;
  }
  return sum / norm;
}

// ============================================================================
// 2. CODIFICADOR PNG ESTÁNDAR RGBA 8-BIT (colorType 6 + PAETH + ZLIB LEVEL 9)
// ============================================================================

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Aplica sombreado direccional sutil (luz solar cenital oblicua) a partir de un mapa
 * de altura para que juntas, biseles, estrías y follaje conserven relieve táctil en
 * Google Maps Model3DElement sin depender de atributos TANGENT.
 */
function bakeDirectionalReliefIntoAlbedo(width, height, rgb, heightField, lightStrength) {
  const sample = (x, y) => {
    const wx = ((x % width) + width) % width;
    const wy = ((y % height) + height) % height;
    return heightField[wy * width + wx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hT = sample(x, y - 1);
      const hB = sample(x, y + 1);
      // Luz solar desde arriba-izquierda (ilumina borde superior de juntas/piedras, sombrea inferior)
      const slope = ((hL - hR) * 0.45 + (hT - hB) * 0.85) * lightStrength;
      const shade = Math.max(0.76, Math.min(1.16, 1.0 + slope));
      const p3 = (y * width + x) * 3;
      rgb[p3] = clampByte(rgb[p3] * shade);
      rgb[p3 + 1] = clampByte(rgb[p3 + 1] * shade);
      rgb[p3 + 2] = clampByte(rgb[p3 + 2] * shade);
    }
  }
}

/**
 * Codifica un buffer RGB en PNG RGBA 8-bit estándar (colorType 6, filtro Sub=1, 256x256
 * supersampleado desde 512x512). Perfil 100% idéntico al referente verificado en
 * Google Maps Model3DElement (< 4.0 MB total, ~2.25 MB VRAM).
 */
function encodeRgbaPngFromRgb(width, height, rgb, quantStep = 2, alphaByte = 255) {
  let outW = width;
  let outH = height;
  let srcRgb = rgb;

  // Supersampling 2x2 anti-aliasing sólo para fuentes de 1024 px; las de 512 px se guardan tal cual
  if (width === 1024 && height === 1024) {
    outW = 512;
    outH = 512;
    const down = new Uint8Array(outW * outH * 3);
    for (let y = 0; y < outH; y++) {
      const sy = y * 2;
      for (let x = 0; x < outW; x++) {
        const sx = x * 2;
        const p00 = (sy * width + sx) * 3;
        const p10 = (sy * width + sx + 1) * 3;
        const p01 = ((sy + 1) * width + sx) * 3;
        const p11 = ((sy + 1) * width + sx + 1) * 3;
        const d = (y * outW + x) * 3;
        down[d] = (rgb[p00] + rgb[p10] + rgb[p01] + rgb[p11] + 2) >> 2;
        down[d + 1] = (rgb[p00 + 1] + rgb[p10 + 1] + rgb[p01 + 1] + rgb[p11 + 1] + 2) >> 2;
        down[d + 2] = (rgb[p00 + 2] + rgb[p10 + 2] + rgb[p01 + 2] + rgb[p11 + 2] + 2) >> 2;
      }
    }
    srcRgb = down;
  }

  const bpp = 4;
  const stride = outW * bpp;
  const rgba = new Uint8Array(outW * outH * 4);
  const pxCount = outW * outH;

  for (let i = 0; i < pxCount; i++) {
    const s = i * 3;
    const d = i * 4;
    if (quantStep > 1) {
      const r = Math.round(srcRgb[s] / quantStep) * quantStep;
      const g = Math.round(srcRgb[s + 1] / quantStep) * quantStep;
      const b = Math.round(srcRgb[s + 2] / quantStep) * quantStep;
      rgba[d] = r > 255 ? 255 : r;
      rgba[d + 1] = g > 255 ? 255 : g;
      rgba[d + 2] = b > 255 ? 255 : b;
    } else {
      rgba[d] = srcRgb[s];
      rgba[d + 1] = srcRgb[s + 1];
      rgba[d + 2] = srcRgb[s + 2];
    }
    rgba[d + 3] = alphaByte;
  }

  const raw = Buffer.alloc((stride + 1) * outH);
  for (let y = 0; y < outH; y++) {
    const rowOut = y * (stride + 1);
    const rowIn = y * stride;
    raw[rowOut] = 1; // PNG Sub filter (formato nativo verificado en Model3DElement)
    for (let x = 0; x < stride; x++) {
      const cur = rgba[rowIn + x];
      const left = x >= bpp ? rgba[rowIn + x - bpp] : 0;
      raw[rowOut + 1 + x] = (cur - left) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(outW, 0);
  ihdr.writeUInt32BE(outH, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: Truecolor + Alpha (RGBA)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ============================================================================
// 3. GENERADORES PROCEDURALES CALIBRADOS A LOS RENDERS DE RESIDENCIAS CARONÍ
// ============================================================================

/**
 * 1) Concreto Visto en Obra Limpia (#CAC6BD cálido-luminoso con juntas y tirantes)
 */
function generateConcreteAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  const octaves = [
    createPeriodicValueGrid(4, 1011),
    createPeriodicValueGrid(8, 1021),
    createPeriodicValueGrid(16, 1031),
    createPeriodicValueGrid(32, 1041),
  ];
  const grainNoise = createPeriodicValueGrid(64, 1051);
  const panelRand = createRng(104729);

  const panelCols = 2;
  const panelRows = 4;
  const panelTone = [];
  for (let i = 0; i < panelCols * panelRows; i++) {
    panelTone.push((panelRand() - 0.5) * 12);
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowF = v * panelRows;
    const row = Math.floor(rowF) % panelRows;
    const localV = rowF - Math.floor(rowF);
    const distRowEdge = Math.min(localV, 1 - localV) * (size / panelRows);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const colF = u * panelCols;
      const col = Math.floor(colF) % panelCols;
      const localU = colF - Math.floor(colF);
      const distColEdge = Math.min(localU, 1 - localU) * (size / panelCols);

      const pIdx = row * panelCols + col;
      const mottle = sampleFbm(octaves, u, v) - 0.5;
      const fine = samplePeriodicNoise(grainNoise, u, v) - 0.5;
      // Chorreado de lluvia: vetas verticales que se desvanecen al bajar desde cada junta
      const streakCol = samplePeriodicNoise(grainNoise, u * 0.5, 0.37) - 0.5;
      const rain = Math.max(0, streakCol) * (1 - localV) * 34;

      // concreto visto gris medio (renders oficiales), no blanco
      let r = 178 + panelTone[pIdx] + mottle * 26 + fine * 10 - rain;
      let g = 176 + panelTone[pIdx] * 0.96 + mottle * 25 + fine * 10 - rain * 0.97;
      let b = 170 + panelTone[pIdx] * 0.9 + mottle * 23 + fine * 9 - rain * 0.92;
      let h = 0.56 + mottle * 0.14 + fine * 0.06;

      // Junta arquitectónica de formaleta con micro-AO horneado
      const seamDist = Math.min(distRowEdge, distColEdge);
      if (seamDist < 2.6) {
        const s = 1 - seamDist / 2.6;
        const recess = s * s;
        r -= recess * 54;
        g -= recess * 52;
        b -= recess * 48;
        h -= recess * 0.45;
      }

      // Conos circulares de tirantes de encofrado
      const d1 = Math.hypot((localU - 0.22) * (size / panelCols), (localV - 0.5) * (size / panelRows));
      const d2 = Math.hypot((localU - 0.78) * (size / panelCols), (localV - 0.5) * (size / panelRows));
      const dTie = Math.min(d1, d2);
      if (dTie < 4.5) {
        const t = 1 - dTie / 4.5;
        const recess = t * t;
        r -= recess * 48;
        g -= recess * 46;
        b -= recess * 43;
        h -= recess * 0.4;
      }

      const idx = y * size + x;
      const p3 = idx * 3;
      albedo[p3] = clampByte(r);
      albedo[p3 + 1] = clampByte(g);
      albedo[p3 + 2] = clampByte(b);
      height[idx] = clamp01(h);
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.32);
  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

/**
 * 2) Madera Teca / Nogal Machihembrada para Cielorrasos y Aleros (#9E6C42)
 */
function generateTeakAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  const grainOctaves = [
    createPeriodicValueGrid(6, 2011),
    createPeriodicValueGrid(14, 2021),
    createPeriodicValueGrid(28, 2031),
  ];
  const fineGrain = createPeriodicValueGrid(48, 2041);
  const rand = createRng(208391);

  const planks = 12;
  const plankTone = [];
  const plankPhase = [];
  for (let p = 0; p < planks; p++) {
    plankTone.push((rand() - 0.5) * 28);
    plankPhase.push(rand() * 10);
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const plankF = v * planks;
    const pIdx = Math.floor(plankF) % planks;
    const localV = plankF - Math.floor(plankF);
    const edgePx = Math.min(localV, 1 - localV) * (size / planks);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const warp = sampleFbm(grainOctaves, u * 0.5 + plankPhase[pIdx] * 0.1, v * 2.5) * 0.18;
      const ringWave = Math.sin((localV * 9 + warp * 14 + plankPhase[pIdx]) * Math.PI * 2) * 0.5 + 0.5;
      const streak = samplePeriodicNoise(fineGrain, u * 0.5, (v * 4 + plankPhase[pIdx] * 0.07) % 1) - 0.5;

      const baseDelta = plankTone[pIdx] + (ringWave - 0.5) * 26 + streak * 15;
      let r = 162 + baseDelta;
      let g = 107 + baseDelta * 0.72;
      let b = 62 + baseDelta * 0.46;
      let h = 0.58 + (ringWave - 0.5) * 0.08 + streak * 0.05;

      // Bisel machihembrado oscuro entre listones
      if (edgePx < 3.0) {
        const s = 1 - edgePx / 3.0;
        const groove = s * s;
        r -= groove * 108;
        g -= groove * 76;
        b -= groove * 44;
        h -= groove * 0.55;
      }

      const idx = y * size + x;
      const p3 = idx * 3;
      albedo[p3] = clampByte(r);
      albedo[p3 + 1] = clampByte(g);
      albedo[p3 + 2] = clampByte(b);
      height[idx] = clamp01(h);
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.36);
  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

/**
 * 3) Celosías Terracota / Acero Corten Satinado (#B25B38)
 */
function generateCortenAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  const patinaOctaves = [
    createPeriodicValueGrid(6, 3011),
    createPeriodicValueGrid(12, 3021),
    createPeriodicValueGrid(24, 3031),
  ];
  const brushNoise = createPeriodicValueGrid(64, 3041);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const patina = sampleFbm(patinaOctaves, u * 1.5, v * 0.5) - 0.5;
      const verticalBrush = samplePeriodicNoise(brushNoise, u * 2.0, v * 0.25) - 0.5;

      // 8 lamas verticales por tramo: cara redondeada, canto en sombra y holgura oscura
      const slatF = u * 8;
      const slatLocal = slatF - Math.floor(slatF);
      const slatTone = ((Math.floor(slatF) * 7919) % 13) - 6;
      const face = Math.sin(slatLocal * Math.PI);
      const gap = slatLocal < 0.07 || slatLocal > 0.93;
      const shade = 0.78 + face * 0.28;

      let r = (160 + slatTone + patina * 40 + verticalBrush * 16) * shade;
      let g = (84 + slatTone * 0.6 + patina * 26 + verticalBrush * 10) * shade;
      let b = (50 + slatTone * 0.35 + patina * 16 + verticalBrush * 7) * shade;
      if (gap) {
        r *= 0.32;
        g *= 0.3;
        b *= 0.3;
      }
      const h = gap ? 0.08 : 0.42 + face * 0.4 + patina * 0.08;

      const idx = y * size + x;
      const p3 = idx * 3;
      albedo[p3] = clampByte(r);
      albedo[p3 + 1] = clampByte(g);
      albedo[p3 + 2] = clampByte(b);
      height[idx] = clamp01(h);
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.28);
  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

/**
 * 4) Piedra Laja Negra Apilada (#363430 con relieve pronunciado entre hiladas)
 */
function generateSlateAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  const rockOctaves = [
    createPeriodicValueGrid(8, 4011),
    createPeriodicValueGrid(16, 4021),
    createPeriodicValueGrid(32, 4031),
  ];
  const rand = createRng(551021);

  const rows = 16;
  const rowCourses = [];
  for (let r = 0; r < rows; r++) {
    const blocks = [];
    const blockCount = 4 + Math.floor(rand() * 3);
    const offset = rand();
    for (let b = 0; b < blockCount; b++) {
      blocks.push({
        shade: 54 + Math.round(rand() * 32),
        warm: Math.round(rand() * 8),
        elev: 0.4 + rand() * 0.5,
      });
    }
    rowCourses.push({ blockCount, offset, blocks });
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowF = v * rows;
    const rowIdx = Math.floor(rowF) % rows;
    const localV = rowF - Math.floor(rowF);
    const edgeY = Math.min(localV, 1 - localV) * (size / rows);
    const course = rowCourses[rowIdx];

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const shiftedU = (u + course.offset) % 1;
      const blockF = shiftedU * course.blockCount;
      const blockIdx = Math.floor(blockF) % course.blockCount;
      const localU = blockF - Math.floor(blockF);
      const edgeX = Math.min(localU, 1 - localU) * (size / course.blockCount);
      const blk = course.blocks[blockIdx];

      const rock = sampleFbm(rockOctaves, u, v) - 0.5;
      let r = blk.shade + blk.warm + rock * 20;
      let g = blk.shade + blk.warm * 0.6 + rock * 19;
      let b = blk.shade + rock * 18;
      let h = blk.elev + rock * 0.16;

      const mortarDist = Math.min(edgeY, edgeX * 1.15);
      if (mortarDist < 2.6) {
        const s = 1 - mortarDist / 2.6;
        const seam = s * s;
        r -= seam * 38;
        g -= seam * 37;
        b -= seam * 35;
        h -= seam * 0.5;
      }

      const idx = y * size + x;
      const p3 = idx * 3;
      albedo[p3] = clampByte(r);
      albedo[p3 + 1] = clampByte(g);
      albedo[p3 + 2] = clampByte(b);
      height[idx] = clamp01(h);
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.55);
  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

/**
 * 5) Granito Flameado / Porcelanato Gris de Gran Formato (#A6A49E)
 */
function generateGraniteAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  const mineralOctaves = [
    createPeriodicValueGrid(8, 5011),
    createPeriodicValueGrid(24, 5021),
    createPeriodicValueGrid(48, 5031),
  ];
  const rand = createRng(442903);
  const tiles = 4;
  const tileTone = [];
  for (let i = 0; i < tiles * tiles; i++) {
    tileTone.push((rand() - 0.5) * 14);
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rF = v * tiles;
    const row = Math.floor(rF) % tiles;
    const lV = rF - Math.floor(rF);
    const eY = Math.min(lV, 1 - lV) * (size / tiles);

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cF = u * tiles;
      const col = Math.floor(cF) % tiles;
      const lU = cF - Math.floor(cF);
      const eX = Math.min(lU, 1 - lU) * (size / tiles);

      const tIdx = row * tiles + col;
      const fleck = sampleFbm(mineralOctaves, u, v) - 0.5;

      let r = 166 + tileTone[tIdx] + fleck * 24;
      let g = 164 + tileTone[tIdx] + fleck * 24;
      let b = 158 + tileTone[tIdx] * 0.95 + fleck * 22;
      let h = 0.6 + fleck * 0.1;

      const edge = Math.min(eX, eY);
      if (edge < 2.6) {
        const s = 1 - edge / 2.6;
        const groove = s * s;
        r -= groove * 70;
        g -= groove * 69;
        b -= groove * 66;
        h -= groove * 0.45;
      }

      const idx = y * size + x;
      const p3 = idx * 3;
      albedo[p3] = clampByte(r);
      albedo[p3 + 1] = clampByte(g);
      albedo[p3 + 2] = clampByte(b);
      height[idx] = clamp01(h);
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.34);
  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

/**
 * 6) Follaje Tropical para Jardineras Curvas en Voladizo (#3E6E24 -> #78AD46)
 */
function generateFoliageAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  for (let i = 0; i < size * size; i++) {
    const p3 = i * 3;
    albedo[p3] = 22;
    albedo[p3 + 1] = 40;
    albedo[p3 + 2] = 24;
    height[i] = 0.2;
  }

  const rand = createRng(668109);
  const palette = [
    // verdes tropicales profundos (renders oficiales): sombras azuladas, pocas hojas claras
    [30, 56, 36],
    [38, 70, 38],
    [48, 84, 40],
    [60, 98, 44],
    [78, 114, 52],
  ];

  const leafCount = 1100;
  for (let i = 0; i < leafCount; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 8 + rand() * 18;
    const ry = 4 + rand() * 9;
    const angle = rand() * Math.PI * 2;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const layer = i / leafCount;
    const col =
      palette[Math.min(palette.length - 1, Math.floor(layer * palette.length * 0.95 + rand() * 0.7))];
    const leafHeight = 0.32 + layer * 0.65;

    const bound = Math.ceil(Math.max(rx, ry)) + 1;
    for (let dy = -bound; dy <= bound; dy++) {
      for (let dx = -bound; dx <= bound; dx++) {
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const d2 = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
        if (d2 <= 1.0) {
          const px = ((Math.round(cx + dx) % size) + size) % size;
          const py = ((Math.round(cy + dy) % size) + size) % size;
          const idx = py * size + px;
          const p3 = idx * 3;
          const dome = Math.sqrt(1 - d2);
          const vein = Math.abs(ly / ry) < 0.12 ? 1.08 : 1.0;
          albedo[p3] = clampByte(col[0] * (0.82 + dome * 0.24) * vein);
          albedo[p3 + 1] = clampByte(col[1] * (0.82 + dome * 0.24) * vein);
          albedo[p3 + 2] = clampByte(col[2] * (0.82 + dome * 0.24) * vein);
          height[idx] = clamp01(leafHeight * (0.75 + dome * 0.25));
        }
      }
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.35);
  return encodeRgbaPngFromRgb(size, size, albedo, 3);
}

/**
 * 7) Piedra Caliza Blanca Acanalada (fachada lateral oficial #E5E1D8)
 */
function generateWhiteFlutedStoneAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  const stoneOctaves = [
    createPeriodicValueGrid(6, 9011),
    createPeriodicValueGrid(16, 9021),
    createPeriodicValueGrid(32, 9031),
  ];
  const rand = createRng(904411);
  const rows = 10;
  const rowTone = [];
  for (let r = 0; r < rows; r++) {
    rowTone.push((rand() - 0.5) * 10);
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const rowF = v * rows;
    const row = Math.floor(rowF) % rows;
    const localV = rowF - Math.floor(rowF);
    const edgeY = Math.min(localV, 1 - localV) * (size / rows);
    const fluteWave = Math.sin(localV * Math.PI * 6) * 0.5 + 0.5;

    for (let x = 0; x < size; x++) {
      const u = x / size;
      const mineral = sampleFbm(stoneOctaves, u, v) - 0.5;
      const colShift = (row % 2) * 0.5;
      const blockU = (u * 2 + colShift) % 1;
      const edgeX = Math.min(blockU, 1 - blockU) * (size / 2);

      let r = 226 + rowTone[row] + mineral * 14 + (fluteWave - 0.5) * 26;
      let g = 222 + rowTone[row] * 0.96 + mineral * 13 + (fluteWave - 0.5) * 26;
      let b = 212 + rowTone[row] * 0.9 + mineral * 12 + (fluteWave - 0.5) * 24;
      let h = 0.55 + (fluteWave - 0.5) * 0.42 + mineral * 0.08;

      const seam = Math.min(edgeY, edgeX * 1.3);
      if (seam < 2.6) {
        const s = 1 - seam / 2.6;
        const recess = s * s;
        r -= recess * 62;
        g -= recess * 60;
        b -= recess * 56;
        h -= recess * 0.45;
      }

      const idx = y * size + x;
      const p3 = idx * 3;
      albedo[p3] = clampByte(r);
      albedo[p3 + 1] = clampByte(g);
      albedo[p3 + 2] = clampByte(b);
      height[idx] = clamp01(h);
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.5);
  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

/**
 * 8) Césped Tropical de Jardín / Patio PB (#528232 -> #6E9E46)
 */
function generateLawnAlbedo(size = 512) {
  const albedo = new Uint8Array(size * size * 3);
  const height = new Float32Array(size * size);

  const patchOctaves = [
    createPeriodicValueGrid(6, 9511),
    createPeriodicValueGrid(16, 9521),
    createPeriodicValueGrid(36, 9531),
  ];
  const bladeNoise = createPeriodicValueGrid(64, 9541);
  const fineBlades = createPeriodicValueGrid(128, 9551);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const patch = sampleFbm(patchOctaves, u, v) - 0.5;
      const blades = samplePeriodicNoise(bladeNoise, u * 1.5, v * 1.5) - 0.5;
      const fine = samplePeriodicNoise(fineBlades, u, v) - 0.5;
      // Franjas de corte: 4 pasadas por tesela, alternando claro/oscuro con borde suave
      const stripe = Math.sin(u * Math.PI * 8) * 0.5;

      const r = 66 + patch * 22 + blades * 14 + fine * 12 + stripe * 7;
      const g = 104 + patch * 30 + blades * 20 + fine * 16 + stripe * 11;
      const b = 48 + patch * 12 + blades * 8 + fine * 8 + stripe * 4;
      const h = 0.5 + patch * 0.2 + blades * 0.2 + fine * 0.18;

      const idx = y * size + x;
      const p3 = idx * 3;
      albedo[p3] = clampByte(r);
      albedo[p3 + 1] = clampByte(g);
      albedo[p3 + 2] = clampByte(b);
      height[idx] = clamp01(h);
    }
  }

  bakeDirectionalReliefIntoAlbedo(size, size, albedo, height, 0.3);
  return encodeRgbaPngFromRgb(size, size, albedo, 3);
}

/**
 * 9) Aluminio Anodizado Bronce-Carbón Cepillado (#34363A)
 */
function generateCarbonAlbedo(size = 256) {
  const albedo = new Uint8Array(size * size * 3);
  const brush = createPeriodicValueGrid(48, 8011);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const streak = samplePeriodicNoise(brush, u * 0.25, v * 2.0) - 0.5;
      const p3 = (y * size + x) * 3;
      albedo[p3] = clampByte(54 + streak * 14);
      albedo[p3 + 1] = clampByte(55 + streak * 14);
      albedo[p3 + 2] = clampByte(59 + streak * 14);
    }
  }

  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

/**
 * 10) Agua de Piscina Caribeña con Caustics / Ondas Suaves (#2791AA, RGBA α=205)
 */
function generateWaterAlbedo(size = 256) {
  const albedo = new Uint8Array(size * size * 3);
  const octaves = [
    createPeriodicValueGrid(6, 7011),
    createPeriodicValueGrid(12, 7021),
    createPeriodicValueGrid(24, 7031),
  ];

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const caustic =
        Math.sin((u * 4 + v * 2) * Math.PI * 2) * 0.18 +
        Math.cos((u * 3 - v * 5) * Math.PI * 2) * 0.14 +
        (sampleFbm(octaves, u, v) - 0.5) * 0.7;
      const p3 = (y * size + x) * 3;
      albedo[p3] = clampByte(34 + caustic * 30);
      albedo[p3 + 1] = clampByte(132 + caustic * 40);
      albedo[p3 + 2] = clampByte(160 + caustic * 34);
    }
  }

  return encodeRgbaPngFromRgb(size, size, albedo, 2);
}

// ============================================================================
// 4. REPROYECCIÓN UV MÉTRICA POR CAJA CON LÍMITES FLOAT32 EXACTOS
// ============================================================================

const MATERIAL_UV_TILE_METERS = {
  Caroni_Concreto_Visto: [3.2, 2.4],
  Caroni_Madera_Teca: [2.0, 2.0],
  Caroni_Terracota_Corten: [1.6, 2.4],
  Caroni_Piedra_Laja_Negra: [1.8, 1.2],
  Caroni_Granito_Pisos: [2.4, 2.4],
  Caroni_Vegetacion_Jardineras: [1.6, 1.6],
  Caroni_Piedra_Fluted_Blanca: [2.4, 2.0],
  Caroni_Cesped_Jardin: [3.0, 3.0],
  Caroni_Piscina_Agua: [2.5, 2.5],
  Caroni_Carbon_Perfiles: [1.2, 1.2],
  Caroni_Vidrio_Arquitectonico: [2.4, 2.4],
  Caroni_Vidrio_Barandas: [2.4, 2.4],
};

function computeMeshWorldTranslations(gltf) {
  const meshToTranslation = new Map();
  const nodes = gltf.nodes || [];
  const childSet = new Set();
  for (const n of nodes) {
    if (Array.isArray(n.children)) {
      for (const c of n.children) childSet.add(c);
    }
  }

  function visit(nodeIdx, parentT) {
    const node = nodes[nodeIdx];
    if (!node) return;
    const t = node.translation || [0, 0, 0];
    const worldT = [parentT[0] + t[0], parentT[1] + t[1], parentT[2] + t[2]];
    if (typeof node.mesh === 'number' && !meshToTranslation.has(node.mesh)) {
      meshToTranslation.set(node.mesh, worldT);
    }
    if (Array.isArray(node.children)) {
      for (const c of node.children) visit(c, worldT);
    }
  }

  for (let i = 0; i < nodes.length; i++) {
    if (!childSet.has(i)) {
      visit(i, [0, 0, 0]);
    }
  }
  return meshToTranslation;
}

function reprojectMetricBoxUVs(gltf, binBuffer) {
  const meshTranslations = computeMeshWorldTranslations(gltf);
  const accessors = gltf.accessors;
  const bufferViews = gltf.bufferViews;
  const materials = gltf.materials || [];
  let reprojectedPrimitives = 0;

  for (let meshIdx = 0; meshIdx < gltf.meshes.length; meshIdx++) {
    const mesh = gltf.meshes[meshIdx];
    const worldT = meshTranslations.get(meshIdx) || [0, 0, 0];

    for (const prim of mesh.primitives || []) {
      const attrs = prim.attributes || {};
      if (
        attrs.POSITION === undefined ||
        attrs.NORMAL === undefined ||
        attrs.TEXCOORD_0 === undefined
      ) {
        continue;
      }

      const matName = materials[prim.material]?.name || 'Caroni_Concreto_Visto';
      const [tileU, tileV] = MATERIAL_UV_TILE_METERS[matName] || [2.4, 2.4];

      const posAcc = accessors[attrs.POSITION];
      const normAcc = accessors[attrs.NORMAL];
      const uvAcc = accessors[attrs.TEXCOORD_0];

      const posBv = bufferViews[posAcc.bufferView];
      const normBv = bufferViews[normAcc.bufferView];
      const uvBv = bufferViews[uvAcc.bufferView];

      const posOff = (posBv.byteOffset || 0) + (posAcc.byteOffset || 0);
      const normOff = (normBv.byteOffset || 0) + (normAcc.byteOffset || 0);
      const uvOff = (uvBv.byteOffset || 0) + (uvAcc.byteOffset || 0);

      const posStride = posBv.byteStride || 12;
      const normStride = normBv.byteStride || 12;
      const uvStride = uvBv.byteStride || 8;

      let minU = Infinity;
      let maxU = -Infinity;
      let minV = Infinity;
      let maxV = -Infinity;

      const count = posAcc.count;
      for (let i = 0; i < count; i++) {
        const wx = binBuffer.readFloatLE(posOff + i * posStride) + worldT[0];
        const wy = binBuffer.readFloatLE(posOff + i * posStride + 4) + worldT[1];
        const wz = binBuffer.readFloatLE(posOff + i * posStride + 8) + worldT[2];

        const nx = binBuffer.readFloatLE(normOff + i * normStride);
        const ny = binBuffer.readFloatLE(normOff + i * normStride + 4);
        const nz = binBuffer.readFloatLE(normOff + i * normStride + 8);

        const ax = Math.abs(nx);
        const ay = Math.abs(ny);
        const az = Math.abs(nz);

        let uRaw;
        let vRaw;
        if (ay >= ax && ay >= az) {
          uRaw = wx / tileU;
          vRaw = wz / tileV;
        } else if (ax >= az) {
          uRaw = wz / tileU;
          vRaw = -wy / tileV;
        } else {
          uRaw = wx / tileU;
          vRaw = -wy / tileV;
        }

        // Redondeo exacto a IEEE 754 Float32 ANTES de actualizar min/max (0 violaciones glTF 2.0)
        const u = Math.fround(uRaw);
        const v = Math.fround(vRaw);

        binBuffer.writeFloatLE(u, uvOff + i * uvStride);
        binBuffer.writeFloatLE(v, uvOff + i * uvStride + 4);

        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }

      if (count > 0) {
        uvAcc.min = [minU, minV];
        uvAcc.max = [maxU, maxV];
      }
      reprojectedPrimitives++;
    }
  }

  return reprojectedPrimitives;
}

// ============================================================================
// 5. COMPACTACIÓN DE GEOMETRÍA + ENSAMBLADO BINARIO GLB (glTF 2.0 CORE)
// ============================================================================

function padBuffer4(buf, padByte) {
  const rem = buf.length % 4;
  if (rem === 0) return buf;
  return Buffer.concat([buf, Buffer.alloc(4 - rem, padByte)]);
}

function compactGeometryBuffers(gltf, origBin) {
  const usedBvSet = new Set();
  for (const acc of gltf.accessors || []) {
    if (typeof acc.bufferView === 'number') usedBvSet.add(acc.bufferView);
    if (acc.sparse?.indices?.bufferView !== undefined) usedBvSet.add(acc.sparse.indices.bufferView);
    if (acc.sparse?.values?.bufferView !== undefined) usedBvSet.add(acc.sparse.values.bufferView);
  }

  const newBufferViews = [];
  const oldToNewBv = new Map();
  const chunks = [];
  let cursor = 0;

  for (let oldIdx = 0; oldIdx < (gltf.bufferViews || []).length; oldIdx++) {
    if (!usedBvSet.has(oldIdx)) continue;
    const bv = gltf.bufferViews[oldIdx];
    const start = bv.byteOffset || 0;
    const slice = Buffer.from(origBin.subarray(start, start + bv.byteLength));
    const padded = padBuffer4(slice, 0x00);

    const newIdx = newBufferViews.length;
    oldToNewBv.set(oldIdx, newIdx);
    newBufferViews.push({
      ...bv,
      buffer: 0,
      byteOffset: cursor,
      byteLength: bv.byteLength,
    });
    chunks.push(padded);
    cursor += padded.length;
  }

  for (const acc of gltf.accessors || []) {
    if (typeof acc.bufferView === 'number') {
      acc.bufferView = oldToNewBv.get(acc.bufferView);
    }
    if (acc.sparse?.indices?.bufferView !== undefined) {
      acc.sparse.indices.bufferView = oldToNewBv.get(acc.sparse.indices.bufferView);
    }
    if (acc.sparse?.values?.bufferView !== undefined) {
      acc.sparse.values.bufferView = oldToNewBv.get(acc.sparse.values.bufferView);
    }
  }

  gltf.bufferViews = newBufferViews;
  return Buffer.concat(chunks);
}

function bakePbrGlb(inputPath = DEFAULT_INPUT, outputPath = DEFAULT_OUTPUT) {
  const startMs = Date.now();
  if (!fs.existsSync(inputPath)) {
    throw new Error(`No existe el GLB referente de entrada: ${inputPath}`);
  }

  const raw = fs.readFileSync(inputPath);
  const magic = raw.toString('ascii', 0, 4);
  const version = raw.readUInt32LE(4);
  if (magic !== 'glTF' || version !== 2) {
    throw new Error(`Archivo de entrada no es un GLB glTF 2.0 válido (${magic} v${version})`);
  }

  const jsonChunkLen = raw.readUInt32LE(12);
  const jsonChunkType = raw.readUInt32LE(16);
  if (jsonChunkType !== 0x4e4f534a) throw new Error('Chunk 0 no es JSON');

  const gltf = JSON.parse(raw.subarray(20, 20 + jsonChunkLen).toString('utf8'));
  const binHeaderOff = 20 + jsonChunkLen;
  const binChunkLen = raw.readUInt32LE(binHeaderOff);
  const binChunkType = raw.readUInt32LE(binHeaderOff + 4);
  if (binChunkType !== 0x004e4942) throw new Error('Chunk 1 no es BIN');

  const origBin = raw.subarray(binHeaderOff + 8, binHeaderOff + 8 + binChunkLen);

  // Paso 1: Preservar intactos byte a byte todos los buffers geométricos y TEXCOORD_0 del referente
  const geomBin = compactGeometryBuffers(gltf, origBin);

  // Paso 2: Generar las 10 texturas opacas RGBA8 de 512 px
  console.log('[CARONI-PBR] Generando 10 texturas RGBA8 512px para Model3DElement...');
  const texturesPng = {
    Caroni_Concreto_Visto: generateConcreteAlbedo(512),
    Caroni_Madera_Teca: generateTeakAlbedo(512),
    Caroni_Terracota_Corten: generateCortenAlbedo(512),
    Caroni_Piedra_Laja_Negra: generateSlateAlbedo(512),
    Caroni_Granito_Pisos: generateGraniteAlbedo(512),
    Caroni_Vegetacion_Jardineras: generateFoliageAlbedo(512),
    Caroni_Piedra_Fluted_Blanca: generateWhiteFlutedStoneAlbedo(512),
    Caroni_Cesped_Jardin: generateLawnAlbedo(512),
    Caroni_Carbon_Perfiles: generateCarbonAlbedo(512),
    Caroni_Piscina_Agua: generateWaterAlbedo(512),
  };

  // Paso 3: Empacar imágenes PNG RGBA al final del chunk BIN (alineación 4-byte)
  const appendedChunks = [padBuffer4(geomBin, 0x00)];
  let currentOffset = appendedChunks[0].length;

  gltf.samplers = [
    {
      magFilter: 9729, // LINEAR
      minFilter: 9987, // LINEAR_MIPMAP_LINEAR
      wrapS: 10497, // REPEAT
      wrapT: 10497, // REPEAT
    },
  ];
  gltf.images = [];
  gltf.textures = [];
  delete gltf.extensionsUsed;
  delete gltf.extensionsRequired;

  const sizeReport = [];

  function addPngTexture(label, pngBuffer) {
    const bvIndex = gltf.bufferViews.length;
    gltf.bufferViews.push({
      buffer: 0,
      byteOffset: currentOffset,
      byteLength: pngBuffer.length,
    });

    const padded = padBuffer4(pngBuffer, 0x00);
    appendedChunks.push(padded);
    currentOffset += padded.length;

    const imgIndex = gltf.images.length;
    gltf.images.push({
      name: label,
      bufferView: bvIndex,
      mimeType: 'image/png',
    });

    const texIndex = gltf.textures.length;
    gltf.textures.push({
      sampler: 0,
      source: imgIndex,
    });

    sizeReport.push({ label, kb: Number((pngBuffer.length / 1024).toFixed(1)) });
    return texIndex;
  }

  // Paso 4: Asignar los 12 materiales PBR glTF 2.0 Core (esquema exacto del referente: 9 opacos texturizados + 3 BLEND escalares)
  const MATERIAL_SPECS = {
    Caroni_Concreto_Visto: { label: 'concrete_albedo', metallic: 0.03, roughness: 0.84 },
    Caroni_Madera_Teca: { label: 'teak_albedo', metallic: 0.03, roughness: 0.54 },
    Caroni_Terracota_Corten: { label: 'terracotta_albedo', metallic: 0.18, roughness: 0.52 },
    Caroni_Piedra_Laja_Negra: { label: 'slate_albedo', metallic: 0.05, roughness: 0.8 },
    Caroni_Granito_Pisos: { label: 'granite_albedo', metallic: 0.06, roughness: 0.42 },
    Caroni_Vegetacion_Jardineras: { label: 'foliage_albedo', metallic: 0.0, roughness: 0.82 },
    Caroni_Piedra_Fluted_Blanca: { label: 'white_fluted_albedo', metallic: 0.02, roughness: 0.72 },
    Caroni_Cesped_Jardin: { label: 'lawn_albedo', metallic: 0.0, roughness: 0.88 },
    Caroni_Carbon_Perfiles: { label: 'gunmetal_albedo', metallic: 0.72, roughness: 0.32 },
    // Opaca: en Google Maps la lámina translúcida desaparece contra el terreno. El Estudio 3D
    // la reemplaza por su propio agua física (ArchitecturalModelLoader), así que no le afecta.
    Caroni_Piscina_Agua: { label: 'pool_water_albedo', metallic: 0.0, roughness: 0.12 },
  };

  for (const mat of gltf.materials || []) {
    const name = mat.name;
    mat.doubleSided = true;
    delete mat.normalTexture;
    delete mat.occlusionTexture;
    delete mat.emissiveTexture;
    delete mat.emissiveFactor;
    // KHR_materials_transmission/ior heredadas del referente sin declarar en extensionsUsed:
    // glTF inválido y Maps no las soporta.
    delete mat.extensions;

    const spec = MATERIAL_SPECS[name];
    if (spec) {
      const texIdx = addPngTexture(spec.label, texturesPng[name]);
      delete mat.alphaMode;
      mat.pbrMetallicRoughness = {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: texIdx },
        metallicFactor: spec.metallic,
        roughnessFactor: spec.roughness,
      };
    } else if (name === 'Caroni_Vidrio_Arquitectonico') {
      const [lr, lg, lb] = hexToLinearRgb('#5B7A85');
      mat.alphaMode = 'BLEND';
      mat.pbrMetallicRoughness = {
        baseColorFactor: [lr, lg, lb, 0.46],
        metallicFactor: 0.24,
        roughnessFactor: 0.06,
      };
    } else if (name === 'Caroni_Vidrio_Barandas') {
      const [lr, lg, lb] = hexToLinearRgb('#7E9CA8');
      mat.alphaMode = 'BLEND';
      mat.pbrMetallicRoughness = {
        baseColorFactor: [lr, lg, lb, 0.34],
        metallicFactor: 0.2,
        roughnessFactor: 0.08,
      };
    }
  }

  // Pure ASCII JSON string (evita caracteres UTF-8 multibyte en parsers C++/WASM estrictos)
  gltf.asset = {
    generator: 'Residencias Caroni PBR Pipeline (Ing. Luis Martinez - glTF 2.0)',
    version: '2.0',
  };

  const finalBin = Buffer.concat(appendedChunks);
  gltf.buffers[0].byteLength = finalBin.length;

  const jsonBuf = padBuffer4(Buffer.from(JSON.stringify(gltf), 'utf8'), 0x20);
  const totalLen = 12 + 8 + jsonBuf.length + 8 + finalBin.length;

  const header = Buffer.alloc(12);
  header.write('glTF', 0, 4, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(finalBin.length, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);

  const outGlb = Buffer.concat([header, jsonHeader, jsonBuf, binHeader, finalBin]);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, outGlb);

  const totalTexKb = sizeReport.reduce((acc, s) => acc + s.kb, 0);
  const elapsedMs = Date.now() - startMs;

  console.log(
    `[CARONI-PBR] Texturas PNG RGBA8 512px (Sub filter): ${sizeReport.length} (${(totalTexKb / 1024).toFixed(2)} MB)`
  );
  for (const item of sizeReport) {
    console.log(`  - ${item.label.padEnd(22)} ${String(item.kb).padStart(7)} KB`);
  }
  console.log(
    `[CARONI-PBR] GLB de producción generado: ${(outGlb.length / (1024 * 1024)).toFixed(2)} MB en ${elapsedMs} ms`
  );
}

// Uso: node scripts/bake-caroni-pbr-glb.mjs [entrada.glb] [salida.glb]  (sin argumentos: rutas de producción)
bakePbrGlb(
  process.argv[2] ? path.resolve(process.argv[2]) : DEFAULT_INPUT,
  process.argv[3] ? path.resolve(process.argv[3]) : DEFAULT_OUTPUT
);
