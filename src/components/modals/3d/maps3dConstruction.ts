import {
  GLB_ABOVE_GROUND_HEIGHT_AT_UNIT_SCALE,
  GLB_PARCEL_HULL_XZ,
  METERS_PER_DEG_LAT,
} from './maps3dSiteData';

export type ConstructionStageId = 'idle' | 'site_prep' | 'structure' | 'finishing' | 'completed';

export interface ConstructionLevelSpec {
  id: string;
  labelEs: string;
  labelEn: string;
  altitudeMeters: number;
  footprintScale: number;
}

/**
 * Los 5 niveles arquitectónicos reales de Residencias Caroní (en metros sobre rasante de Transversal 8).
 * Se apilan progresivamente como losas translúcidas con cotas doradas durante la fase estructural.
 */
export const CONSTRUCTION_LEVELS: ReadonlyArray<ConstructionLevelSpec> = [
  {
    id: 'jardin',
    labelEs: 'Nivel Jardín',
    labelEn: 'Garden Level',
    altitudeMeters: 3.2,
    footprintScale: 0.78,
  },
  {
    id: 'nivel-1',
    labelEs: 'Nivel 1 · Residencias',
    labelEn: 'Level 1 · Residences',
    altitudeMeters: 8.2,
    footprintScale: 0.74,
  },
  {
    id: 'nivel-2',
    labelEs: 'Nivel 2 · Terrazas',
    labelEn: 'Level 2 · Terraces',
    altitudeMeters: 13.2,
    footprintScale: 0.74,
  },
  {
    id: 'nivel-3',
    labelEs: 'Nivel 3 · Mirador',
    labelEn: 'Level 3 · Overlook',
    altitudeMeters: 18.2,
    footprintScale: 0.7,
  },
  {
    id: 'penthouse',
    labelEs: 'Corona Penthouse',
    labelEn: 'Penthouse Crown',
    altitudeMeters: 23.8,
    footprintScale: 0.62,
  },
];

/** Duraciones calibradas para una secuencia arquitectónica total de 3.6 s en caché cálida */
export const CONSTRUCTION_SITE_PREP_MS = 900;
export const CONSTRUCTION_STRUCTURE_MS = 1400;
export const CONSTRUCTION_FINISHING_MS = 1300;
export const CONSTRUCTION_TOTAL_NOMINAL_MS =
  CONSTRUCTION_SITE_PREP_MS + CONSTRUCTION_STRUCTURE_MS + CONSTRUCTION_FINISHING_MS; // 3600 ms

export interface ConstructionProgressSnapshot {
  stage: ConstructionStageId;
  visibleLevelsCount: number;
  currentElevationM: number;
  progressPercent: number;
  finishingRatio: number;
  waitingForModel: boolean;
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

/**
 * Calcula de forma determinista el estado de la coreografía constructiva en función de:
 * - `elapsedMs`: milisegundos transcurridos desde el inicio de la secuencia sobre el terreno.
 * - `finishingElapsedMs`: milisegundos transcurridos desde que se activó la fase de cierre (null si aún no comienza).
 * - `isModelReady`: si el binario .glb ya descargó y está decodificado en WebGL.
 */
export function computeConstructionSnapshot(
  elapsedMs: number,
  finishingElapsedMs: number | null,
  isModelReady: boolean,
  finalHeightMeters: number = GLB_ABOVE_GROUND_HEIGHT_AT_UNIT_SCALE
): ConstructionProgressSnapshot {
  const safeElapsed = Math.max(0, elapsedMs);

  if (finishingElapsedMs !== null) {
    const rawRatio = Math.max(0, Math.min(1, finishingElapsedMs / CONSTRUCTION_FINISHING_MS));
    if (rawRatio >= 1) {
      return {
        stage: 'completed',
        visibleLevelsCount: CONSTRUCTION_LEVELS.length,
        currentElevationM: Math.round(finalHeightMeters * 10) / 10,
        progressPercent: 100,
        finishingRatio: 1,
        waitingForModel: false,
      };
    }
    const eased = easeOutCubic(rawRatio);
    const startElev = CONSTRUCTION_LEVELS[CONSTRUCTION_LEVELS.length - 1].altitudeMeters;
    const currentElev = startElev + (finalHeightMeters - startElev) * eased;
    return {
      stage: 'finishing',
      visibleLevelsCount: CONSTRUCTION_LEVELS.length,
      currentElevationM: Math.round(currentElev * 10) / 10,
      progressPercent: Math.min(99, Math.round(68 + eased * 31)),
      finishingRatio: eased,
      waitingForModel: false,
    };
  }

  if (safeElapsed < CONSTRUCTION_SITE_PREP_MS) {
    const t = safeElapsed / CONSTRUCTION_SITE_PREP_MS;
    return {
      stage: 'site_prep',
      visibleLevelsCount: 0,
      currentElevationM: Math.round(0.5 * t * 10) / 10,
      progressPercent: Math.max(4, Math.round(t * 25)),
      finishingRatio: 0,
      waitingForModel: false,
    };
  }

  const structureElapsed = safeElapsed - CONSTRUCTION_SITE_PREP_MS;
  if (structureElapsed < CONSTRUCTION_STRUCTURE_MS) {
    const t = structureElapsed / CONSTRUCTION_STRUCTURE_MS;
    const levelsCount = Math.min(
      CONSTRUCTION_LEVELS.length,
      Math.max(1, Math.ceil(t * CONSTRUCTION_LEVELS.length))
    );
    const activeLevel = CONSTRUCTION_LEVELS[levelsCount - 1];
    return {
      stage: 'structure',
      visibleLevelsCount: levelsCount,
      currentElevationM: activeLevel.altitudeMeters,
      progressPercent: Math.round(25 + t * 41),
      finishingRatio: 0,
      waitingForModel: false,
    };
  }

  // Estructura de 5 plantas completa: si el .glb todavía descarga en una red lenta,
  // sostiene suavemente la espera en coronación estructural sin mostrar terreno vacío.
  const holdMs = structureElapsed - CONSTRUCTION_STRUCTURE_MS;
  const gentleHoldProgress = Math.min(82, Math.round(66 + Math.min(1, holdMs / 6000) * 16));
  const topLevel = CONSTRUCTION_LEVELS[CONSTRUCTION_LEVELS.length - 1];
  return {
    stage: 'structure',
    visibleLevelsCount: CONSTRUCTION_LEVELS.length,
    currentElevationM: topLevel.altitudeMeters,
    progressPercent: isModelReady ? 68 : gentleHoldProgress,
    finishingRatio: 0,
    waitingForModel: !isModelReady,
  };
}

/**
 * Genera el anillo geográfico cerrado de una losa arquitectónica translúcida
 * perfectamente alineada con la posición, rotación y escala calibrada del modelo 3D.
 */
export function buildConstructionSlabPolygon(
  centerLat: number,
  centerLng: number,
  modelScale: number,
  headingDeg: number,
  footprintScale: number,
  altitudeMeters: number
): google.maps.LatLngAltitudeLiteral[] {
  const rad = (headingDeg * Math.PI) / 180;
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);
  const metersPerDegLng =
    METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  const combinedScale = modelScale * footprintScale;

  const ring = GLB_PARCEL_HULL_XZ.map(([gltfX, gltfZ]) => {
    const localEast = gltfX * combinedScale;
    const localNorth = -gltfZ * combinedScale;
    const rotEast = localEast * cosH + localNorth * sinH;
    const rotNorth = -localEast * sinH + localNorth * cosH;

    return {
      lat: centerLat + rotNorth / METERS_PER_DEG_LAT,
      lng: centerLng + rotEast / metersPerDegLng,
      altitude: altitudeMeters,
    };
  });

  return [...ring, ring[0]];
}

const PLUMB_CORNER_INDICES: ReadonlyArray<number> = [1, 2, 3, 5];

/**
 * Genera 4 líneas verticales de plomada arquitectónica dorada en los vértices principales
 * de la huella del edificio desde rasante (+0.2 m) hasta la cota alcanzada.
 */
export function buildConstructionPlumbLines(
  centerLat: number,
  centerLng: number,
  modelScale: number,
  headingDeg: number,
  footprintScale: number,
  topAltitudeMeters: number
): google.maps.LatLngAltitudeLiteral[][] {
  const rad = (headingDeg * Math.PI) / 180;
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);
  const metersPerDegLng =
    METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));
  const combinedScale = modelScale * footprintScale;
  const safeTop = Math.max(1.2, topAltitudeMeters);

  return PLUMB_CORNER_INDICES.map((idx) => {
    const [gltfX, gltfZ] = GLB_PARCEL_HULL_XZ[idx];
    const localEast = gltfX * combinedScale;
    const localNorth = -gltfZ * combinedScale;
    const rotEast = localEast * cosH + localNorth * sinH;
    const rotNorth = -localEast * sinH + localNorth * cosH;
    const lat = centerLat + rotNorth / METERS_PER_DEG_LAT;
    const lng = centerLng + rotEast / metersPerDegLng;

    return [
      { lat, lng, altitude: 0.2 },
      { lat, lng, altitude: safeTop },
    ];
  });
}
