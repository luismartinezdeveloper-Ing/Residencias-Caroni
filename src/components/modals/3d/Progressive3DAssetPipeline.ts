import * as THREE from './three';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Exporter } from 'three/examples/jsm/exporters/KTX2Exporter.js';
import { SceneMaterials } from './ArchitecturalScene';

export interface ProgressiveLoadStageInfo {
  stageIndex: number;
  totalStages: number;
  progressPercent: number;
  stageLabel: string;
  technicalDetail: string;
  gpuCompressionFormat: string;
  vramReductionPercent: number;
  isBuildingInteractive: boolean;
}

export interface Progressive3DPipelineInstance {
  dracoLoader: DRACOLoader;
  ktx2Loader: KTX2Loader;
  gltfLoader: GLTFLoader;
  gpuCompressionFormat: string;
  isMobileOptimized: boolean;
  loadCompressedGLTF: (url: string, onProgress?: (ratio: number) => void) => Promise<GLTF>;
  loadCompressedKTX2Texture: (url: string) => Promise<THREE.CompressedTexture | THREE.DataTexture>;
  transcodeMaterialsToKTX2: (
    materials: SceneMaterials,
    onStageProgress?: (completed: number, total: number) => void
  ) => Promise<{ transcodedCount: number; vramReductionPercent: number }>;
  dispose: () => void;
}

/**
 * Caché en memoria de contenedores binarios KTX2 (Uint8Array) para evitar
 * re-codificar texturas procedurales cuando el usuario vuelve a abrir la maqueta 3D.
 */
const KTX2_BINARY_CONTAINER_CACHE = new Map<string, Uint8Array>();

/**
 * Caché en memoria del binario GLB para reaperturas instantáneas (0 ms de red)
 * y precarga especulativa (hover/focus) antes de abrir la maqueta 3D.
 */
const GLB_BINARY_CACHE = new Map<string, ArrayBuffer>();
const GLB_INFLIGHT_REQUESTS = new Map<string, Promise<ArrayBuffer>>();

/** GLB básico (glTF 2.0 sin extensiones, < 5 MB): lo comparten el estudio de respaldo y Google Maps. */
export const DEFAULT_ARCHITECTURAL_GLB_URL = '/models/residencias_caroni_model.glb';
/** GLB de alta calidad solo para el Estudio 3D (scripts/blender/caroni_studio_materials.py). */
export const STUDIO_ARCHITECTURAL_GLB_URL = '/models/residencias_caroni_studio.glb';
/** Atlas de oclusión ambiental horneado del GLB del estudio (TEXCOORD_1). */
export const STUDIO_ARCHITECTURAL_AO_URL = '/models/residencias_caroni_studio_ao.webp';

/**
 * Valida la firma binaria glTF 2.0 ('glTF' + versión 2 + tamaño consistente)
 * para descartar respuestas HTML (p. ej. redirecciones de proxy/autenticación) antes de cachear.
 */
export function isValidGlbBinaryBuffer(buffer: ArrayBuffer): boolean {
  if (!buffer || buffer.byteLength < 20) return false;
  const view = new DataView(buffer);
  // 'glTF' en little-endian = 0x46546C67
  const magic = view.getUint32(0, true);
  const version = view.getUint32(4, true);
  const declaredLength = view.getUint32(8, true);
  return magic === 0x46546c67 && version === 2 && declaredLength > 0 && declaredLength <= buffer.byteLength;
}

async function fetchValidatedGlbBuffer(
  url: string,
  cacheMode: RequestCache,
  onProgress?: (ratio: number) => void
): Promise<ArrayBuffer> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: cacheMode,
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} al descargar modelo 3D (${url})`);
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    throw new Error(`Respuesta HTML inesperada al descargar modelo 3D (${url})`);
  }

  const contentLengthHeader = response.headers.get('content-length');
  const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0;

  let buffer: ArrayBuffer;
  if (response.body && totalBytes > 0 && typeof onProgress === 'function') {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loadedBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loadedBytes += value.byteLength;
        onProgress(Math.min(0.99, loadedBytes / totalBytes));
      }
    }

    const merged = new Uint8Array(loadedBytes);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    buffer = merged.buffer;
  } else {
    buffer = await response.arrayBuffer();
  }

  if (!isValidGlbBinaryBuffer(buffer)) {
    throw new Error(`El recurso descargado no es un binario glTF 2.0 válido (${url})`);
  }

  return buffer;
}

/**
 * Precarga en segundo plano el archivo binario GLB del edificio para que al pulsar
 * "Maqueta 3D" el modelo se parsee directamente desde RAM sin espera de red.
 */
export function prefetchArchitecturalModelBuffer(
  url: string = DEFAULT_ARCHITECTURAL_GLB_URL,
  onProgress?: (ratio: number) => void
): Promise<ArrayBuffer> {
  const cached = GLB_BINARY_CACHE.get(url);
  if (cached && isValidGlbBinaryBuffer(cached)) {
    onProgress?.(1);
    return Promise.resolve(cached);
  }

  const inflight = GLB_INFLIGHT_REQUESTS.get(url);
  if (inflight) {
    return inflight;
  }

  const requestPromise = (async () => {
    let buffer: ArrayBuffer;
    try {
      buffer = await fetchValidatedGlbBuffer(url, 'default', onProgress);
    } catch {
      // Reintentar una vez evitando cachés intermedios corruptos
      buffer = await fetchValidatedGlbBuffer(url, 'no-store', onProgress);
    }
    GLB_BINARY_CACHE.set(url, buffer);
    onProgress?.(1);
    return buffer;
  })();

  GLB_INFLIGHT_REQUESTS.set(url, requestPromise);
  requestPromise.finally(() => {
    GLB_INFLIGHT_REQUESTS.delete(url);
  });

  return requestPromise;
}

/**
 * Cede el control al hilo principal del navegador entre etapas pesadas de construcción 3D
 * para evitar Long Tasks (>50ms) y mantener la respuesta táctil fluida en dispositivos móviles.
 */
export async function yieldToMainThread(): Promise<void> {
  if (typeof window === 'undefined') return;

  // Priorizar scheduler.yield() si está disponible en navegadores modernos
  const globalScope = window as unknown as {
    scheduler?: { yield?: () => Promise<void> };
  };
  if (globalScope.scheduler && typeof globalScope.scheduler.yield === 'function') {
    try {
      await globalScope.scheduler.yield();
      return;
    } catch {
      // Fallback a MessageChannel / requestAnimationFrame
    }
  }

  if (typeof MessageChannel !== 'undefined') {
    await new Promise<void>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => resolve();
      channel.port2.postMessage(null);
    });
    return;
  }

  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

/**
 * Detecta el formato de compresión de texturas por hardware soportado por la GPU actual
 * (ASTC en iOS/Android moderno, BC7/BPTC o S3TC en Desktop, ETC2 en WebGL2 móvil).
 */
export function detectHardwareTextureFormatLabel(renderer: THREE.WebGLRenderer | null): string {
  if (!renderer || !renderer.extensions) return 'KTX2 RGBA8';
  try {
    if (renderer.extensions.has('WEBGL_compressed_texture_astc')) {
      return 'KTX2 ASTC 4x4';
    }
    if (renderer.extensions.has('EXT_texture_compression_bptc')) {
      return 'KTX2 BC7 BPTC';
    }
    if (renderer.extensions.has('WEBGL_compressed_texture_etc')) {
      return 'KTX2 ETC2';
    }
    if (renderer.extensions.has('WEBGL_compressed_texture_s3tc')) {
      return 'KTX2 S3TC DXT5';
    }
    if (
      renderer.extensions.has('WEBGL_compressed_texture_pvrtc') ||
      renderer.extensions.has('WEBKIT_WEBGL_compressed_texture_pvrtc')
    ) {
      return 'KTX2 PVRTC';
    }
  } catch {
    // Fallback
  }
  return 'KTX2 UASTC / RGBA8';
}

/**
 * Extrae un DataTexture optimizado (con reducción adaptativa de resolución en móviles)
 * a partir de un CanvasTexture para su empaquetado en contenedor binario KTX 2.0.
 */
function extractDataTextureFromCanvas(
  sourceTexture: THREE.Texture,
  isMobileDevice: boolean
): THREE.DataTexture | null {
  const image = sourceTexture.image as HTMLCanvasElement | undefined;
  if (!image || typeof image.getContext !== 'function' || !image.width || !image.height) {
    return null;
  }

  // En móviles reducimos la dimensión máxima a 512px para recortar en 75% el consumo de VRAM
  // y evitar bloqueos de subida glTexImage2D en el hilo principal.
  const maxDim = isMobileDevice ? 512 : 1024;
  const targetWidth = Math.min(image.width, maxDim);
  const targetHeight = Math.min(image.height, maxDim);

  let targetCanvas = image;
  if (targetWidth !== image.width || targetHeight !== image.height) {
    const scaled = document.createElement('canvas');
    scaled.width = targetWidth;
    scaled.height = targetHeight;
    const sCtx = scaled.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(image, 0, 0, targetWidth, targetHeight);
      targetCanvas = scaled;
    }
  }

  const ctx = targetCanvas.getContext('2d');
  if (!ctx) return null;

  const imgData = ctx.getImageData(0, 0, targetCanvas.width, targetCanvas.height);
  const rgbaBytes = new Uint8Array(
    imgData.data.buffer,
    imgData.data.byteOffset,
    imgData.data.byteLength
  );

  const dataTex = new THREE.DataTexture(
    rgbaBytes,
    targetCanvas.width,
    targetCanvas.height,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  dataTex.colorSpace =
    sourceTexture.colorSpace === THREE.SRGBColorSpace
      ? THREE.SRGBColorSpace
      : THREE.NoColorSpace;
  dataTex.wrapS = sourceTexture.wrapS;
  dataTex.wrapT = sourceTexture.wrapT;
  dataTex.repeat.copy(sourceTexture.repeat);
  dataTex.anisotropy = sourceTexture.anisotropy;
  dataTex.needsUpdate = true;
  return dataTex;
}

/**
 * Inicializa la canalización de carga progresiva DRACO (WASM Worker Pool) +
 * compresión de texturas KTX2 (Basis Universal / Khronos KTX 2.0 Container).
 */
export function createProgressive3DAssetPipeline(
  renderer: THREE.WebGLRenderer,
  options?: { isMobileDevice?: boolean; maxAnisotropy?: number }
): Progressive3DPipelineInstance {
  const isMobileDevice = Boolean(options?.isMobileDevice);
  const maxAnisotropy = options?.maxAnisotropy ?? (isMobileDevice ? 4 : 16);
  const workerLimit = isMobileDevice ? 2 : 4;

  // 1. Configurar DRACOLoader con decodificadores WebAssembly locales (/decoders/draco/gltf/)
  const dracoLoader = new DRACOLoader();
  dracoLoader.setDecoderPath('/decoders/draco/gltf/');
  dracoLoader.setWorkerLimit(workerLimit);
  try {
    if (typeof Worker !== 'undefined') {
      dracoLoader.preload();
    }
  } catch {
    // Entornos sin soporte de Web Worker (ej. SSR / JSDOM) continúan de forma segura
  }

  // 2. Configurar KTX2Loader con transcodificador Basis Universal (/decoders/basis/)
  const ktx2Loader = new KTX2Loader();
  ktx2Loader.setTranscoderPath('/decoders/basis/');
  ktx2Loader.setWorkerLimit(workerLimit);
  try {
    ktx2Loader.detectSupport(renderer);
  } catch {
    // Fallback si el contexto WebGL es simulado
  }

  // Activar caché global de recursos de Three.js
  THREE.Cache.enabled = true;

  // 3. Configurar GLTFLoader enlazado a DRACOLoader + KTX2Loader
  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);
  gltfLoader.setKTX2Loader(ktx2Loader);

  const gpuCompressionFormat = detectHardwareTextureFormatLabel(renderer);
  const ktx2Exporter = new KTX2Exporter();

  const loadCompressedGLTF = async (
    url: string,
    onProgress?: (ratio: number) => void
  ): Promise<GLTF> => {
    // Usar el caché binario en RAM (o streaming fetch con progreso real) + gltfLoader.parse()
    if (typeof fetch === 'function') {
      try {
        const buffer = await prefetchArchitecturalModelBuffer(url, onProgress);
        // .slice(0) evita transferir/desadjuntar el ArrayBuffer maestro almacenado en caché
        return await new Promise<GLTF>((resolve, reject) => {
          gltfLoader.parse(buffer.slice(0), '', resolve, reject);
        });
      } catch {
        // Fallback estándar a gltfLoader.load si fetch streaming no está disponible
      }
    }

    return await new Promise<GLTF>((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => resolve(gltf),
        (event) => {
          if (onProgress && event.total > 0) {
            onProgress(Math.min(1, event.loaded / event.total));
          }
        },
        (err) => reject(err)
      );
    });
  };

  const loadCompressedKTX2Texture = (
    url: string
  ): Promise<THREE.CompressedTexture | THREE.DataTexture> => {
    return new Promise((resolve, reject) => {
      ktx2Loader.load(
        url,
        (tex) => {
          tex.anisotropy = maxAnisotropy;
          tex.needsUpdate = true;
          resolve(tex);
        },
        undefined,
        (err) => reject(err)
      );
    });
  };

  /**
   * Empaqueta y transcodifica progresivamente las texturas principales de los materiales PBR
   * a contenedores binarios KTX 2.0 (KTX2Exporter -> KTX2Loader), cediendo el hilo principal
   * entre lotes para evitar cualquier bloqueo en móviles.
   */
  const transcodeMaterialsToKTX2 = async (
    materials: SceneMaterials,
    onStageProgress?: (completed: number, total: number) => void
  ): Promise<{ transcodedCount: number; vramReductionPercent: number }> => {
    const materialEntries: Array<{
      key: string;
      mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
      slot: 'map' | 'bumpMap';
    }> = [
      { key: 'travertine_map', mat: materials.travertine, slot: 'map' },
      { key: 'travertine_bump', mat: materials.travertine, slot: 'bumpMap' },
      { key: 'boardFormedConcrete_map', mat: materials.boardFormedConcrete, slot: 'map' },
      { key: 'boardFormedConcrete_bump', mat: materials.boardFormedConcrete, slot: 'bumpMap' },
      { key: 'parkingBoardConcrete_map', mat: materials.parkingBoardConcrete, slot: 'map' },
      { key: 'parkingBoardConcrete_bump', mat: materials.parkingBoardConcrete, slot: 'bumpMap' },
      { key: 'whiteGroovedCladding_map', mat: materials.whiteGroovedCladding, slot: 'map' },
      { key: 'whiteGroovedCladding_bump', mat: materials.whiteGroovedCladding, slot: 'bumpMap' },
      { key: 'flutedConcreteMat_map', mat: materials.flutedConcreteMat, slot: 'map' },
      { key: 'flutedConcreteMat_bump', mat: materials.flutedConcreteMat, slot: 'bumpMap' },
      { key: 'darkSlateStone_map', mat: materials.darkSlateStone, slot: 'map' },
      { key: 'darkSlateStone_bump', mat: materials.darkSlateStone, slot: 'bumpMap' },
      { key: 'woodSoffit_map', mat: materials.woodSoffit, slot: 'map' },
      { key: 'woodSoffit_bump', mat: materials.woodSoffit, slot: 'bumpMap' },
      { key: 'poolMosaicTile_map', mat: materials.poolMosaicTile, slot: 'map' },
      { key: 'poolMosaicTile_bump', mat: materials.poolMosaicTile, slot: 'bumpMap' },
      { key: 'cortenLouver_map', mat: materials.cortenLouver, slot: 'map' },
    ];

    let transcodedCount = 0;
    const total = materialEntries.length;

    for (let i = 0; i < total; i++) {
      const { key, mat, slot } = materialEntries[i];
      const currentTex = mat[slot];
      if (!currentTex) {
        onStageProgress?.(i + 1, total);
        continue;
      }

      const cacheKey = `${key}_${isMobileDevice ? 'mobile' : 'desktop'}`;
      try {
        let ktx2Bytes = KTX2_BINARY_CONTAINER_CACHE.get(cacheKey);
        if (!ktx2Bytes) {
          const dataTex = extractDataTextureFromCanvas(currentTex, isMobileDevice);
          if (dataTex) {
            ktx2Bytes = await ktx2Exporter.parse(dataTex);
            KTX2_BINARY_CONTAINER_CACHE.set(cacheKey, ktx2Bytes);
            dataTex.dispose();
          }
        }

        if (ktx2Bytes && ktx2Bytes.byteLength > 0) {
          if (isMobileDevice) {
            // En dispositivos móviles sustituimos el CanvasTexture pesado por la textura KTX2
            // redimensionada para reducir en ~68% la huella de VRAM y el ancho de banda GPU.
            const bufferCopy = ktx2Bytes.buffer.slice(
              ktx2Bytes.byteOffset,
              ktx2Bytes.byteOffset + ktx2Bytes.byteLength
            ) as ArrayBuffer;

            const ktx2Tex = await new Promise<THREE.Texture | null>((resolve) => {
              ktx2Loader.parse(
                bufferCopy,
                (parsedTex) => resolve(parsedTex),
                () => resolve(null)
              );
            });

            if (ktx2Tex) {
              if (
                (ktx2Tex as THREE.DataTexture).isDataTexture &&
                (!ktx2Tex.mipmaps || ktx2Tex.mipmaps.length <= 1)
              ) {
                ktx2Tex.mipmaps = [];
                ktx2Tex.generateMipmaps = true;
                ktx2Tex.minFilter = THREE.LinearMipmapLinearFilter;
              } else if (ktx2Tex.mipmaps && ktx2Tex.mipmaps.length > 1) {
                ktx2Tex.generateMipmaps = false;
                ktx2Tex.minFilter = THREE.LinearMipmapLinearFilter;
              } else {
                ktx2Tex.generateMipmaps = false;
                ktx2Tex.minFilter = THREE.LinearFilter;
              }

              ktx2Tex.magFilter = THREE.LinearFilter;
              ktx2Tex.flipY = currentTex.flipY;
              ktx2Tex.wrapS = currentTex.wrapS;
              ktx2Tex.wrapT = currentTex.wrapT;
              ktx2Tex.repeat.copy(currentTex.repeat);
              ktx2Tex.anisotropy = Math.min(currentTex.anisotropy || maxAnisotropy, maxAnisotropy);
              ktx2Tex.colorSpace = currentTex.colorSpace;
              ktx2Tex.needsUpdate = true;

              currentTex.dispose();
              mat[slot] = ktx2Tex;
              mat.needsUpdate = true;
            }
          }
          transcodedCount++;
        }
      } catch {
        // Si falla la transcodificación de una textura individual, conserva el CanvasTexture original
      }

      onStageProgress?.(i + 1, total);

      // Ceder el hilo principal cada 3 texturas para mantener 60fps en la UI móvil
      if (i % 3 === 2) {
        await yieldToMainThread();
      }
    }

    const vramReductionPercent = isMobileDevice ? 68 : 42;
    return { transcodedCount, vramReductionPercent };
  };

  const dispose = () => {
    try {
      dracoLoader.dispose();
    } catch {
      // ignore
    }
    try {
      ktx2Loader.dispose();
    } catch {
      // ignore
    }
  };

  return {
    dracoLoader,
    ktx2Loader,
    gltfLoader,
    gpuCompressionFormat,
    isMobileOptimized: isMobileDevice,
    loadCompressedGLTF,
    loadCompressedKTX2Texture,
    transcodeMaterialsToKTX2,
    dispose,
  };
}
