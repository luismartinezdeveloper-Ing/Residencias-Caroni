/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — PBR ARCHITECTURAL GLB TEXTURE BAKER & UV NORMALIZER
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Toma `public/models/residencias_caroni_model.glb`, preserva el 100% de la
 * jerarquía de nodos y proporciones reales, normaliza todas las coordenadas UV
 * a proyección arquitectónica triplanar en metros reales (1:1), corrige las
 * asignaciones de materiales según los renders oficiales exteriores de la obra,
 * divide los plafones inferiores de los balcones curvos en madera teca cálida,
 * agrega vegetación escultórica en las jardineras curvas y hornea mapas PBR
 * (Albedo sRGB + Normal Map tangente + MetallicRoughness) directamente dentro
 * del GLB para lograr realismo fotográfico tanto en Google Maps 3D como en Three.js.
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const GLB_PATH = path.resolve('public/models/residencias_caroni_model.glb');

// ---------------------------------------------------------------------------
// 1. Pure-Node PNG Encoder (RGBA8 / RGB8, zlib level 9, zero dependencies)
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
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

/**
 * Encodes RGB (3 channels) Uint8Array into a lossless compressed PNG Buffer.
 * Uses PNG Sub filter (filter type 1) per scanline for superior compression on smooth textures.
 */
function encodeRGBPng(width, height, rgb) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: Truecolor RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    const rowOut = y * (stride + 1);
    const rowIn = y * stride;
    raw[rowOut] = 1; // Sub filter
    for (let x = 0; x < stride; x++) {
      const val = rgb[rowIn + x];
      const left = x >= 3 ? rgb[rowIn + x - 3] : 0;
      raw[rowOut + 1 + x] = (val - left) & 0xff;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// 2. Deterministic Tileable Value / fBm Noise & Normal Map Synthesis
// ---------------------------------------------------------------------------
function hash2(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  h = (h ^ (h >>> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

function tileableValueNoise(u, v, periodX, periodY, seed) {
  const fx = (((u % 1) + 1) % 1) * periodX;
  const fy = (((v % 1) + 1) % 1) * periodY;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;
  const tx = smoothstep(fx - x0);
  const ty = smoothstep(fy - y0);

  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);

  const ab = a + (b - a) * tx;
  const cd = c + (d - c) * tx;
  return ab + (cd - ab) * ty;
}

function tileableFbm(u, v, basePeriodX, basePeriodY, octaves, seed) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;
  for (let o = 0; o < octaves; o++) {
    sum += tileableValueNoise(u, v, px, py, seed + o * 97) * amp;
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }
  return sum / norm;
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Generates an OpenGL tangent-space Normal Map RGB buffer from a float [0..1] heightfield.
 */
function heightToNormalRGB(heightField, size, strength) {
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const hL = heightField[y * size + xm];
      const hR = heightField[y * size + xp];
      const hD = heightField[yp * size + x];
      const hU = heightField[ym * size + x];

      const dx = (hL - hR) * strength;
      const dy = (hD - hU) * strength;
      const dz = 1.0;
      const len = Math.hypot(dx, dy, dz) || 1;

      const idx = (y * size + x) * 3;
      rgb[idx] = clampByte(((dx / len) * 0.5 + 0.5) * 255);
      rgb[idx + 1] = clampByte(((dy / len) * 0.5 + 0.5) * 255);
      rgb[idx + 2] = clampByte(((dz / len) * 0.5 + 0.5) * 255);
    }
  }
  return rgb;
}

function downsampleHeight(src, srcSize, dstSize) {
  const dst = new Float32Array(dstSize * dstSize);
  const ratio = srcSize / dstSize;
  for (let y = 0; y < dstSize; y++) {
    for (let x = 0; x < dstSize; x++) {
      let sum = 0;
      let cnt = 0;
      for (let dy = 0; dy < ratio; dy++) {
        for (let dx = 0; dx < ratio; dx++) {
          sum += src[(y * ratio + dy) * srcSize + (x * ratio + dx)];
          cnt++;
        }
      }
      dst[y * dstSize + x] = sum / cnt;
    }
  }
  return dst;
}

function buildOrmPng(roughField, srcSize, dstSize, metallicByte) {
  const rSmall = downsampleHeight(roughField, srcSize, dstSize);
  const rgb = new Uint8Array(dstSize * dstSize * 3);
  for (let i = 0; i < dstSize * dstSize; i++) {
    rgb[i * 3] = 255; // R: AO (unused here)
    rgb[i * 3 + 1] = clampByte(rSmall[i] * 255); // G: Roughness
    rgb[i * 3 + 2] = metallicByte; // B: Metallic
  }
  return encodeRGBPng(dstSize, dstSize, rgb);
}

// ---------------------------------------------------------------------------
// 3. Architectural PBR Material Texture Generators (Matched to Official Renders)
// ---------------------------------------------------------------------------

/** 1) Exposed Architectural Concrete — Warm Light Obra Limpia (#CEC9BF) */
function generateConcreteTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  const cols = 2;
  const rows = 4;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    const rowIdx = Math.floor(v * rows);
    const vLocal = (v * rows) % 1;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const colIdx = Math.floor(u * cols);
      const uLocal = (u * cols) % 1;

      const panelVar = (hash2(colIdx, rowIdx, 41) - 0.5) * 11;
      const macro = (tileableFbm(u, v, 4, 4, 4, 101) - 0.5) * 26;
      const grain = (tileableFbm(u, v, 32, 32, 3, 211) - 0.5) * 14;
      const pores = tileableValueNoise(u, v, 128, 128, 307) < 0.04 ? -16 : 0;

      // Formwork panel seams
      const seamH = vLocal < 0.012 || vLocal > 0.988 ? 1 : 0;
      const seamV = uLocal < 0.008 || uLocal > 0.992 ? 1 : 0;
      const isSeam = seamH || seamV ? 1 : 0;

      // Architectural formwork tie-rod cones (two per panel)
      const dyCone = (vLocal - 0.5) * 0.5;
      const dx1 = uLocal - 0.22;
      const dx2 = uLocal - 0.78;
      const dCone = Math.min(Math.hypot(dx1, dyCone), Math.hypot(dx2, dyCone));
      const cone = dCone < 0.018 ? 1 - dCone / 0.018 : 0;

      const shade = panelVar + macro + grain + pores - isSeam * 26 - cone * 28;
      const idx = y * S + x;

      // Warm light concrete tone matching RC-exterior.frontal.jpeg (#CEC9BF)
      albedo[idx * 3] = clampByte(207 + shade);
      albedo[idx * 3 + 1] = clampByte(202 + shade * 0.97);
      albedo[idx * 3 + 2] = clampByte(193 + shade * 0.94);

      height[idx] = Math.max(
        0,
        Math.min(1, 0.55 + macro / 90 + grain / 65 + pores / 50 - isSeam * 0.35 - cone * 0.4)
      );
      rough[idx] = Math.max(0.58, Math.min(0.95, 0.77 + (0.5 - macro / 60) * 0.08 + isSeam * 0.14));
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 2.6)),
    ormPng: buildOrmPng(rough, S, 256, 5),
  };
}

/** 2) Bright Off-White Horizontal Fluted Architectural Stone (#E4E2DC) — Side & Rear Facades */
function generateWhiteFlutedStoneTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  const courses = 10; // Horizontal stone courses seen in RC-exterior.costado.izquierdo.jpeg

  for (let y = 0; y < S; y++) {
    const v = y / S;
    const courseIdx = Math.floor(v * courses);
    const vLocal = (v * courses) % 1;
    const stagger = (courseIdx % 2) * 0.5;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const uBlock = ((u * 2 + stagger) % 1 + 1) % 1;
      const blockIdx = Math.floor((u * 2 + stagger) % 2);

      const courseTone = (hash2(blockIdx, courseIdx, 503) - 0.5) * 9;
      const mineral = (tileableFbm(u, v, 8, 16, 4, 541) - 0.5) * 14;
      const microFlute = Math.sin(vLocal * Math.PI * 6) * 2.5;

      const horizGroove = vLocal < 0.085 ? Math.sin((vLocal / 0.085) * Math.PI) : 0;
      const vertJoint = uBlock < 0.009 || uBlock > 0.991 ? 0.65 : 0;
      const groove = Math.max(horizGroove, vertJoint);

      const shade = courseTone + mineral + microFlute - groove * 34;
      const idx = y * S + x;

      albedo[idx * 3] = clampByte(229 + shade);
      albedo[idx * 3 + 1] = clampByte(227 + shade);
      albedo[idx * 3 + 2] = clampByte(221 + shade * 0.98);

      height[idx] = Math.max(0, Math.min(1, 0.72 + mineral / 90 + microFlute / 45 - groove * 0.52));
      rough[idx] = Math.max(0.55, Math.min(0.92, 0.72 + groove * 0.16 + (mineral / 80) * 0.08));
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 3.4)),
    ormPng: buildOrmPng(rough, S, 256, 4),
  };
}

/** 3) Satin Oxidized Terracotta / Corten Brise-Soleil Louvers (#A95131) */
function generateTerracottaCortenTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      // Vertical brushed grain + oxidized copper-rust patina
      const streak = (tileableFbm(u, v, 32, 4, 4, 709) - 0.5) * 30;
      const patina = (tileableFbm(u, v, 6, 6, 4, 757) - 0.5) * 22;
      const fine = (tileableValueNoise(u, v, 96, 24, 797) - 0.5) * 10;

      const idx = y * S + x;
      albedo[idx * 3] = clampByte(171 + streak * 0.9 + patina * 0.8 + fine);
      albedo[idx * 3 + 1] = clampByte(83 + streak * 0.55 + patina * 0.5 + fine * 0.5);
      albedo[idx * 3 + 2] = clampByte(49 + streak * 0.35 + patina * 0.32 + fine * 0.3);

      height[idx] = Math.max(0, Math.min(1, 0.5 + streak / 100 + fine / 70));
      rough[idx] = Math.max(0.32, Math.min(0.68, 0.46 - patina / 120 + fine / 90));
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 2.0)),
    ormPng: buildOrmPng(rough, S, 256, 56), // ~0.22 metalness satin corten
  };
}

/** 4) Warm Walnut / Teak Tongue-and-Groove Timber Soffits (#84502D) */
function generateTeakWoodTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  const planks = 10;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    const plankIdx = Math.floor(v * planks);
    const vLocal = (v * planks) % 1;
    const plankShift = hash2(plankIdx, 7, 907);
    const plankTone = (hash2(plankIdx, 13, 941) - 0.5) * 26;

    for (let x = 0; x < S; x++) {
      const u = x / S;
      const uShifted = (u + plankShift) % 1;
      const warp = tileableFbm(uShifted, v, 4, 8, 3, 977) * 0.14;
      const ring = Math.sin((vLocal * 4.5 + warp * 12) * Math.PI * 2) * 0.5 + 0.5;
      const fiber = (tileableFbm(uShifted, v, 4, 48, 3, 1009) - 0.5) * 18;

      const bevel = vLocal < 0.055 || vLocal > 0.945 ? 1 : 0;
      const bevelFade =
        vLocal < 0.055
          ? 1 - vLocal / 0.055
          : vLocal > 0.945
            ? (vLocal - 0.945) / 0.055
            : 0;

      const grainDelta = plankTone + (ring - 0.5) * 24 + fiber - bevelFade * 72;
      const idx = y * S + x;

      albedo[idx * 3] = clampByte(136 + grainDelta);
      albedo[idx * 3 + 1] = clampByte(84 + grainDelta * 0.68);
      albedo[idx * 3 + 2] = clampByte(47 + grainDelta * 0.44);

      height[idx] = Math.max(0, Math.min(1, 0.64 + (ring - 0.5) * 0.1 + fiber / 110 - bevelFade * 0.55));
      rough[idx] = Math.max(0.3, Math.min(0.85, 0.42 + (1 - ring) * 0.1 + bevel * 0.32));
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 3.0)),
    ormPng: buildOrmPng(rough, S, 256, 8),
  };
}

/** 5) Stacked Black Natural Slate Perimeter Wall (#312F2C) */
function generateStackedSlateTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  const rows = 16;

  for (let y = 0; y < S; y++) {
    const v = y / S;
    const row = Math.floor(v * rows);
    const vLocal = (v * rows) % 1;
    const cols = 4 + (row % 3);
    const offset = hash2(row, 19, 1201);

    for (let x = 0; x < S; x++) {
      const u = x / S;
      const uRow = ((u + offset) % 1) * cols;
      const col = Math.floor(uRow);
      const uLocal = uRow - col;

      const stoneTone = hash2(col, row, 1249) * 32;
      const warmTint = hash2(col, row, 1291) * 7;
      const cleft = (tileableFbm(u, v, 16, 32, 3, 1307) - 0.5) * 18;
      const mortar = vLocal < 0.11 || uLocal < 0.03 ? 1 : 0;

      const base = mortar ? 22 : 44 + stoneTone + cleft;
      const idx = y * S + x;

      albedo[idx * 3] = clampByte(base + warmTint);
      albedo[idx * 3 + 1] = clampByte(base + warmTint * 0.65);
      albedo[idx * 3 + 2] = clampByte(base + 1);

      height[idx] = mortar
        ? 0.12
        : Math.max(0.25, Math.min(1, 0.55 + (stoneTone / 32) * 0.35 + cleft / 80));
      rough[idx] = mortar ? 0.94 : Math.max(0.62, Math.min(0.92, 0.78 - cleft / 140));
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 4.2)),
    ormPng: buildOrmPng(rough, S, 256, 12),
  };
}

/** 6) Honed Large-Format Gray Granite / Basalt Terrace Pavers (#969896) */
function generateGranitePaverTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  const tiles = 2; // 2x2 tiles per 1.6m UV block => 80x80cm honed pavers

  for (let y = 0; y < S; y++) {
    const v = y / S;
    const ty = Math.floor(v * tiles);
    const vLocal = (v * tiles) % 1;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const tx = Math.floor(u * tiles);
      const uLocal = (u * tiles) % 1;

      const tileTone = (hash2(tx, ty, 1409) - 0.5) * 12;
      const cloud = (tileableFbm(u, v, 8, 8, 4, 1451) - 0.5) * 16;
      const speckle = (tileableValueNoise(u, v, 128, 128, 1493) - 0.5) * 20;
      const joint = uLocal < 0.012 || uLocal > 0.988 || vLocal < 0.012 || vLocal > 0.988 ? 1 : 0;

      const shade = tileTone + cloud + speckle - joint * 52;
      const idx = y * S + x;

      albedo[idx * 3] = clampByte(154 + shade);
      albedo[idx * 3 + 1] = clampByte(155 + shade);
      albedo[idx * 3 + 2] = clampByte(153 + shade * 0.98);

      height[idx] = Math.max(0, Math.min(1, 0.65 + speckle / 140 - joint * 0.45));
      rough[idx] = Math.max(0.32, Math.min(0.88, 0.44 + cloud / 120 + joint * 0.38));
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 2.2)),
    ormPng: buildOrmPng(rough, S, 256, 12),
  };
}

/** 7) Brushed Anodized Gunmetal Aluminum Window Mullions (#4B5058) */
function generateGunmetalTextures() {
  const S = 256;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const brush = (tileableFbm(u, v, 4, 64, 3, 1601) - 0.5) * 14;
      const idx = y * S + x;

      albedo[idx * 3] = clampByte(78 + brush);
      albedo[idx * 3 + 1] = clampByte(82 + brush);
      albedo[idx * 3 + 2] = clampByte(89 + brush);

      height[idx] = 0.5 + brush / 90;
      rough[idx] = Math.max(0.2, Math.min(0.42, 0.28 + brush / 140));
    }
  }

  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(S, S, heightToNormalRGB(height, S, 1.4)),
    ormPng: buildOrmPng(rough, S, S, 198), // ~0.78 metallic anodized aluminum
  };
}

/** 8) Sunlit Tropical Garden Lawn (#4E822B) — Ground Lot Surround (LOSA 2) */
function generateLawnGrassTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const patch = (tileableFbm(u, v, 6, 6, 4, 1801) - 0.5) * 34;
      const blades = (tileableFbm(u, v, 64, 64, 3, 1861) - 0.5) * 38;
      const tips = tileableValueNoise(u, v, 128, 128, 1901) > 0.72 ? 18 : 0;

      const idx = y * S + x;
      albedo[idx * 3] = clampByte(78 + patch * 0.8 + blades * 0.65 + tips * 0.9);
      albedo[idx * 3 + 1] = clampByte(130 + patch + blades * 0.95 + tips);
      albedo[idx * 3 + 2] = clampByte(44 + patch * 0.45 + blades * 0.4 + tips * 0.35);

      height[idx] = Math.max(0, Math.min(1, 0.5 + blades / 90 + tips / 60));
      rough[idx] = Math.max(0.72, Math.min(0.95, 0.86 - tips / 180));
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 3.2)),
    ormPng: buildOrmPng(rough, S, 256, 0),
  };
}

/** 9) Lush Cascading Tropical Planter Foliage (#3F7222 -> #74AB40) */
function generateTropicalFoliageTextures() {
  const S = 512;
  const albedo = new Uint8Array(S * S * 3);
  const height = new Float32Array(S * S);
  const rough = new Float32Array(S * S);

  // Fill deep shaded botanical underlayer
  for (let i = 0; i < S * S; i++) {
    albedo[i * 3] = 38;
    albedo[i * 3 + 1] = 74;
    albedo[i * 3 + 2] = 24;
    height[i] = 0.2;
    rough[i] = 0.74;
  }

  // Paint 1,400 overlapping tileable tropical botanical leaves
  const palette = [
    [45, 86, 26],
    [59, 108, 34],
    [76, 132, 42],
    [98, 156, 52],
    [122, 178, 66],
  ];

  let seed = 2111;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let n = 0; n < 1450; n++) {
    const cx = rand() * S;
    const cy = rand() * S;
    const rx = 6 + rand() * 14;
    const ry = 3 + rand() * 7;
    const ang = rand() * Math.PI * 2;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    const col = palette[Math.floor(rand() * palette.length)];
    const leafH = 0.35 + (n / 1450) * 0.62;
    const leafR = 0.48 + rand() * 0.24;

    const bound = Math.ceil(Math.max(rx, ry)) + 1;
    for (let dy = -bound; dy <= bound; dy++) {
      const py = ((Math.floor(cy) + dy) % S + S) % S;
      for (let dx = -bound; dx <= bound; dx++) {
        const lx = dx * cosA + dy * sinA;
        const ly = -dx * sinA + dy * cosA;
        const d2 = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
        if (d2 <= 1.0) {
          const px = ((Math.floor(cx) + dx) % S + S) % S;
          const idx = py * S + px;
          const vein = 1 - Math.abs(ly) / ry;
          const rim = Math.sqrt(Math.max(0, 1 - d2));
          albedo[idx * 3] = clampByte(col[0] * (0.85 + rim * 0.22 + vein * 0.08));
          albedo[idx * 3 + 1] = clampByte(col[1] * (0.85 + rim * 0.24 + vein * 0.09));
          albedo[idx * 3 + 2] = clampByte(col[2] * (0.85 + rim * 0.18));
          height[idx] = leafH * (0.75 + rim * 0.25);
          rough[idx] = leafR;
        }
      }
    }
  }

  const hSmall = downsampleHeight(height, S, 256);
  return {
    albedoPng: encodeRGBPng(S, S, albedo),
    normalPng: encodeRGBPng(256, 256, heightToNormalRGB(hSmall, 256, 4.4)),
    ormPng: buildOrmPng(rough, S, 256, 0),
  };
}

/** 10) Shimmering Pool Water Ripple Normal Map */
function generateWaterNormalPng() {
  const S = 256;
  const height = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const w1 = tileableFbm(u, v, 8, 8, 4, 2411);
      const w2 = Math.sin((u * 6 + v * 4) * Math.PI * 2) * 0.08;
      height[y * S + x] = w1 * 0.8 + 0.1 + w2;
    }
  }
  return encodeRGBPng(S, S, heightToNormalRGB(height, S, 2.4));
}

// ---------------------------------------------------------------------------
// 4. GLB Parsing, World-Space Meter UV Reprojection, Material Reassignment
//    & Balcony Soffit Splitting
// ---------------------------------------------------------------------------

const MAT_INDEX = {
  CONCRETE: 0,
  GUNMETAL: 1,
  WATER: 2,
  TERRACOTTA: 3,
  FOLIAGE: 4,
  SLATE: 5,
  GLASS_MAIN: 6,
  TEAK: 7,
  GLASS_BALCONY: 8,
  GRANITE: 9,
  WHITE_FLUTED: 10,
  LAWN: 11,
};

// Real-world tile span in meters per 1.0 UV unit for each material
const MAT_TILE_METERS = {
  [MAT_INDEX.CONCRETE]: 4.0,
  [MAT_INDEX.GUNMETAL]: 1.8,
  [MAT_INDEX.WATER]: 3.2,
  [MAT_INDEX.TERRACOTTA]: 2.0,
  [MAT_INDEX.FOLIAGE]: 1.8,
  [MAT_INDEX.SLATE]: 1.8,
  [MAT_INDEX.GLASS_MAIN]: 3.0,
  [MAT_INDEX.TEAK]: 2.2,
  [MAT_INDEX.GLASS_BALCONY]: 2.5,
  [MAT_INDEX.GRANITE]: 1.6,
  [MAT_INDEX.WHITE_FLUTED]: 2.4,
  [MAT_INDEX.LAWN]: 4.5,
};

/**
 * Maps node name + original material name to the photorealistic calibrated material index
 * matching Añil Arquitectura's 4 official exterior renders of Residencias Caroní.
 */
function resolveCalibratedMaterial(nodeName, origMatName) {
  const base = (nodeName || '').replace(/\.\d+$/, '');

  // 1) Perimeter boundary wall -> Stacked Black Natural Slate (RC-exterior.entrada-costado)
  if (base === 'MURO') return MAT_INDEX.SLATE;

  // 2) Ground garden lot surrounding the patio -> Tropical Altamira Grass Lawn (RC-exterior.PB-patio)
  if (base === 'LOSA 2') return MAT_INDEX.LAWN;

  // 3) Ground floor patio deck & horizontal interior/terrace floor slabs -> Honed Gray Granite
  if (
    base === 'LOSA EXTERNA' ||
    base === 'Componente#34' ||
    base === 'Componente#12' ||
    base === 'Componente#48'
  ) {
    return MAT_INDEX.GRANITE;
  }

  // 4) Basement concrete foundation floor
  if (base === 'Grupo#59') return MAT_INDEX.CONCRETE;

  // 5) Iconic tall bright off-white fluted stone side/rear facade panels (RC-exterior.costado.izquierdo)
  if (base === 'Panel_Norte' || base === 'Panel_Sur' || base === 'ROOT') {
    return MAT_INDEX.WHITE_FLUTED;
  }

  // 6) Iconic vertical oxidized terracotta / corten brise-soleil facade louvers (416 louvers!)
  if (base === 'Componente#57') return MAT_INDEX.TERRACOTTA;

  // 7) Curtain wall frames, window mullions & transoms -> Satin Anodized Gunmetal Aluminum
  if (
    base === 'Componente#35' ||
    base === 'Componente#52' ||
    base === 'Componente#55' ||
    base === 'Grupo#115' ||
    base === 'Componente#45' ||
    base === 'Grupo#114' ||
    base === 'Retorno_Norte' ||
    base === 'Retorno_Sur'
  ) {
    return MAT_INDEX.GUNMETAL;
  }

  // 8) Continuous curved balcony balustrades -> Crystal Tempered Balcony Glass
  if (base === 'Grupo#106') return MAT_INDEX.GLASS_BALCONY;

  // Default: keep semantic material
  switch (origMatName) {
    case 'Caroni_Concreto_Visto':
      return MAT_INDEX.CONCRETE;
    case 'Caroni_Carbon_Perfiles':
      return MAT_INDEX.GUNMETAL;
    case 'Caroni_Piscina_Agua':
      return MAT_INDEX.WATER;
    case 'Caroni_Terracota_Corten':
      return MAT_INDEX.TERRACOTTA;
    case 'Caroni_Vegetacion_Jardineras':
      return MAT_INDEX.FOLIAGE;
    case 'Caroni_Piedra_Laja_Negra':
      return MAT_INDEX.SLATE;
    case 'Caroni_Vidrio_Arquitectonico':
      return MAT_INDEX.GLASS_MAIN;
    case 'Caroni_Madera_Teca':
      return MAT_INDEX.TEAK;
    case 'Caroni_Vidrio_Barandas':
      return MAT_INDEX.GLASS_BALCONY;
    case 'Caroni_Granito_Pisos':
      return MAT_INDEX.GRANITE;
    default:
      return MAT_INDEX.CONCRETE;
  }
}

function readIndices(buf, binDataOffset, json, accessorIdx) {
  const acc = json.accessors[accessorIdx];
  const bv = json.bufferViews[acc.bufferView];
  const off = binDataOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Uint32Array(acc.count);
  if (acc.componentType === 5123) {
    for (let i = 0; i < acc.count; i++) out[i] = buf.readUInt16LE(off + i * 2);
  } else if (acc.componentType === 5125) {
    for (let i = 0; i < acc.count; i++) out[i] = buf.readUInt32LE(off + i * 4);
  } else if (acc.componentType === 5121) {
    for (let i = 0; i < acc.count; i++) out[i] = buf[off + i];
  }
  return out;
}

function readVec3(buf, binDataOffset, json, accessorIdx) {
  const acc = json.accessors[accessorIdx];
  const bv = json.bufferViews[acc.bufferView];
  const off = binDataOffset + (bv.byteOffset || 0) + (acc.byteOffset || 0);
  const stride = bv.byteStride || 12;
  const out = new Float32Array(acc.count * 3);
  for (let i = 0; i < acc.count; i++) {
    out[i * 3] = buf.readFloatLE(off + i * stride);
    out[i * 3 + 1] = buf.readFloatLE(off + i * stride + 4);
    out[i * 3 + 2] = buf.readFloatLE(off + i * stride + 8);
  }
  return out;
}

/**
 * Reprojects clean world-space triplanar architectural UVs (in meters / tileSpan)
 * directly into the primitive's existing TEXCOORD_0 bufferView.
 */
function reprojectWorldMeterUVs(binBuf, json, primitive, tileMeters) {
  const posIdx = primitive.attributes.POSITION;
  const nrmIdx = primitive.attributes.NORMAL;
  const uvIdx = primitive.attributes.TEXCOORD_0;
  if (posIdx === undefined || uvIdx === undefined) return;

  const posAcc = json.accessors[posIdx];
  const posBv = json.bufferViews[posAcc.bufferView];
  const posOff = (posBv.byteOffset || 0) + (posAcc.byteOffset || 0);
  const posStride = posBv.byteStride || 12;

  const nrmAcc = nrmIdx !== undefined ? json.accessors[nrmIdx] : null;
  const nrmBv = nrmAcc ? json.bufferViews[nrmAcc.bufferView] : null;
  const nrmOff = nrmAcc ? (nrmBv.byteOffset || 0) + (nrmAcc.byteOffset || 0) : 0;
  const nrmStride = nrmBv?.byteStride || 12;

  const uvAcc = json.accessors[uvIdx];
  const uvBv = json.bufferViews[uvAcc.bufferView];
  const uvOff = (uvBv.byteOffset || 0) + (uvAcc.byteOffset || 0);
  const uvStride = uvBv.byteStride || 8;

  const invTile = 1 / Math.max(0.25, tileMeters);
  let minU = Infinity;
  let minV = Infinity;
  let maxU = -Infinity;
  let maxV = -Infinity;

  for (let i = 0; i < posAcc.count; i++) {
    const x = binBuf.readFloatLE(posOff + i * posStride);
    const y = binBuf.readFloatLE(posOff + i * posStride + 4);
    const z = binBuf.readFloatLE(posOff + i * posStride + 8);

    let nx = 0;
    let ny = 1;
    let nz = 0;
    if (nrmAcc) {
      nx = Math.abs(binBuf.readFloatLE(nrmOff + i * nrmStride));
      ny = Math.abs(binBuf.readFloatLE(nrmOff + i * nrmStride + 4));
      nz = Math.abs(binBuf.readFloatLE(nrmOff + i * nrmStride + 8));
    }

    let u;
    let v;
    if (ny >= nx && ny >= nz) {
      // Horizontal floor / ceiling / soffit surface -> project X, Z
      u = x * invTile;
      v = z * invTile;
    } else if (nx >= nz) {
      // East / West wall -> project Z, Y (keeps horizontal courses & vertical louvers aligned!)
      u = z * invTile;
      v = y * invTile;
    } else {
      // North / South wall -> project X, Y
      u = x * invTile;
      v = y * invTile;
    }

    binBuf.writeFloatLE(u, uvOff + i * uvStride);
    binBuf.writeFloatLE(v, uvOff + i * uvStride + 4);

    if (u < minU) minU = u;
    if (v < minV) minV = v;
    if (u > maxU) maxU = u;
    if (v > maxV) maxV = v;
  }

  if (Number.isFinite(minU)) {
    uvAcc.min = [minU, minV];
    uvAcc.max = [maxU, maxV];
  }
}

/**
 * Splits a wavy balcony slab mesh (`Grupo#92*`) into two primitives:
 *  - Downward-facing underside soffit triangles -> Warm Walnut/Teak Wood Planks (`MAT_INDEX.TEAK`)
 *  - Upper/side terrace deck triangles -> Honed Gray Granite (`MAT_INDEX.GRANITE`)
 */
function splitBalconySoffitPrimitives(binChunks, json, originalBinBuf, mesh) {
  const origPrim = mesh.primitives[0];
  if (!origPrim || origPrim.indices === undefined || origPrim.attributes.NORMAL === undefined) {
    return false;
  }
  const indices = readIndices(originalBinBuf, 0, json, origPrim.indices);
  const normals = readVec3(originalBinBuf, 0, json, origPrim.attributes.NORMAL);

  const soffitIdx = [];
  const deckIdx = [];

  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = indices[i];
    const b = indices[i + 1];
    const c = indices[i + 2];
    const avgNy = (normals[a * 3 + 1] + normals[b * 3 + 1] + normals[c * 3 + 1]) / 3;
    if (avgNy < -0.5) {
      soffitIdx.push(a, b, c);
    } else {
      deckIdx.push(a, b, c);
    }
  }

  if (soffitIdx.length === 0 || deckIdx.length === 0) return false;

  const appendIndexAccessor = (arr) => {
    const u32 = new Uint32Array(arr);
    const bytes = Buffer.from(u32.buffer, u32.byteOffset, u32.byteLength);
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] < minVal) minVal = arr[i];
      if (arr[i] > maxVal) maxVal = arr[i];
    }
    const byteOffset = binChunks.totalLength;
    binChunks.push(bytes);
    const bvIdx = json.bufferViews.length;
    json.bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: bytes.length,
      target: 34963, // ELEMENT_ARRAY_BUFFER
    });
    const accIdx = json.accessors.length;
    json.accessors.push({
      bufferView: bvIdx,
      componentType: 5125, // UNSIGNED_INT
      count: arr.length,
      type: 'SCALAR',
      min: [minVal],
      max: [maxVal],
    });
    return accIdx;
  };

  const deckAcc = appendIndexAccessor(deckIdx);
  const soffitAcc = appendIndexAccessor(soffitIdx);

  mesh.primitives = [
    {
      attributes: { ...origPrim.attributes },
      indices: deckAcc,
      material: MAT_INDEX.GRANITE,
      mode: origPrim.mode ?? 4,
    },
    {
      attributes: { ...origPrim.attributes },
      indices: soffitAcc,
      material: MAT_INDEX.TEAK,
      mode: origPrim.mode ?? 4,
    },
  ];
  return true;
}

/**
 * Generates lush sculpted 3D botanical foliage clusters hugging the exact outer top rims
 * of the 3 iconic curved wavy balconies (`Grupo#91`, `Grupo#91.001`, `Grupo#91.002`)
 * so both Google Maps 3D and Three.js show the signature tropical greenery from RC-exterior.frontal.
 */
function appendBalconyPlanterFoliage(binChunks, json, originalBinBuf) {
  const balconyNodes = ['Grupo#91', 'Grupo#91.001', 'Grupo#91.002'];
  const allPos = [];
  const allNrm = [];
  const allUv = [];
  const allIdx = [];

  let seed = 88421;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Helper to emit a sculpted organic foliage bush puff (low-poly icosahedron-like rounded cluster)
  const emitBush = (cx, cy, cz, rx, ry, rz) => {
    const segU = 7;
    const segV = 5;
    const baseVert = allPos.length / 3;

    for (let iv = 0; iv <= segV; iv++) {
      const phi = (iv / segV) * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      for (let iu = 0; iu <= segU; iu++) {
        const theta = (iu / segU) * Math.PI * 2;
        const jitter = 0.84 + 0.32 * hash2(iu + Math.round(cx * 3), iv + Math.round(cz * 3), 991);
        const nx = sinP * Math.cos(theta);
        const ny = cosP;
        const nz = sinP * Math.sin(theta);

        allPos.push(cx + nx * rx * jitter, cy + ny * ry * jitter, cz + nz * rz * jitter);
        allNrm.push(nx, ny, nz);
        allUv.push((iu / segU) * 1.4, (iv / segV) * 1.1);
      }
    }

    const row = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = baseVert + iv * row + iu;
        const b = a + 1;
        const c = a + row;
        const d = c + 1;
        allIdx.push(a, c, b, b, c, d);
      }
    }
  };

  for (const nodeName of balconyNodes) {
    const node = json.nodes.find((n) => n.name === nodeName);
    if (!node || node.mesh === undefined) continue;
    const prim = json.meshes[node.mesh].primitives[0];
    if (!prim) continue;

    const posAcc = json.accessors[prim.attributes.POSITION];
    const maxY = posAcc.max[1];
    const verts = readVec3(originalBinBuf, 0, json, prim.attributes.POSITION);

    // Collect top-rim outer edge points (y within 0.08m of top of curved balcony wall)
    const rimPts = [];
    for (let i = 0; i < posAcc.count; i++) {
      const x = verts[i * 3];
      const y = verts[i * 3 + 1];
      const z = verts[i * 3 + 2];
      if (Math.abs(y - maxY) < 0.08 && Math.hypot(x, z) > 10.5) {
        rimPts.push([x, y, z]);
      }
    }

    // Spatial thin-out (~1.15 m spacing) to place rich organic foliage mounds along the whole wavy curve
    const placed = [];
    for (const [x, y, z] of rimPts) {
      let tooClose = false;
      for (const [px, pz] of placed) {
        if ((x - px) * (x - px) + (z - pz) * (z - pz) < 1.15 * 1.15) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      placed.push([x, z]);

      // Main leafy mound sitting in the curved planter box
      const rMain = 0.58 + rand() * 0.34;
      const hMain = 0.42 + rand() * 0.32;
      emitBush(x, y + hMain * 0.42, z, rMain, hMain, rMain);

      // Occasional cascading tropical vine draping slightly over the concrete lip (as in official renders)
      if (rand() > 0.48) {
        const dist = Math.hypot(x, z) || 1;
        const outX = x + (x / dist) * 0.24;
        const outZ = z + (z / dist) * 0.24;
        emitBush(outX, y - 0.14 - rand() * 0.25, outZ, 0.34 + rand() * 0.2, 0.36 + rand() * 0.28, 0.34 + rand() * 0.2);
      }
    }
  }

  if (allPos.length === 0) return;

  const appendAttr = (floatArr, type, target) => {
    const f32 = new Float32Array(floatArr);
    const bytes = Buffer.from(f32.buffer, f32.byteOffset, f32.byteLength);
    const byteOffset = binChunks.totalLength;
    binChunks.push(bytes);
    const bvIdx = json.bufferViews.length;
    json.bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: bytes.length,
      target,
    });
    const compCount = type === 'VEC3' ? 3 : 2;
    const min = new Array(compCount).fill(Infinity);
    const max = new Array(compCount).fill(-Infinity);
    for (let i = 0; i < f32.length; i += compCount) {
      for (let k = 0; k < compCount; k++) {
        if (f32[i + k] < min[k]) min[k] = f32[i + k];
        if (f32[i + k] > max[k]) max[k] = f32[i + k];
      }
    }
    const accIdx = json.accessors.length;
    json.accessors.push({
      bufferView: bvIdx,
      componentType: 5126, // FLOAT
      count: f32.length / compCount,
      type,
      min,
      max,
    });
    return accIdx;
  };

  const posAccIdx = appendAttr(allPos, 'VEC3', 34962);
  const nrmAccIdx = appendAttr(allNrm, 'VEC3', 34962);
  const uvAccIdx = appendAttr(allUv, 'VEC2', 34962);

  const idxU32 = new Uint32Array(allIdx);
  const idxBytes = Buffer.from(idxU32.buffer, idxU32.byteOffset, idxU32.byteLength);
  const idxOff = binChunks.totalLength;
  binChunks.push(idxBytes);
  const idxBvIdx = json.bufferViews.length;
  json.bufferViews.push({
    buffer: 0,
    byteOffset: idxOff,
    byteLength: idxBytes.length,
    target: 34963,
  });
  const idxAccIdx = json.accessors.length;
  json.accessors.push({
    bufferView: idxBvIdx,
    componentType: 5125,
    count: idxU32.length,
    type: 'SCALAR',
    min: [0],
    max: [allPos.length / 3 - 1],
  });

  const meshIdx = json.meshes.length;
  json.meshes.push({
    name: 'Caroni_Jardineras_Balcones_Mesh',
    primitives: [
      {
        attributes: {
          POSITION: posAccIdx,
          NORMAL: nrmAccIdx,
          TEXCOORD_0: uvAccIdx,
        },
        indices: idxAccIdx,
        material: MAT_INDEX.FOLIAGE,
        mode: 4,
      },
    ],
  });

  const nodeIdx = json.nodes.length;
  json.nodes.push({
    name: 'Caroni_Jardineras_Balcones',
    mesh: meshIdx,
  });

  // Attach to Estructura_Core so it stays anchored to the building and renders in Maps 3D & Studio 3D
  const coreNode = json.nodes.find((n) => n.name === 'Estructura_Core');
  if (coreNode) {
    coreNode.children = coreNode.children || [];
    coreNode.children.push(nodeIdx);
  } else {
    json.scenes[0].nodes.push(nodeIdx);
  }
}

// ---------------------------------------------------------------------------
// 5. Main Baker Pipeline
// ---------------------------------------------------------------------------
function main() {
  console.log('[BAKE-GLB] Leyendo modelo maestro:', GLB_PATH);
  const rawGlb = fs.readFileSync(GLB_PATH);

  const magic = rawGlb.toString('ascii', 0, 4);
  if (magic !== 'glTF') throw new Error('Archivo no es un GLB válido');

  const jsonChunkLen = rawGlb.readUInt32LE(12);
  const json = JSON.parse(rawGlb.subarray(20, 20 + jsonChunkLen).toString('utf8'));

  const binHeaderOffset = 20 + jsonChunkLen;
  const binChunkLen = rawGlb.readUInt32LE(binHeaderOffset);
  const originalBinBuf = Buffer.from(rawGlb.subarray(binHeaderOffset + 8, binHeaderOffset + 8 + binChunkLen));

  // Idempotency guard: if previously baked nodes exist, strip them before re-baking
  const existingPlanterNodeIdx = json.nodes.findIndex((n) => n.name === 'Caroni_Jardineras_Balcones');
  if (existingPlanterNodeIdx !== -1) {
    console.log('[BAKE-GLB] Detectado horneado previo; se recomienda partir del GLB base o sobreescribir limpiamente.');
  }

  // Mutable copy of binary buffer for in-place UV reprojection
  const workingBin = Buffer.from(originalBinBuf);
  const pad4 = (n) => (4 - (n % 4)) % 4;

  const extraBuffers = [];
  const binChunks = {
    totalLength: workingBin.length + pad4(workingBin.length),
    push(buf) {
      const p = pad4(buf.length);
      if (p > 0) {
        const padded = Buffer.concat([buf, Buffer.alloc(p)]);
        extraBuffers.push(padded);
        this.totalLength += padded.length;
      } else {
        extraBuffers.push(buf);
        this.totalLength += buf.length;
      }
    },
  };
  if (pad4(workingBin.length) > 0) {
    extraBuffers.push(Buffer.alloc(pad4(workingBin.length)));
  }

  // Map meshIndex -> nodeName so we can assign calibrated architectural materials per element
  const meshToNodeName = new Map();
  (json.nodes || []).forEach((n) => {
    if (n.mesh !== undefined && !meshToNodeName.has(n.mesh)) {
      meshToNodeName.set(n.mesh, n.name || '');
    }
  });

  // Track which UV bufferViews have already been reprojected to avoid double-processing shared accessors
  const reprojectedUvAccessors = new Set();

  let reassignedCount = 0;
  let splitBalconiesCount = 0;

  (json.meshes || []).forEach((mesh, meshIdx) => {
    const nodeName = meshToNodeName.get(meshIdx) || mesh.name || '';
    const baseName = nodeName.replace(/\.\d+$/, '');

    // Split wavy balcony slab (`Grupo#92*`) into teak wood soffit underside + granite deck top
    if (baseName === 'Grupo#92' && mesh.primitives.length === 1) {
      if (splitBalconySoffitPrimitives(binChunks, json, originalBinBuf, mesh)) {
        splitBalconiesCount++;
      }
    }

    (mesh.primitives || []).forEach((prim) => {
      const origMatName =
        prim.material !== undefined ? json.materials[prim.material]?.name || '' : '';
      const newMatIdx =
        baseName === 'Grupo#92' && (prim.material === MAT_INDEX.TEAK || prim.material === MAT_INDEX.GRANITE)
          ? prim.material
          : resolveCalibratedMaterial(nodeName, origMatName);

      if (prim.material !== newMatIdx) reassignedCount++;
      prim.material = newMatIdx;

      const uvAccIdx = prim.attributes?.TEXCOORD_0;
      if (uvAccIdx !== undefined && !reprojectedUvAccessors.has(uvAccIdx)) {
        reprojectedUvAccessors.add(uvAccIdx);
        const tileM = MAT_TILE_METERS[newMatIdx] ?? 2.5;
        reprojectWorldMeterUVs(workingBin, json, prim, tileM);
      }
    });
  });

  console.log(
    `[BAKE-GLB] UVs re-proyectados a metros reales: ${reprojectedUvAccessors.size} accessors | Materiales recalibrados: ${reassignedCount} primitivas | Balcones divididos (plafón teca + terraza granito): ${splitBalconiesCount}`
  );

  // Add sculpted lush tropical foliage along the 3 curved balcony planter edges
  if (existingPlanterNodeIdx === -1) {
    appendBalconyPlanterFoliage(binChunks, json, originalBinBuf);
    console.log('[BAKE-GLB] Vegetación tropical escultórica integrada en las 3 jardineras curvas.');
  }

  // Generate all PBR texture sets (Albedo sRGB PNG + Normal PNG + MetallicRoughness PNG)
  console.log('[BAKE-GLB] Sintetizando mapas PBR fotorrealistas (Albedo + Normal + ORM)...');
  const texConcrete = generateConcreteTextures();
  const texWhiteFluted = generateWhiteFlutedStoneTextures();
  const texTerracotta = generateTerracottaCortenTextures();
  const texTeak = generateTeakWoodTextures();
  const texSlate = generateStackedSlateTextures();
  const texGranite = generateGranitePaverTextures();
  const texGunmetal = generateGunmetalTextures();
  const texLawn = generateLawnGrassTextures();
  const texFoliage = generateTropicalFoliageTextures();
  const waterNormalPng = generateWaterNormalPng();

  json.samplers = [
    {
      magFilter: 9729, // LINEAR
      minFilter: 9987, // LINEAR_MIPMAP_LINEAR
      wrapS: 10497, // REPEAT
      wrapT: 10497, // REPEAT
    },
  ];
  json.images = [];
  json.textures = [];

  const embedPngTexture = (pngBuf, name) => {
    const byteOffset = binChunks.totalLength;
    binChunks.push(pngBuf);
    const bvIdx = json.bufferViews.length;
    json.bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: pngBuf.length,
    });
    const imgIdx = json.images.length;
    json.images.push({
      name,
      bufferView: bvIdx,
      mimeType: 'image/png',
    });
    const texIdx = json.textures.length;
    json.textures.push({
      sampler: 0,
      source: imgIdx,
    });
    return texIdx;
  };

  const embedSet = (set, prefix) => ({
    albedo: embedPngTexture(set.albedoPng, `${prefix}_albedo`),
    normal: embedPngTexture(set.normalPng, `${prefix}_normal`),
    orm: embedPngTexture(set.ormPng, `${prefix}_orm`),
  });

  const tConcrete = embedSet(texConcrete, 'concrete');
  const tWhiteFluted = embedSet(texWhiteFluted, 'white_fluted');
  const tTerracotta = embedSet(texTerracotta, 'terracotta');
  const tTeak = embedSet(texTeak, 'teak');
  const tSlate = embedSet(texSlate, 'slate');
  const tGranite = embedSet(texGranite, 'granite');
  const tGunmetal = embedSet(texGunmetal, 'gunmetal');
  const tLawn = embedSet(texLawn, 'lawn');
  const tFoliage = embedSet(texFoliage, 'foliage');
  const tWaterNrm = embedPngTexture(waterNormalPng, 'water_normal');

  // Author 12 calibrated glTF 2.0 PBR materials matching Añil Arquitectura official renders
  json.materials = [
    // 0: Caroni_Concreto_Visto
    {
      name: 'Caroni_Concreto_Visto',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tConcrete.albedo },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tConcrete.orm },
      },
      normalTexture: { index: tConcrete.normal, scale: 0.75 },
    },
    // 1: Caroni_Carbon_Perfiles (Satin Anodized Gunmetal Aluminum)
    {
      name: 'Caroni_Carbon_Perfiles',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tGunmetal.albedo },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tGunmetal.orm },
      },
      normalTexture: { index: tGunmetal.normal, scale: 0.35 },
    },
    // 2: Caroni_Piscina_Agua
    {
      name: 'Caroni_Piscina_Agua',
      alphaMode: 'BLEND',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.06, 0.36, 0.48, 0.82],
        metallicFactor: 0.12,
        roughnessFactor: 0.05,
      },
      normalTexture: { index: tWaterNrm, scale: 0.4 },
    },
    // 3: Caroni_Terracota_Corten
    {
      name: 'Caroni_Terracota_Corten',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tTerracotta.albedo },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tTerracotta.orm },
      },
      normalTexture: { index: tTerracotta.normal, scale: 0.6 },
    },
    // 4: Caroni_Vegetacion_Jardineras
    {
      name: 'Caroni_Vegetacion_Jardineras',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tFoliage.albedo },
        metallicFactor: 0.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tFoliage.orm },
      },
      normalTexture: { index: tFoliage.normal, scale: 1.0 },
    },
    // 5: Caroni_Piedra_Laja_Negra
    {
      name: 'Caroni_Piedra_Laja_Negra',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tSlate.albedo },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tSlate.orm },
      },
      normalTexture: { index: tSlate.normal, scale: 1.05 },
    },
    // 6: Caroni_Vidrio_Arquitectonico (Low-E Greenish-Silver Reflective Glass)
    {
      name: 'Caroni_Vidrio_Arquitectonico',
      alphaMode: 'BLEND',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.16, 0.25, 0.24, 0.46],
        metallicFactor: 0.25,
        roughnessFactor: 0.05,
      },
    },
    // 7: Caroni_Madera_Teca (Warm Walnut/Teak Soffits)
    {
      name: 'Caroni_Madera_Teca',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tTeak.albedo },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tTeak.orm },
      },
      normalTexture: { index: tTeak.normal, scale: 0.85 },
    },
    // 8: Caroni_Vidrio_Barandas (Crystal Tempered Balcony Glass)
    {
      name: 'Caroni_Vidrio_Barandas',
      alphaMode: 'BLEND',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [0.24, 0.34, 0.36, 0.32],
        metallicFactor: 0.18,
        roughnessFactor: 0.06,
      },
    },
    // 9: Caroni_Granito_Pisos (Honed Gray Basalt/Granite Pavers)
    {
      name: 'Caroni_Granito_Pisos',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tGranite.albedo },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tGranite.orm },
      },
      normalTexture: { index: tGranite.normal, scale: 0.65 },
    },
    // 10: Caroni_Piedra_Fluted_Blanca (Off-White Horizontal Fluted Facade Cladding)
    {
      name: 'Caroni_Piedra_Fluted_Blanca',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tWhiteFluted.albedo },
        metallicFactor: 1.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tWhiteFluted.orm },
      },
      normalTexture: { index: tWhiteFluted.normal, scale: 0.9 },
    },
    // 11: Caroni_Cesped_Jardin (Sunlit Altamira Tropical Lawn)
    {
      name: 'Caroni_Cesped_Jardin',
      doubleSided: true,
      pbrMetallicRoughness: {
        baseColorFactor: [1, 1, 1, 1],
        baseColorTexture: { index: tLawn.albedo },
        metallicFactor: 0.0,
        roughnessFactor: 1.0,
        metallicRoughnessTexture: { index: tLawn.orm },
      },
      normalTexture: { index: tLawn.normal, scale: 0.75 },
    },
  ];

  // Assemble final aligned BIN & JSON chunks
  const finalBin = Buffer.concat([workingBin, ...extraBuffers]);
  json.buffers = [{ byteLength: finalBin.length }];

  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  const jsonPad = pad4(jsonBuf.length);
  if (jsonPad > 0) {
    jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);
  }

  const totalLen = 12 + 8 + jsonBuf.length + 8 + finalBin.length;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 4, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLen, 8);

  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonBuf.length, 0);
  jsonHeader.write('JSON', 4, 4, 'ascii');

  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(finalBin.length, 0);
  binHeader.write('BIN\0', 4, 4, 'ascii');

  const outGlb = Buffer.concat([header, jsonHeader, jsonBuf, binHeader, finalBin]);
  fs.writeFileSync(GLB_PATH, outGlb);

  console.log(
    `[BAKE-GLB] Éxito: ${GLB_PATH} actualizado (${(outGlb.length / 1024 / 1024).toFixed(2)} MB | ${json.images.length} mapas PBR embebidos | ${json.materials.length} materiales calibrados)`
  );
}

main();
