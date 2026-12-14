/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — HOOK DE CONFIGURACIÓN GEODÉSICA 3D (MAPS 3D ↔ GLB)
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Calcula dinámicamente el `heading` (orientación geográfica 0°–360°) y el
 * `tilt` (inclinación vertical 0°–82°) del mapa base Photorealistic 3D Tiles
 * a partir del estado de cámara del Architectural3DModal, sincronizando el
 * sistema de ejes local del modelo arquitectónico GLB (glTF 2.0 Y-Up, -Z Norte)
 * con el sistema geográfico ENU (Z-Up, +Y Norte Geográfico) de Google Maps 3D.
 * ============================================================================
 */

import { useMemo } from 'react';

export type StudioCameraView = 'iso' | 'north' | 'south' | 'east' | 'west' | 'top';
export type MapsCameraPresetId = 'avila' | 'aerial' | 'street' | 'ridge' | 'top' | 'penthouse';

export interface GeodeticCoordinates {
  lat: number;
  lng: number;
  altitude: number;
}

export interface StudioSphericalState {
  rotationX: number;
  rotationY: number;
  zoom: number;
}

export interface Maps3DCameraTarget {
  center: GeodeticCoordinates;
  heading: number;
  tilt: number;
  range: number;
  roll: number;
}

export interface Maps3DModelOrientation {
  heading: number;
  tilt: number;
  roll: number;
}

export interface GlbAxisSyncProfile {
  /** Convención nativa del archivo GLB exportado desde Blender (glTF 2.0) */
  sourceFrame: 'glTF 2.0 (Y-Up · -Z Norte · +X Este)';
  /** Convención geográfica del terreno Photorealistic 3D Tiles (ENU) */
  targetFrame: 'Google Maps 3D ENU (Z-Up · +Y Norte Geográfico · +X Este)';
  /** Azimut real de la Transversal 8 de Altamira (OpenStreetMap) */
  streetGridBearingDeg: number;
  /** Azimut nativo del muro sur en el archivo GLB maestro */
  glbSouthWallBearingDeg: number;
  /** Corrección angular exacta (-0.8°) para alinear los ejes del GLB con el Norte Geográfico */
  trueNorthCorrectionDeg: number;
  /** Inclinación X (270° = -90°) que pone de pie el eje +Y del glTF sobre el eje +Z terrestre */
  uprightTiltDeg: number;
  /** Orientación Euler sincronizada base lista para Model3DElement (orden: roll -> tilt -> heading) */
  baseModelOrientation: Maps3DModelOrientation;
}

export interface UseMaps3DGeodeticConfigOptions {
  /** Vista activa en el Estudio 3D de Architectural3DModal */
  cameraView?: StudioCameraView;
  /** Estado esférico en tiempo real de la cámara Three.js (rotationX, rotationY, zoom) */
  studioRotation?: StudioSphericalState;
  /** Coordenadas geodésicas de la parcela en Altamira */
  parcelCoords?: GeodeticCoordinates;
  /** Elevación real del terreno sobre el nivel del mar (m s.n.m.) obtenida vía Google Elevation API */
  groundElevationMeters?: number;
  /** Orientación cardinal de la residencia seleccionada ('Norte' | 'Sur' | etc.) */
  selectedUnitOrientation?: string;
}

export interface Maps3DGeodeticConfig {
  /** Coordenadas exactas de anclaje de la parcela */
  parcelCoords: GeodeticCoordinates;
  /** Elevación real sobre el nivel del mar (MSL) usada como cota base para la cámara 3D */
  groundElevationMsl: number;
  /** Altitud MSL del punto focal arquitectónico (terreno real + mitad de altura de Residencias Caroní) */
  buildingFocusAltitudeMsl: number;
  /** Cámara base calculada (heading, tilt, range, center) para inicializar Map3DElement */
  baseMapCamera: Maps3DCameraTarget;
  /** Preset de Google Maps 3D equivalente a la vista activa de Architectural3DModal */
  recommendedPreset: MapsCameraPresetId;
  /** Perfil completo de sincronización de ejes GLB ↔ Norte Geográfico */
  glbAxisSync: GlbAxisSyncProfile;
  /** Calcula la cámara geodésica de cualquier preset alrededor de un centro dado */
  getPresetCameraTarget: (
    preset: MapsCameraPresetId,
    centerOverride?: GeodeticCoordinates
  ) => Maps3DCameraTarget;
}

/**
 * Centro del lote calibrado sobre los mosaicos fotorrealistas de Google (Entorno 3D): el punto
 * anterior (10.5077296, -66.8548157) caía sobre el eje de la Transversal 8; el lote está 22 m al
 * norte y 23 m al este. Fijado en código para que la web publicada y cualquier navegador lo usen.
 */
export const ALTAMIRA_EXACT_COORDS: GeodeticCoordinates = {
  lat: 10.5079272,
  lng: -66.8546056,
  altitude: 69,
} as const;

/** Elevación real verificada por Google Elevation API en Transversal 8, Altamira (m s.n.m.) */
export const ALTAMIRA_GROUND_ELEVATION_MSL = 934.6;
/** Altura media del volumen arquitectónico sobre la rasante de calle para centrar la órbita 3D */
export const BUILDING_MIDPOINT_OFFSET_M = 10;

/** Azimut real de Transversal 8 (Av. Antonio José Istúriz), Altamira */
export const ALTAMIRA_TRANSVERSAL_8_BEARING_DEG = 76.1;
/** Azimut nativo del lindero sur en residencias_caroni_model.glb */
export const GLB_NATIVE_SOUTH_WALL_BEARING_DEG = 76.9;
/** Diferencia angular exacta para sincronizar la trama del GLB con el Norte Geográfico */
export const GLB_TRUE_NORTH_CORRECTION_DEG =
  Math.round((ALTAMIRA_TRANSVERSAL_8_BEARING_DEG - GLB_NATIVE_SOUTH_WALL_BEARING_DEG) * 10) / 10; // -0.8°

/**
 * Normaliza cualquier ángulo en grados al rango estricto [0, 360)
 * requerido por google.maps.Orientation3DLiteral y Map3DElement.
 */
export function normalizeDeg360(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const normalized = ((deg % 360) + 360) % 360;
  const rounded = Math.round(normalized * 10) / 10;
  return rounded >= 360 ? 0 : rounded;
}

/**
 * Convierte los ángulos esféricos de Three.js en Architectural3DModal
 * (`camera.x = sin(rY)*cos(rX)*zoom`, `camera.y = sin(rX)*zoom`, `camera.z = cos(rY)*cos(rX)*zoom`)
 * al `heading` (azimut de brújula 0°–360°) y `tilt` (inclinación 0° cenital – 78° horizonte)
 * del mapa base Photorealistic 3D Tiles.
 */
export function calculateMapCameraFromStudioAngles(
  spherical: StudioSphericalState,
  parcelCoords: GeodeticCoordinates = ALTAMIRA_EXACT_COORDS,
  trueNorthCorrectionDeg: number = GLB_TRUE_NORTH_CORRECTION_DEG
): Maps3DCameraTarget {
  const { rotationX, rotationY, zoom } = spherical;

  // Vector de mirada horizontal en plano local glTF (+X = Este, -Z = Norte):
  // La cámara está en (sin(rY), cos(rY)) mirando hacia el origen (0, 0)
  const lookEast = -Math.sin(rotationY);
  const lookNorth = Math.cos(rotationY);
  const rawHeadingDeg = (Math.atan2(lookEast, lookNorth) * 180) / Math.PI;
  const heading = normalizeDeg360(rawHeadingDeg + trueNorthCorrectionDeg);

  // Elevación en Three.js (rX en rad): 0 = rasante (tilt 90°), PI/2 = cenital (tilt 0°)
  const elevationDeg = (rotationX * 180) / Math.PI;
  const rawTiltDeg = 90 - elevationDeg;
  const tilt =
    elevationDeg >= 80
      ? 0
      : Math.round(Math.max(0, Math.min(76, rawTiltDeg)) * 10) / 10;

  const range = Math.round(Math.max(86, Math.min(240, zoom * 1.48)));

  return {
    center: { ...parcelCoords },
    heading,
    tilt,
    range,
    roll: 0,
  };
}

const STUDIO_VIEW_SPHERICAL_DEFAULTS: Record<StudioCameraView, StudioSphericalState> = {
  iso: { rotationX: 0.22, rotationY: -0.36, zoom: 114 },
  north: { rotationX: 0.16, rotationY: -0.26, zoom: 122 },
  south: { rotationX: 0.12, rotationY: 0, zoom: 112 },
  east: { rotationX: 0.14, rotationY: Math.PI * 0.42, zoom: 116 },
  west: { rotationX: 0.14, rotationY: -Math.PI * 0.42, zoom: 116 },
  top: { rotationX: 1.48, rotationY: 0, zoom: 135 },
};

const STUDIO_TO_MAPS_PRESET: Record<StudioCameraView, MapsCameraPresetId> = {
  iso: 'avila',
  north: 'avila',
  south: 'street',
  east: 'aerial',
  west: 'aerial',
  top: 'top',
};

/**
 * Hook de configuración geodésica para Architectural3DModal y GoogleMaps3DSiteView.
 * Calcula `heading` y `tilt` del mapa base sincronizando los ejes del modelo GLB
 * con el Norte Geográfico real de Altamira y el Parque Nacional El Ávila.
 */
export function useMaps3DGeodeticConfig(
  options: UseMaps3DGeodeticConfigOptions = {}
): Maps3DGeodeticConfig {
  const {
    cameraView = 'iso',
    studioRotation,
    parcelCoords = ALTAMIRA_EXACT_COORDS,
    groundElevationMeters = ALTAMIRA_GROUND_ELEVATION_MSL,
    selectedUnitOrientation,
  } = options;

  const lat = parcelCoords.lat;
  const lng = parcelCoords.lng;
  const altitude = parcelCoords.altitude;
  const rotX = studioRotation?.rotationX;
  const rotY = studioRotation?.rotationY;
  const zoom = studioRotation?.zoom;

  return useMemo<Maps3DGeodeticConfig>(() => {
    const resolvedCoords: GeodeticCoordinates = { lat, lng, altitude };
    const groundElevationMsl =
      Number.isFinite(groundElevationMeters) && groundElevationMeters > 0
        ? Math.round(groundElevationMeters * 10) / 10
        : ALTAMIRA_GROUND_ELEVATION_MSL;
    const buildingFocusAltitudeMsl =
      Math.round((groundElevationMsl + BUILDING_MIDPOINT_OFFSET_M) * 10) / 10;

    // 1. Sincronización de ejes del modelo GLB (glTF 2.0 Y-Up -> Google Maps 3D ENU Z-Up + Norte Geográfico)
    const baseModelOrientation: Maps3DModelOrientation = {
      heading: normalizeDeg360(GLB_TRUE_NORTH_CORRECTION_DEG), // 359.2° (-0.8° exacto frente a Transversal 8)
      tilt: 270, // -90° en X: levanta +Y (altura GLB) hacia +Z (vertical terrestre)
      roll: 0,
    };

    const glbAxisSync: GlbAxisSyncProfile = {
      sourceFrame: 'glTF 2.0 (Y-Up · -Z Norte · +X Este)',
      targetFrame: 'Google Maps 3D ENU (Z-Up · +Y Norte Geográfico · +X Este)',
      streetGridBearingDeg: ALTAMIRA_TRANSVERSAL_8_BEARING_DEG,
      glbSouthWallBearingDeg: GLB_NATIVE_SOUTH_WALL_BEARING_DEG,
      trueNorthCorrectionDeg: GLB_TRUE_NORTH_CORRECTION_DEG,
      uprightTiltDeg: 270,
      baseModelOrientation,
    };

    // 2. Cálculo de heading, tilt y range del mapa base a partir de la vista/esfera del Architectural3DModal
    const sphericalSource: StudioSphericalState =
      typeof rotX === 'number' &&
      typeof rotY === 'number' &&
      typeof zoom === 'number' &&
      Number.isFinite(rotX) &&
      Number.isFinite(rotY) &&
      Number.isFinite(zoom)
        ? { rotationX: rotX, rotationY: rotY, zoom }
        : STUDIO_VIEW_SPHERICAL_DEFAULTS[cameraView];

    const computedFromStudio = calculateMapCameraFromStudioAngles(
      sphericalSource,
      resolvedCoords,
      GLB_TRUE_NORTH_CORRECTION_DEG
    );

    // Ajuste sutil de encuadre según la orientación cardinal de la unidad seleccionada (Norte = Ávila, Sur = Valle)
    const unitHeadingBias =
      cameraView === 'iso' && selectedUnitOrientation?.toLowerCase().includes('sur') ? -14 : 0;

    const baseMapCamera: Maps3DCameraTarget =
      cameraView === 'top'
        ? {
            center: resolvedCoords,
            heading: 0,
            tilt: 0,
            range: 95,
            roll: 0,
          }
        : {
            ...computedFromStudio,
            heading: normalizeDeg360(computedFromStudio.heading + unitHeadingBias),
          };

    // 3. Generador de encuadres cinematográficos alineados al Norte Geográfico y a la altitud real MSL
    const getPresetCameraTarget = (
      preset: MapsCameraPresetId,
      centerOverride?: GeodeticCoordinates
    ): Maps3DCameraTarget => {
      const targetCenter = centerOverride ?? {
        lat: resolvedCoords.lat,
        lng: resolvedCoords.lng,
        altitude: buildingFocusAltitudeMsl,
      };
      const resolvedAltitude =
        centerOverride && Number.isFinite(centerOverride.altitude)
          ? centerOverride.altitude
          : buildingFocusAltitudeMsl;

      const presetTable: Record<
        MapsCameraPresetId,
        { range: number; tilt: number; heading: number; extraAlt?: number }
      > = {
        avila: {
          range: 138,
          tilt: 68,
          heading: normalizeDeg360(14 + GLB_TRUE_NORTH_CORRECTION_DEG),
        },
        street: {
          range: 78,
          tilt: 74,
          heading: normalizeDeg360(348 + GLB_TRUE_NORTH_CORRECTION_DEG),
          extraAlt: -2,
        },
        penthouse: {
          range: 88,
          tilt: 62,
          heading: normalizeDeg360(132 + GLB_TRUE_NORTH_CORRECTION_DEG),
          extraAlt: 9,
        },
        aerial: {
          range: 162,
          tilt: 56,
          heading: normalizeDeg360(332 + GLB_TRUE_NORTH_CORRECTION_DEG),
        },
        ridge: {
          range: 920,
          tilt: 72,
          heading: normalizeDeg360(4 + GLB_TRUE_NORTH_CORRECTION_DEG),
        },
        top: {
          range: 96,
          tilt: 0,
          heading: 0,
        },
      };

      const target = presetTable[preset];
      return {
        center: {
          lat: targetCenter.lat,
          lng: targetCenter.lng,
          altitude: Math.round((resolvedAltitude + (target.extraAlt ?? 0)) * 10) / 10,
        },
        range: target.range,
        tilt: target.tilt,
        heading: target.heading,
        roll: 0,
      };
    };

    return {
      parcelCoords: resolvedCoords,
      groundElevationMsl,
      buildingFocusAltitudeMsl,
      baseMapCamera,
      recommendedPreset: STUDIO_TO_MAPS_PRESET[cameraView],
      glbAxisSync,
      getPresetCameraTarget,
    };
  }, [lat, lng, altitude, groundElevationMeters, cameraView, rotX, rotY, zoom, selectedUnitOrientation]);
}
