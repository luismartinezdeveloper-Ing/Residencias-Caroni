/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — AUDITORÍA AUTOMATIZADA DEL ACTIVO GLB PBR (glTF 2.0 CORE)
 * ============================================================================
 * Ingeniería de Software: Ing. Luis Martinez
 *
 * Verifica las puertas de calidad exigidas para Google Maps Model3DElement
 * y paridad con Studio 3D (Three.js):
 *  1. Integridad binaria glTF 2.0 (header, alineación 4-byte, firmas PNG RGBA válidas, 0 huérfanos)
 *  2. Cumplimiento estricto Google Maps Model3DElement (0 extensiones, sin normalTexture sin TANGENT)
 *  3. Cobertura cromática y texturizado PBR en los 12 materiales oficiales de Residencias Caroní
 *  4. Invarianza geométrica exacta frente al respaldo referente (nodos/mallas/vértices/bbox)
 *  5. Límites estrictos accessor.min <= valor <= accessor.max (0 violaciones Float32) y peso <= 4.5 MB
 * ============================================================================
 */

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = process.cwd();
// CARONI_GLB / CARONI_REF_GLB permiten auditar un candidato (p. ej. assets-source/build) sin tocar producción
const PROD_GLB_PATH = process.env.CARONI_GLB
  ? path.resolve(ROOT_DIR, process.env.CARONI_GLB)
  : path.join(ROOT_DIR, 'public', 'models', 'residencias_caroni_model.glb');
const REF_GLB_PATH = process.env.CARONI_REF_GLB
  ? path.resolve(ROOT_DIR, process.env.CARONI_REF_GLB)
  : path.join(ROOT_DIR, 'assets-source', 'models', 'residencias_caroni_model.reference-flat.glb');

interface GltfAccessor {
  bufferView?: number;
  byteOffset?: number;
  componentType: number;
  count: number;
  type: string;
  min?: number[];
  max?: number[];
}

interface GltfBufferView {
  buffer: number;
  byteOffset?: number;
  byteLength: number;
  byteStride?: number;
}

interface GltfDocument {
  asset: { version: string; generator?: string };
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  buffers: Array<{ byteLength: number }>;
  bufferViews: GltfBufferView[];
  accessors: GltfAccessor[];
  images?: Array<{ name?: string; mimeType?: string; bufferView?: number }>;
  textures?: Array<{ sampler?: number; source?: number; name?: string }>;
  samplers?: Array<{ magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number }>;
  materials: Array<{
    name: string;
    alphaMode?: string;
    doubleSided?: boolean;
    pbrMetallicRoughness?: {
      baseColorFactor?: number[];
      baseColorTexture?: { index: number };
      metallicFactor?: number;
      roughnessFactor?: number;
      metallicRoughnessTexture?: { index: number };
    };
    normalTexture?: { index: number; scale?: number };
    occlusionTexture?: { index: number; strength?: number };
  }>;
  nodes: Array<{ name?: string; mesh?: number; children?: number[]; translation?: number[] }>;
  meshes: Array<{
    name?: string;
    primitives: Array<{
      attributes: Record<string, number>;
      indices?: number;
      material?: number;
    }>;
  }>;
}

function parseGlb(filePath: string): {
  raw: Buffer;
  gltf: GltfDocument;
  bin: Buffer;
} {
  const raw = fs.readFileSync(filePath);
  expect(raw.toString('ascii', 0, 4)).toBe('glTF');
  expect(raw.readUInt32LE(4)).toBe(2);
  expect(raw.readUInt32LE(8)).toBe(raw.length);

  const jsonChunkLen = raw.readUInt32LE(12);
  expect(jsonChunkLen % 4).toBe(0);
  expect(raw.readUInt32LE(16)).toBe(0x4e4f534a);

  const gltf = JSON.parse(raw.subarray(20, 20 + jsonChunkLen).toString('utf8')) as GltfDocument;

  const binHeaderOff = 20 + jsonChunkLen;
  const binChunkLen = raw.readUInt32LE(binHeaderOff);
  expect(binChunkLen % 4).toBe(0);
  expect(raw.readUInt32LE(binHeaderOff + 4)).toBe(0x004e4942);

  const bin = raw.subarray(binHeaderOff + 8, binHeaderOff + 8 + binChunkLen);
  return { raw, gltf, bin };
}

function computePositionBounds(gltf: GltfDocument, bin: Buffer): {
  totalVertices: number;
  min: [number, number, number];
  max: [number, number, number];
} {
  let totalVertices = 0;
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  for (const mesh of gltf.meshes) {
    for (const prim of mesh.primitives) {
      const posAcc = gltf.accessors[prim.attributes.POSITION];
      const bv = gltf.bufferViews[posAcc.bufferView!];
      const off = (bv.byteOffset || 0) + (posAcc.byteOffset || 0);
      const stride = bv.byteStride || 12;
      totalVertices += posAcc.count;

      for (let i = 0; i < posAcc.count; i++) {
        const x = bin.readFloatLE(off + i * stride);
        const y = bin.readFloatLE(off + i * stride + 4);
        const z = bin.readFloatLE(off + i * stride + 8);
        if (x < min[0]) min[0] = x;
        if (y < min[1]) min[1] = y;
        if (z < min[2]) min[2] = z;
        if (x > max[0]) max[0] = x;
        if (y > max[1]) max[1] = y;
        if (z > max[2]) max[2] = z;
      }
    }
  }
  return { totalVertices, min, max };
}

describe('Auditoría Senior Engineer — GLB PBR Residencias Caroní (Model3DElement Ready)', () => {
  const prod = parseGlb(PROD_GLB_PATH);

  it('1. Integridad binaria glTF 2.0, 10 PNGs RGBA8 512px válidos (colorType 6), JSON ASCII puro y 0 huérfanos', () => {
    expect(prod.gltf.asset.version).toBe('2.0');
    expect(prod.gltf.buffers).toHaveLength(1);
    expect(prod.gltf.buffers[0].byteLength).toBe(prod.bin.length);

    const jsonLen = prod.raw.readUInt32LE(12);
    const jsonRawStr = prod.raw.subarray(20, 20 + jsonLen).toString('utf8');
    // JSON 100% ASCII puro para máxima compatibilidad con parsers C++/WASM
    expect(/[^\x20-\x7E]/.test(jsonRawStr)).toBe(false);

    const pngMagic = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const images = prod.gltf.images ?? [];
    expect(images.length).toBe(10);

    const referencedBvs = new Set<number>();
    for (const acc of prod.gltf.accessors) {
      if (typeof acc.bufferView === 'number') referencedBvs.add(acc.bufferView);
    }

    for (const img of images) {
      expect(img.mimeType).toBe('image/png');
      expect(typeof img.bufferView).toBe('number');
      referencedBvs.add(img.bufferView!);

      const bv = prod.gltf.bufferViews[img.bufferView!];
      expect(bv).toBeDefined();
      expect((bv.byteOffset || 0) % 4).toBe(0);
      const start = bv.byteOffset || 0;
      const slice = prod.bin.subarray(start, start + bv.byteLength);
      expect(slice.subarray(0, 8).equals(pngMagic)).toBe(true);
      // 512x512, 8-bit RGBA (colorType 6)
      expect(slice.readUInt32BE(16)).toBe(512);
      expect(slice.readUInt32BE(20)).toBe(512);
      expect(slice[24]).toBe(8);
      expect(slice[25]).toBe(6);
    }

    expect(referencedBvs.size).toBe(prod.gltf.bufferViews.length);
  });

  it('2. Cumplimiento estricto Google Maps Model3DElement (0 extensiones, sin normalTexture, sin textura en BLEND)', () => {
    expect(prod.gltf.extensionsUsed).toBeUndefined();
    expect(prod.gltf.extensionsRequired).toBeUndefined();

    const sampler = prod.gltf.samplers?.[0];
    expect(sampler).toBeDefined();
    expect(sampler?.wrapS).toBe(10497);
    expect(sampler?.wrapT).toBe(10497);
    expect(sampler?.minFilter).toBe(9987);
    expect(sampler?.magFilter).toBe(9729);

    for (const mat of prod.gltf.materials) {
      expect(mat.normalTexture).toBeUndefined();
      // Sin extensiones de material (transmission/ior): Maps no las soporta
      expect((mat as { extensions?: unknown }).extensions).toBeUndefined();
      if (mat.alphaMode === 'BLEND') {
        expect(mat.pbrMetallicRoughness?.baseColorTexture).toBeUndefined();
      }
    }
  });

  it('3. Cobertura cromática y texturizado calibrado en los 12 materiales arquitectónicos', () => {
    const byName = new Map(prod.gltf.materials.map((m) => [m.name, m]));

    const texturedMaterials = [
      'Caroni_Concreto_Visto',
      'Caroni_Madera_Teca',
      'Caroni_Terracota_Corten',
      'Caroni_Piedra_Laja_Negra',
      'Caroni_Granito_Pisos',
      'Caroni_Vegetacion_Jardineras',
      'Caroni_Piedra_Fluted_Blanca',
      'Caroni_Cesped_Jardin',
      'Caroni_Carbon_Perfiles',
      'Caroni_Piscina_Agua',
    ];

    for (const name of texturedMaterials) {
      const mat = byName.get(name);
      expect(mat, `Material faltante: ${name}`).toBeDefined();
      expect(mat?.pbrMetallicRoughness?.baseColorTexture?.index).toBeTypeOf('number');
    }

    // Agua opaca texturizada: la lámina translúcida desaparece contra el terreno de Google Maps
    const water = byName.get('Caroni_Piscina_Agua');
    expect(water?.alphaMode).toBeUndefined();

    const glassMain = byName.get('Caroni_Vidrio_Arquitectonico');
    const glassBalcony = byName.get('Caroni_Vidrio_Barandas');
    expect(glassMain?.alphaMode).toBe('BLEND');
    expect(glassBalcony?.alphaMode).toBe('BLEND');
    expect(glassMain?.pbrMetallicRoughness?.roughnessFactor).toBeLessThanOrEqual(0.08);
    expect(glassBalcony?.pbrMetallicRoughness?.roughnessFactor).toBeLessThanOrEqual(0.08);
  });

  it('4. Invarianza geométrica, UV y geodésica 1:1 respecto al respaldo referente', () => {
    expect(fs.existsSync(REF_GLB_PATH)).toBe(true);
    const ref = parseGlb(REF_GLB_PATH);

    expect(prod.gltf.nodes).toEqual(ref.gltf.nodes);
    expect(prod.gltf.meshes).toEqual(ref.gltf.meshes);
    expect(prod.gltf.accessors).toEqual(ref.gltf.accessors);
    expect(prod.gltf.materials.length).toBe(ref.gltf.materials.length);

    const refBounds = computePositionBounds(ref.gltf, ref.bin);
    const prodBounds = computePositionBounds(prod.gltf, prod.bin);

    expect(prodBounds.totalVertices).toBe(refBounds.totalVertices);
    for (let axis = 0; axis < 3; axis++) {
      expect(prodBounds.min[axis]).toBeCloseTo(refBounds.min[axis], 5);
      expect(prodBounds.max[axis]).toBeCloseTo(refBounds.max[axis], 5);
    }
  });

  it('5. Cero violaciones estrictas accessor.min/max en Float32 y peso < 4.5 MB', () => {
    const sizeMb = prod.raw.length / (1024 * 1024);
    expect(sizeMb).toBeLessThanOrEqual(4.5);

    // Validación estricta glTF 2.0: todo valor Float32 debe cumplir min[c] <= val <= max[c]
    let violations = 0;
    let firstViolation = '';
    for (let accIdx = 0; accIdx < prod.gltf.accessors.length; accIdx++) {
      const acc = prod.gltf.accessors[accIdx];
      if (acc.componentType !== 5126 || !acc.min || !acc.max) continue;
      const bv = prod.gltf.bufferViews[acc.bufferView!];
      const off = (bv.byteOffset || 0) + (acc.byteOffset || 0);
      const comps = acc.type === 'VEC3' ? 3 : acc.type === 'VEC2' ? 2 : 1;

      for (let i = 0; i < acc.count; i++) {
        for (let c = 0; c < comps; c++) {
          const val = prod.bin.readFloatLE(off + (i * comps + c) * 4);
          if (!Number.isFinite(val) || val < acc.min[c] || val > acc.max[c]) {
            violations++;
            if (!firstViolation) {
              firstViolation = `Accessor ${accIdx}[${i}][${c}] = ${val} fuera de [${acc.min[c]}, ${acc.max[c]}]`;
            }
          }
        }
      }
    }
    expect(violations, firstViolation).toBe(0);
  });

  it('6. Validador binario GLB acepta el activo de producción y rechaza redirecciones HTML de proxy', async () => {
    const { isValidGlbBinaryBuffer } = await import('../Progressive3DAssetPipeline');
    const prodArrayBuffer = prod.raw.buffer.slice(
      prod.raw.byteOffset,
      prod.raw.byteOffset + prod.raw.byteLength
    );
    expect(isValidGlbBinaryBuffer(prodArrayBuffer)).toBe(true);

    const htmlPayload = new TextEncoder().encode(
      '<!DOCTYPE html><html><head><title>Cookie Check</title></head><body>Redirecting...</body></html>'
    );
    expect(isValidGlbBinaryBuffer(htmlPayload.buffer)).toBe(false);
    expect(isValidGlbBinaryBuffer(new ArrayBuffer(8))).toBe(false);
  });

  it('7. GoogleMaps3DSiteView pasa una URL HTTPS directa a <Model3D> y nunca un esquema blob: (rechazado por maps3d.js)', () => {
    const viewPath = path.join(
      ROOT_DIR,
      'src',
      'components',
      'modals',
      '3d',
      'GoogleMaps3DSiteView.tsx'
    );
    const source = fs.readFileSync(viewPath, 'utf8');
    expect(source).not.toMatch(/resolveArchitecturalModelBlobUrl|createObjectURL|blobUrl/);
    expect(source).toContain('new URL(DEFAULT_ARCHITECTURAL_GLB_URL, window.location.origin).toString()');
    expect(source).toContain('src={modelSrc}');
  });

  it.skipIf(Boolean(process.env.CARONI_GLB))('8. DEFAULT_ARCHITECTURAL_GLB_URL termina estrictamente en .glb sin query string (?v=...) para el parser WASM de Maps 3D', async () => {
    const { DEFAULT_ARCHITECTURAL_GLB_URL } = await import('../Progressive3DAssetPipeline');
    expect(DEFAULT_ARCHITECTURAL_GLB_URL.endsWith('.glb')).toBe(true);
    expect(DEFAULT_ARCHITECTURAL_GLB_URL).not.toContain('?');
    expect(DEFAULT_ARCHITECTURAL_GLB_URL).not.toContain('#');

    const servedPath = path.join(ROOT_DIR, 'public', DEFAULT_ARCHITECTURAL_GLB_URL.replace(/^\//, ''));
    expect(fs.existsSync(servedPath)).toBe(true);
    expect(fs.readFileSync(servedPath).equals(prod.raw)).toBe(true);
  });
});
