/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — CAPA TOPOGRÁFICA REAL · GOOGLE MAPS PHOTOREALISTIC 3D TILES
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Integra Google Maps Photorealistic 3D Tiles mediante Map3DElement centrado
 * exactamente en Altamira (10.5077296, -66.8548157, 69), planta el modelo GLB
 * maestro calibrado a las proporciones reales de la obra (fachada norte de 24 m,
 * sótano empotrado bajo rasante y polígono real achaflanado de la parcela) y
 * superpone la capa topográfica real hacia el Parque Nacional El Ávila.
 * ============================================================================
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, AltitudeMode, Pin } from '@vis.gl/react-google-maps';
import {
  Flattener,
  GestureHandling,
  Map3D,
  Map3DCameraChangedEvent,
  Map3DClickEvent,
  Map3DProps,
  Map3DRef,
  MapMode,
  Marker3D,
  Model3D,
  type Model3DElement,
  Polygon3D,
} from '@vis.gl/react-google-maps/3d';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BookmarkCheck,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  Crosshair,
  Focus,
  Globe,
  Hand,
  Layers,
  MapPin,
  Minus,
  Mountain,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Square,
  X,
} from 'lucide-react';
import { DEFAULT_ARCHITECTURAL_GLB_URL } from './Progressive3DAssetPipeline';
import {
  ALTAMIRA_EXACT_COORDS,
  ALTAMIRA_GROUND_ELEVATION_MSL,
  BUILDING_MIDPOINT_OFFSET_M,
  GLB_TRUE_NORTH_CORRECTION_DEG,
  normalizeDeg360,
  useMaps3DGeodeticConfig,
  type Maps3DGeodeticConfig,
  type MapsCameraPresetId,
} from '../../../hooks/useMaps3DGeodeticConfig';

export { ALTAMIRA_EXACT_COORDS };

interface ElevationSamplePoint {
  lat: number;
  lng: number;
  elevationMeters: number;
  distanceMeters: number;
  riseMeters: number;
}

interface SiteTopographyProfile {
  parcelElevationMeters: number;
  avilaMaxElevationMeters: number;
  netRiseMeters: number;
  transectLengthMeters: number;
  averageSlopePercent: number;
  samples: ElevationSamplePoint[];
  source: 'google_elevation_api';
}

interface SiteLocationPayload {
  lat: number;
  lng: number;
  altitude: number;
  formattedAddress: string;
  placeId: string | null;
  source: string;
  topography: SiteTopographyProfile | null;
}

interface GoogleMaps3DSiteViewProps {
  geodeticConfig?: Maps3DGeodeticConfig;
  onSwitchToStudio3D: () => void;
  onSwitchToFloorPlan: () => void;
}

interface ParcelCalibrationState {
  heading: number;
  tilt: number;
  roll: number;
  altitudeOffset: number;
  scale: number;
  offsetNorthMeters: number;
  offsetEastMeters: number;
  verticalScale: number;
  coupleBuildingVerticalScale: boolean;
}

interface CinematicTourStop {
  id: string;
  preset: MapsCameraPresetId;
  title: string;
  subtitle: string;
  description: string;
  heading: number;
  tilt: number;
  range: number;
  focusHeightAboveGround: number;
  durationMillis: number;
}

interface ArchitecturalHotspot {
  id: string;
  label: string;
  shortLabel: string;
  subtitle: string;
  description: string;
  offsetNorthM: number;
  offsetEastM: number;
  altitudeAboveGround: number;
  camera: {
    heading: number;
    tilt: number;
    range: number;
    focusHeightAboveGround: number;
  };
}

const CINEMATIC_TOUR_STOPS: ReadonlyArray<CinematicTourStop> = [
  {
    id: 'facade',
    preset: 'street',
    title: 'Fachada Principal · Transversal 8',
    subtitle: 'Aproximación a cota peatonal',
    description:
      'Lectura frontal del volumen de 24 m de fachada en concreto arquitectónico y piedra caliza sobre el eje de Transversal 8.',
    heading: normalizeDeg360(348 + GLB_TRUE_NORTH_CORRECTION_DEG),
    tilt: 74,
    range: 78,
    focusHeightAboveGround: 8,
    durationMillis: 2400,
  },
  {
    id: 'avila-dialogue',
    preset: 'avila',
    title: 'Diálogo Directo con El Ávila',
    subtitle: 'Perspectiva 3/4 Noroeste',
    description:
      'Orientación calibrada al Norte Geográfico para abrir las terrazas y balcones hacia los +1.434 m de desnivel del Parque Nacional.',
    heading: normalizeDeg360(14 + GLB_TRUE_NORTH_CORRECTION_DEG),
    tilt: 68,
    range: 138,
    focusHeightAboveGround: 10,
    durationMillis: 2600,
  },
  {
    id: 'penthouse-crown',
    preset: 'penthouse',
    title: 'Corona & Mirador Penthouse',
    subtitle: 'Cota superior 360°',
    description:
      'Vista elevada sobre la cubierta habitable y la copa arbórea de Altamira con horizonte despejado hacia el valle de Caracas.',
    heading: normalizeDeg360(132 + GLB_TRUE_NORTH_CORRECTION_DEG),
    tilt: 62,
    range: 88,
    focusHeightAboveGround: 19,
    durationMillis: 2600,
  },
  {
    id: 'altamira-context',
    preset: 'aerial',
    title: 'Emplazamiento Urbano en Altamira',
    subtitle: 'Baja densidad · 8 residencias',
    description:
      'Inserción respetuosa entre 2da y 3ra Avenida, integrando topografía real y privacidad absoluta.',
    heading: normalizeDeg360(328 + GLB_TRUE_NORTH_CORRECTION_DEG),
    tilt: 56,
    range: 195,
    focusHeightAboveGround: 10,
    durationMillis: 2800,
  },
];

const ARCHITECTURAL_HOTSPOTS: ReadonlyArray<ArchitecturalHotspot> = [
  {
    id: 'acceso',
    label: 'Acceso Transversal 8',
    shortLabel: 'Acceso',
    subtitle: 'Nivel Calle · +0.0 m',
    description:
      'Llegada vehicular resguardada con rampa hacia sótano empotrado y lobby de doble altura en travertino.',
    offsetNorthM: -17.6,
    offsetEastM: 2.7,
    altitudeAboveGround: 6,
    camera: {
      heading: normalizeDeg360(352 + GLB_TRUE_NORTH_CORRECTION_DEG),
      tilt: 75,
      range: 72,
      focusHeightAboveGround: 7,
    },
  },
  {
    id: 'terrazas-norte',
    label: 'Fachada Norte · El Ávila',
    shortLabel: 'Terrazas Norte',
    subtitle: 'Niveles Residenciales · +8 a +16 m',
    description:
      'Amplias terrazas continuas protegidas del asoleamiento directo con visual frontal ininterrumpida al macizo del Ávila.',
    offsetNorthM: 13.5,
    offsetEastM: -8.1,
    altitudeAboveGround: 20,
    camera: {
      heading: normalizeDeg360(24 + GLB_TRUE_NORTH_CORRECTION_DEG),
      tilt: 68,
      range: 112,
      focusHeightAboveGround: 16,
    },
  },
  {
    id: 'mirador-ph',
    label: 'Mirador Penthouse 360°',
    shortLabel: 'Mirador PH',
    subtitle: 'Cubierta · +27.3 m',
    description:
      'Terraza panorámica privada sobre las copas de Altamira con vista simultánea al Ávila al Norte y al valle al Sur.',
    offsetNorthM: 0,
    offsetEastM: 5.4,
    altitudeAboveGround: 31,
    camera: {
      heading: normalizeDeg360(136 + GLB_TRUE_NORTH_CORRECTION_DEG),
      tilt: 60,
      range: 86,
      focusHeightAboveGround: 25,
    },
  },
];

const METERS_PER_DEG_LAT = 111320;
const CALIBRATION_STORAGE_KEY = 'residencias_caroni_maps3d_calibration_v8';
const MAPS_CAMERA_STORAGE_KEY = 'residencias_caroni_maps3d_camera_v4';
const MAX_OFFSET_METERS = 150;
const MIN_VALID_ALTAMIRA_MSL = 400;

interface SavedMapsCameraState {
  center: { lat: number; lng: number; altitude: number };
  range: number;
  heading: number;
  tilt: number;
  roll: number;
  mapMode?: MapMode;
  showSitePin?: boolean;
  showParcelOutline?: boolean;
  flattenParcelPad?: boolean;
  activePreset?: MapsCameraPresetId;
  savedAt: string;
}

function loadSavedMapsCamera(): SavedMapsCameraState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(MAPS_CAMERA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedMapsCameraState>;
    if (
      !parsed?.center ||
      typeof parsed.center.lat !== 'number' ||
      typeof parsed.center.lng !== 'number' ||
      typeof parsed.range !== 'number' ||
      typeof parsed.heading !== 'number' ||
      typeof parsed.tilt !== 'number'
    ) {
      return null;
    }
    // Descartar cámaras heredadas con altitud bajo tierra (< 400 m s.n.m.) para garantizar perspectiva 3D real
    const savedAltitude =
      typeof parsed.center.altitude === 'number' ? parsed.center.altitude : 0;
    if (savedAltitude < MIN_VALID_ALTAMIRA_MSL) {
      return null;
    }
    return {
      center: {
        lat: parsed.center.lat,
        lng: parsed.center.lng,
        altitude: savedAltitude,
      },
      range: Math.max(40, Math.min(4000, parsed.range)),
      heading: normalizeDeg360(parsed.heading),
      tilt: Math.max(0, Math.min(82, parsed.tilt)),
      roll: typeof parsed.roll === 'number' ? normalizeDeg360(parsed.roll) : 0,
      mapMode: parsed.mapMode === MapMode.SATELLITE ? MapMode.SATELLITE : MapMode.HYBRID,
      showSitePin: typeof parsed.showSitePin === 'boolean' ? parsed.showSitePin : true,
      showParcelOutline:
        typeof parsed.showParcelOutline === 'boolean' ? parsed.showParcelOutline : true,
      flattenParcelPad:
        typeof parsed.flattenParcelPad === 'boolean' ? parsed.flattenParcelPad : true,
      activePreset: parsed.activePreset,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function clampOffsetMeters(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-MAX_OFFSET_METERS, Math.min(MAX_OFFSET_METERS, Math.round(val * 100) / 100));
}

/**
 * Polígono perimetral real extraído de los muros/losa basal (MURO / LOSA 2) del GLB maestro
 * en coordenadas locales glTF [X = Este, Z = Sur].
 * - Borde Sur alineado naturalmente a 76.9° (Transversal 8 de Altamira: 76.1°).
 * - Área poligonal a escala 1.0 = 1,705 m²; fachada norte torre = 32.3 m; sótano = Y[0..4.4 m].
 * - Escala por defecto 1:1 (Fase 2): coincide con el programa de ventas (planta tipo 867 m² = 2 × 415 m²)
 *   y con 4.0 m de piso a piso; altura s/calle = 27.3 m y sótano empotrado a -4.4 m bajo rasante.
 *   La escala 0.74× anterior provenía de un área de parcela de 933 m² no verificada (933 coincide con la
 *   cota del terreno, ~934.6 m s.n.m.). Confirmar contra la ficha catastral.
 */
const GLB_PARCEL_HULL_XZ: ReadonlyArray<readonly [number, number]> = [
  [-26.27, -3.53],
  [-23.47, -16.16],
  [18.07, -23.09],
  [26.27, 15.77],
  [7.87, 20.47],
  [-5.25, 23.1],
  [-17.7, 7.99],
];

// Silueta SVG normalizada del polígono de parcela para la brújula interactiva de rotación 360°
const COMPASS_FOOTPRINT_SVG_POINTS = GLB_PARCEL_HULL_XZ.map(([x, z]) => {
  const sx = 50 + (x / 30) * 28;
  const sy = 50 + (z / 30) * 28;
  return `${sx.toFixed(1)},${sy.toFixed(1)}`;
}).join(' ');

const GLB_PARCEL_AREA_AT_UNIT_SCALE = 1705;
const GLB_TOWER_FACADE_AT_UNIT_SCALE = 32.3;
const GLB_ABOVE_GROUND_HEIGHT_AT_UNIT_SCALE = 27.3; // Y=4.40 (LOSA 2) -> Y=31.70 (cubierta)
const GLB_BASEMENT_DEPTH_AT_UNIT_SCALE = 4.4;
// El césped del jardín está a +4.40 y la lámina de la piscina a +4.30 (10 cm bajo el borde):
// enterrar el sótano exactamente 4.40 m deja el agua bajo la superficie fotorrealista de Google
// y el césped en z-fighting con ella. Se eleva la maqueta 25 cm para que ambos queden a la vista.
const MAPS_GROUND_CLEARANCE_M = 0.25;

/**
 * En Google Maps 3D (Model3DElement), el eje vertical terrestre es +Z (ENU),
 * mientras que glTF 2.0 usa +Y hacia arriba. Con tilt = 270° (-90° en X) y
 * heading = 359.2° (-0.8° respecto al lindero nativo), la planta del GLB apoya
 * horizontalmente sobre el terreno y queda alineada con el Norte Geográfico y Transversal 8.
 */
const DEFAULT_CALIBRATION: ParcelCalibrationState = {
  heading: normalizeDeg360(GLB_TRUE_NORTH_CORRECTION_DEG),
  tilt: 270,
  roll: 0,
  altitudeOffset: -(GLB_BASEMENT_DEPTH_AT_UNIT_SCALE - MAPS_GROUND_CLEARANCE_M),
  scale: 1.0,
  offsetNorthMeters: 0,
  offsetEastMeters: 0,
  verticalScale: 1.6,
  coupleBuildingVerticalScale: false,
};

function loadInitialCalibration(): ParcelCalibrationState {
  if (typeof window === 'undefined') return DEFAULT_CALIBRATION;
  try {
    const raw = window.localStorage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return DEFAULT_CALIBRATION;
    const parsed = JSON.parse(raw) as Partial<ParcelCalibrationState>;
    return {
      heading:
        typeof parsed.heading === 'number'
          ? normalizeDeg360(parsed.heading)
          : DEFAULT_CALIBRATION.heading,
      tilt:
        typeof parsed.tilt === 'number'
          ? normalizeDeg360(parsed.tilt)
          : DEFAULT_CALIBRATION.tilt,
      roll:
        typeof parsed.roll === 'number'
          ? normalizeDeg360(parsed.roll)
          : DEFAULT_CALIBRATION.roll,
      altitudeOffset:
        typeof parsed.altitudeOffset === 'number' &&
        Number.isFinite(parsed.altitudeOffset) &&
        parsed.altitudeOffset >= -15 &&
        parsed.altitudeOffset <= 60
          ? parsed.altitudeOffset
          : DEFAULT_CALIBRATION.altitudeOffset,
      scale:
        typeof parsed.scale === 'number' && parsed.scale >= 0.4 && parsed.scale <= 1.4
          ? parsed.scale
          : DEFAULT_CALIBRATION.scale,
      offsetNorthMeters:
        typeof parsed.offsetNorthMeters === 'number'
          ? clampOffsetMeters(parsed.offsetNorthMeters)
          : DEFAULT_CALIBRATION.offsetNorthMeters,
      offsetEastMeters:
        typeof parsed.offsetEastMeters === 'number'
          ? clampOffsetMeters(parsed.offsetEastMeters)
          : DEFAULT_CALIBRATION.offsetEastMeters,
      verticalScale:
        typeof parsed.verticalScale === 'number' &&
        Number.isFinite(parsed.verticalScale) &&
        parsed.verticalScale >= 0.8 &&
        parsed.verticalScale <= 3.0
          ? parsed.verticalScale
          : DEFAULT_CALIBRATION.verticalScale,
      coupleBuildingVerticalScale: Boolean(parsed.coupleBuildingVerticalScale),
    };
  } catch {
    return DEFAULT_CALIBRATION;
  }
}

function detectWebGL2Support(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/**
 * Proyecta el polígono achaflanado real del GLB maestro (escalado y rotado en sentido horario
 * según el azimut del modelo) a coordenadas geográficas para <Flattener> y <Polygon3D>.
 */
function buildRealParcelPolygonLoop(
  centerLat: number,
  centerLng: number,
  scale: number,
  headingDeg: number,
  expandMeters = 0,
  altitudeMeters = 0
): google.maps.LatLngAltitudeLiteral[] {
  const rad = (headingDeg * Math.PI) / 180;
  const cosH = Math.cos(rad);
  const sinH = Math.sin(rad);
  const metersPerDegLng =
    METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((centerLat * Math.PI) / 180));

  const ring = GLB_PARCEL_HULL_XZ.map(([gltfX, gltfZ]) => {
    // En glTF Y-up: +X = Este, -Z = Norte
    let localEast = gltfX * scale;
    let localNorth = -gltfZ * scale;

    if (expandMeters !== 0) {
      const dist = Math.hypot(localEast, localNorth) || 1;
      localEast += (localEast / dist) * expandMeters;
      localNorth += (localNorth / dist) * expandMeters;
    }

    // Rotación horaria de brújula (heading positivo gira Norte -> Este)
    const rotEast = localEast * cosH + localNorth * sinH;
    const rotNorth = -localEast * sinH + localNorth * cosH;

    return {
      lat: centerLat + rotNorth / METERS_PER_DEG_LAT,
      lng: centerLng + rotEast / metersPerDegLng,
      altitude: altitudeMeters,
    };
  });

  // Cerrar el polígono
  return [...ring, ring[0]];
}

export const GoogleMaps3DSiteView: React.FC<GoogleMaps3DSiteViewProps> = ({
  geodeticConfig: externalGeodeticConfig,
  onSwitchToStudio3D,
  onSwitchToFloorPlan,
}) => {
  const fallbackGeodeticConfig = useMaps3DGeodeticConfig();
  const geodeticConfig = externalGeodeticConfig ?? fallbackGeodeticConfig;

  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [hasWebGL2] = useState<boolean>(() => detectWebGL2Support());

  // Inicializa inmediatamente con las coordenadas exactas de Altamira (10.5077296, -66.8548157, 69)
  const [siteLocation, setSiteLocation] = useState<SiteLocationPayload>({
    lat: geodeticConfig.parcelCoords.lat,
    lng: geodeticConfig.parcelCoords.lng,
    altitude: geodeticConfig.parcelCoords.altitude,
    formattedAddress: 'Transversal 8, Altamira, Chacao, Caracas, Venezuela',
    placeId: null,
    source: 'user_parcel_exact',
    topography: null,
  });
  const [isLoadingTopography, setIsLoadingTopography] = useState<boolean>(true);
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);

  // Herramientas internas de calibración: solo en desarrollo o abriendo la URL con ?calibrar
  const canCalibrate = useMemo(
    () =>
      import.meta.env.DEV ||
      (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('calibrar')),
    []
  );
  const isCoarsePointer = useMemo(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches,
    []
  );
  // El terreno se considera listo al primer estado estable de los mosaicos (o tras un margen máximo)
  const [isTerrainReady, setIsTerrainReady] = useState<boolean>(false);
  const [showGestureHint, setShowGestureHint] = useState<boolean>(false);

  useEffect(() => {
    if (isTerrainReady) return;
    const fallback = window.setTimeout(() => setIsTerrainReady(true), 15000);
    return () => window.clearTimeout(fallback);
  }, [isTerrainReady]);

  useEffect(() => {
    if (!isTerrainReady) return;
    let seen = false;
    try {
      seen = localStorage.getItem('caroni_maps3d_gesture_hint') === '1';
    } catch {
      // almacenamiento no disponible: se muestra la pista igualmente
    }
    if (seen) return;
    setShowGestureHint(true);
    const timer = window.setTimeout(() => setShowGestureHint(false), 7000);
    return () => window.clearTimeout(timer);
  }, [isTerrainReady]);

  const dismissGestureHint = useCallback(() => {
    setShowGestureHint(false);
    try {
      localStorage.setItem('caroni_maps3d_gesture_hint', '1');
    } catch {
      // sin almacenamiento: la pista volverá a mostrarse en la próxima visita
    }
  }, []);

  const initialSavedCameraRef = useRef<SavedMapsCameraState | null>(loadSavedMapsCamera());

  // Elevación real sobre el nivel del mar (MSL) de la parcela en Altamira (verificada por Google Elevation API: ~934.6 m)
  // El centro de cámara de Map3DElement usa altitud absoluta MSL; sumar +10 m centra la órbita 3D a media altura del edificio.
  const parcelGroundMsl =
    siteLocation.topography?.parcelElevationMeters ??
    geodeticConfig.groundElevationMsl ??
    ALTAMIRA_GROUND_ELEVATION_MSL;
  const buildingPivotAltitudeMsl = Math.round((parcelGroundMsl + BUILDING_MIDPOINT_OFFSET_M) * 10) / 10;

  // Encuadre 3D inicial profesional: siempre arranca con inclinación oblicua real (68°), nunca plano desde arriba
  const initialDefaultCamera = useMemo(() => {
    const saved = initialSavedCameraRef.current;
    if (saved) {
      return {
        center: saved.center,
        range: saved.range,
        heading: saved.heading,
        tilt: saved.tilt,
        roll: saved.roll,
      };
    }
    const baseTilt = geodeticConfig.baseMapCamera.tilt >= 28 ? geodeticConfig.baseMapCamera.tilt : 68;
    const baseRange =
      geodeticConfig.baseMapCamera.tilt >= 28
        ? Math.min(165, Math.max(110, geodeticConfig.baseMapCamera.range))
        : 138;
    return {
      center: {
        lat: geodeticConfig.parcelCoords.lat,
        lng: geodeticConfig.parcelCoords.lng,
        altitude: buildingPivotAltitudeMsl,
      },
      range: baseRange,
      heading:
        geodeticConfig.baseMapCamera.tilt >= 28
          ? geodeticConfig.baseMapCamera.heading
          : normalizeDeg360(14 + GLB_TRUE_NORTH_CORRECTION_DEG),
      tilt: baseTilt,
      roll: 0,
    };
    // Solo se evalúa para el estado inicial del mapa
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [mapMode, setMapMode] = useState<MapMode>(
    () => initialSavedCameraRef.current?.mapMode ?? MapMode.HYBRID
  );
  const [activePreset, setActivePreset] = useState<MapsCameraPresetId>(
    () => initialSavedCameraRef.current?.activePreset ?? 'avila'
  );
  const [isOrbiting, setIsOrbiting] = useState<boolean>(false);
  const [interactionMode, setInteractionMode] = useState<'orbit' | 'pan'>('orbit');
  const [isTourActive, setIsTourActive] = useState<boolean>(false);
  const [tourStepIndex, setTourStepIndex] = useState<number>(0);
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null);
  const [isDraggingOrbit, setIsDraggingOrbit] = useState<boolean>(false);
  const [liveCamera, setLiveCamera] = useState<{
    heading: number;
    tilt: number;
    range: number;
  }>(() => ({
    heading: Math.round(initialDefaultCamera.heading),
    tilt: Math.round(initialDefaultCamera.tilt),
    range: Math.round(initialDefaultCamera.range),
  }));
  const [showSitePin, setShowSitePin] = useState<boolean>(
    () => initialSavedCameraRef.current?.showSitePin ?? true
  );
  const [showParcelOutline, setShowParcelOutline] = useState<boolean>(
    () => initialSavedCameraRef.current?.showParcelOutline ?? true
  );
  const [flattenParcelPad, setFlattenParcelPad] = useState<boolean>(
    () => initialSavedCameraRef.current?.flattenParcelPad ?? true
  );
  const [isPickMode, setIsPickMode] = useState<boolean>(false);
  const [isCalibrationOpen, setIsCalibrationOpen] = useState<boolean>(false);
  const [copiedCalib, setCopiedCalib] = useState<boolean>(false);
  const [savedHereFeedback, setSavedHereFeedback] = useState<boolean>(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(() =>
    initialSavedCameraRef.current?.savedAt
      ? new Date(initialSavedCameraRef.current.savedAt).toLocaleTimeString('es-VE', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : null
  );
  const [nudgeStepMeters, setNudgeStepMeters] = useState<number>(1);
  const [showAdvancedAxes, setShowAdvancedAxes] = useState<boolean>(true);
  const [isDraggingDial, setIsDraggingDial] = useState<boolean>(false);
  const [calibration, setCalibration] = useState<ParcelCalibrationState>(loadInitialCalibration);

  const map3dRef = useRef<Map3DRef | null>(null);
  const model3dRef = useRef<Model3DElement | null>(null);
  const dialSvgRef = useRef<SVGSVGElement | null>(null);
  const cameraSaveTimerRef = useRef<number | null>(null);
  const savedFeedbackTimerRef = useRef<number | null>(null);
  const tourAdvanceTimerRef = useRef<number | null>(null);
  const orbitDragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startHeading: number;
    startTilt: number;
    range: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startHeading: initialDefaultCamera.heading,
    startTilt: initialDefaultCamera.tilt,
    range: initialDefaultCamera.range,
  });
  const latestLiveCameraRef = useRef<{
    center: { lat: number; lng: number; altitude: number };
    range: number;
    heading: number;
    tilt: number;
    roll: number;
  }>({
    center: initialDefaultCamera.center,
    range: initialDefaultCamera.range,
    heading: initialDefaultCamera.heading,
    tilt: initialDefaultCamera.tilt,
    roll: initialDefaultCamera.roll,
  });

  // Persistir ajustes finos de parcela localmente para conservar la calibración en obra
  useEffect(() => {
    try {
      window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(calibration));
    } catch {
      // Ignorar entornos sin almacenamiento disponible
    }
  }, [calibration]);

  const persistLiveMapsState = useCallback(
    (showConfirmation = false) => {
      const el = map3dRef.current?.map3d;
      if (el) {
        const rawCenter = el.center as
          | { lat?: number; lng?: number; altitude?: number }
          | undefined;
        if (
          rawCenter &&
          typeof rawCenter.lat === 'number' &&
          typeof rawCenter.lng === 'number'
        ) {
          const validAltitude =
            typeof rawCenter.altitude === 'number' && rawCenter.altitude >= MIN_VALID_ALTAMIRA_MSL
              ? rawCenter.altitude
              : buildingPivotAltitudeMsl;
          latestLiveCameraRef.current = {
            center: {
              lat: rawCenter.lat,
              lng: rawCenter.lng,
              altitude: validAltitude,
            },
            range:
              typeof el.range === 'number' && el.range > 10
                ? el.range
                : latestLiveCameraRef.current.range,
            heading:
              typeof el.heading === 'number'
                ? normalizeDeg360(el.heading)
                : latestLiveCameraRef.current.heading,
            tilt:
              typeof el.tilt === 'number'
                ? Math.max(0, Math.min(82, el.tilt))
                : latestLiveCameraRef.current.tilt,
            roll:
              typeof el.roll === 'number'
                ? normalizeDeg360(el.roll)
                : latestLiveCameraRef.current.roll,
          };
        }
      }
      const nowIso = new Date().toISOString();
      const payload: SavedMapsCameraState = {
        ...latestLiveCameraRef.current,
        mapMode,
        showSitePin,
        showParcelOutline,
        flattenParcelPad,
        activePreset,
        savedAt: nowIso,
      };
      try {
        window.localStorage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(calibration));
        window.localStorage.setItem(MAPS_CAMERA_STORAGE_KEY, JSON.stringify(payload));
        setLastSavedTime(
          new Date(nowIso).toLocaleTimeString('es-VE', {
            hour: '2-digit',
            minute: '2-digit',
          })
        );
        if (showConfirmation) {
          setSavedHereFeedback(true);
          if (savedFeedbackTimerRef.current) {
            window.clearTimeout(savedFeedbackTimerRef.current);
          }
          savedFeedbackTimerRef.current = window.setTimeout(
            () => setSavedHereFeedback(false),
            2200
          );
        }
      } catch {
        // Ignorar entornos sin almacenamiento disponible
      }
    },
    [
      buildingPivotAltitudeMsl,
      calibration,
      mapMode,
      showSitePin,
      showParcelOutline,
      flattenParcelPad,
      activePreset,
    ]
  );

  const handleCameraChanged = useCallback(
    (event?: Map3DCameraChangedEvent) => {
      if (typeof window === 'undefined') return;
      const el = map3dRef.current?.map3d;
      const nextHeading =
        typeof event?.detail?.heading === 'number'
          ? normalizeDeg360(event.detail.heading)
          : typeof el?.heading === 'number'
            ? normalizeDeg360(el.heading)
            : latestLiveCameraRef.current.heading;
      const nextTilt =
        typeof event?.detail?.tilt === 'number'
          ? Math.max(0, Math.min(82, event.detail.tilt))
          : typeof el?.tilt === 'number'
            ? Math.max(0, Math.min(82, el.tilt))
            : latestLiveCameraRef.current.tilt;
      const nextRange =
        typeof event?.detail?.range === 'number' && event.detail.range > 10
          ? event.detail.range
          : typeof el?.range === 'number' && el.range > 10
            ? el.range
            : latestLiveCameraRef.current.range;

      setLiveCamera((prev) => {
        const h = Math.round(nextHeading);
        const t = Math.round(nextTilt);
        const r = Math.round(nextRange);
        if (prev.heading === h && prev.tilt === t && prev.range === r) return prev;
        return { heading: h, tilt: t, range: r };
      });

      if (cameraSaveTimerRef.current) window.clearTimeout(cameraSaveTimerRef.current);
      cameraSaveTimerRef.current = window.setTimeout(() => {
        persistLiveMapsState(false);
      }, 420);
    },
    [persistLiveMapsState]
  );

  useEffect(() => {
    return () => {
      if (cameraSaveTimerRef.current) window.clearTimeout(cameraSaveTimerRef.current);
      if (savedFeedbackTimerRef.current) window.clearTimeout(savedFeedbackTimerRef.current);
      if (tourAdvanceTimerRef.current) window.clearTimeout(tourAdvanceTimerRef.current);
      persistLiveMapsState(false);
    };
  }, [persistLiveMapsState]);

  // Consultar proxy server-side (Reverse Geocoding v4 + Elevation API transecto hacia El Ávila)
  const fetchVerifiedSiteTopography = useCallback(async () => {
    setIsLoadingTopography(true);
    try {
      const res = await fetch('/api/maps/site-location', {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });

      const data = (await res.json().catch(() => ({}))) as Partial<SiteLocationPayload> & {
        error?: string;
        quotaExceeded?: boolean;
      };

      if (res.status === 429 || data.quotaExceeded || data.error === 'RESOURCE_EXHAUSTED') {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        return;
      }

      if (res.ok && typeof data.lat === 'number' && typeof data.lng === 'number') {
        setSiteLocation({
          lat: ALTAMIRA_EXACT_COORDS.lat,
          lng: ALTAMIRA_EXACT_COORDS.lng,
          altitude: ALTAMIRA_EXACT_COORDS.altitude,
          formattedAddress:
            data.formattedAddress || 'Transversal 8, Altamira, Chacao, Caracas, Venezuela',
          placeId: data.placeId ?? null,
          source: data.source || 'user_parcel_verified_google_maps',
          topography: data.topography ?? null,
        });
      }
    } catch {
      // Mantiene coordenadas exactas de Altamira (10.5077296, -66.8548157, 69) sin bloquear el visor 3D
    } finally {
      setIsLoadingTopography(false);
    }
  }, []);

  useEffect(() => {
    if (!hasWebGL2 || !apiKey) {
      setIsLoadingTopography(false);
      return;
    }
    void fetchVerifiedSiteTopography();
  }, [hasWebGL2, apiKey, fetchVerifiedSiteTopography]);

  // Posición exacta calibrada del modelo 3D sobre la obra en Altamira
  const modelPosition = useMemo(() => {
    const latOffset = calibration.offsetNorthMeters / METERS_PER_DEG_LAT;
    const lngMetersPerDeg =
      METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((ALTAMIRA_EXACT_COORDS.lat * Math.PI) / 180));
    const lngOffset = calibration.offsetEastMeters / lngMetersPerDeg;

    return {
      lat: ALTAMIRA_EXACT_COORDS.lat + latOffset,
      lng: ALTAMIRA_EXACT_COORDS.lng + lngOffset,
      altitude: calibration.altitudeOffset,
    };
  }, [
    calibration.offsetNorthMeters,
    calibration.offsetEastMeters,
    calibration.altitudeOffset,
  ]);

  // Métricas dimensionales reales en vivo acorde a la escala aplicada sobre la parcela
  const realWorldMetrics = useMemo(() => {
    const s = calibration.scale;
    const yFactor = calibration.coupleBuildingVerticalScale ? calibration.verticalScale : 1;
    return {
      parcelAreaM2: Math.round(GLB_PARCEL_AREA_AT_UNIT_SCALE * s * s),
      facadeWidthM: Math.round(GLB_TOWER_FACADE_AT_UNIT_SCALE * s * 10) / 10,
      heightAboveStreetM:
        Math.round(GLB_ABOVE_GROUND_HEIGHT_AT_UNIT_SCALE * s * yFactor * 10) / 10,
      recommendedBasementOffset: -Math.round(GLB_BASEMENT_DEPTH_AT_UNIT_SCALE * s * 10) / 10,
    };
  }, [calibration.scale, calibration.verticalScale, calibration.coupleBuildingVerticalScale]);

  // Escala 3D para Model3DElement como Vector3DLiteral explícito (paridad 1:1 con referente)
  const modelScale = useMemo<google.maps.Vector3DLiteral>(() => {
    const base = calibration.scale;
    const yFactor = calibration.coupleBuildingVerticalScale ? calibration.verticalScale : 1;
    return { x: base, y: base * yFactor, z: base };
  }, [calibration.scale, calibration.verticalScale, calibration.coupleBuildingVerticalScale]);

  // Orientación estrictamente normalizada en [0, 360) para google.maps.Orientation3DLiteral
  const modelOrientation = useMemo(
    () => ({
      heading: normalizeDeg360(calibration.heading),
      tilt: normalizeDeg360(calibration.tilt),
      roll: normalizeDeg360(calibration.roll),
    }),
    [calibration.heading, calibration.tilt, calibration.roll]
  );

  // Compresión óptica sutil del FOV vinculada a la escala vertical para acentuar la presencia del Ávila
  const dynamicFov = useMemo(() => {
    const normalized = Math.max(0, Math.min(1, (calibration.verticalScale - 1) / 2));
    return Math.round((40 - normalized * 9) * 10) / 10;
  }, [calibration.verticalScale]);

  // Polígono 2D (LatLngLiteral sin altitude:0 MSL) para <Flattener>: aplana solo edificaciones/árboles sobre el terreno real
  const parcelPadPath = useMemo<google.maps.LatLngLiteral[]>(
    () =>
      buildRealParcelPolygonLoop(
        modelPosition.lat,
        modelPosition.lng,
        calibration.scale,
        modelOrientation.heading,
        1.2,
        0
      ).map(({ lat, lng }) => ({ lat, lng })),
    [modelPosition.lat, modelPosition.lng, calibration.scale, modelOrientation.heading]
  );

  const parcelPerimeterPath = useMemo(
    () =>
      buildRealParcelPolygonLoop(
        modelPosition.lat,
        modelPosition.lng,
        calibration.scale,
        modelOrientation.heading,
        0.2,
        0.9
      ),
    [modelPosition.lat, modelPosition.lng, calibration.scale, modelOrientation.heading]
  );

  // URL absoluta HTTPS terminada estrictamente en `.glb` (sin query string `?v=...`):
  // el motor WASM de Google Maps 3D (mirth) identifica el formato glTF binario por sufijo `.glb`
  // y sanitiza `src` contra [data, http, https] (rechaza `blob:`).
  const modelSrc = useMemo(() => {
    if (typeof window === 'undefined') return DEFAULT_ARCHITECTURAL_GLB_URL;
    return new URL(DEFAULT_ARCHITECTURAL_GLB_URL, window.location.origin).toString();
  }, []);

  // Aplicar atributo de atribución obligatoria en el Web Component Map3DElement cuando monte
  const handleMap3DRef = useCallback((instance: Map3DRef | null) => {
    map3dRef.current = instance;
    if (instance?.map3d) {
      instance.map3d.setAttribute(
        'internal-usage-attribution-ids',
        'gmp_mcp_codeassist_v1_aistudio'
      );
    }
  }, []);

  // Sincronizar FOV dinámico en Map3DElement cuando cambia la escala vertical
  useEffect(() => {
    const el = map3dRef.current?.map3d;
    if (el) {
      el.fov = dynamicFov;
    }
  }, [dynamicFov]);

  // Desplazamiento incremental preciso en Norte/Sur y Este/Oeste
  const nudgePosition = useCallback((deltaNorthMeters: number, deltaEastMeters: number) => {
    setCalibration((prev) => ({
      ...prev,
      offsetNorthMeters: clampOffsetMeters(prev.offsetNorthMeters + deltaNorthMeters),
      offsetEastMeters: clampOffsetMeters(prev.offsetEastMeters + deltaEastMeters),
    }));
  }, []);

  // Rotación incremental normalizada en [0, 360) para evitar ángulos negativos en Model3DElement
  const rotateHeadingBy = useCallback((deltaDeg: number) => {
    setCalibration((prev) => ({
      ...prev,
      heading: normalizeDeg360(prev.heading + deltaDeg),
    }));
  }, []);

  // Atajos de teclado cuando el panel de calibración está abierto (↑↓←→ mover · Q/E rotar · Shift ×5)
  useEffect(() => {
    if (!isCalibrationOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const mult = e.shiftKey ? 5 : 1;
      const moveStep = nudgeStepMeters * mult;

      switch (e.key) {
        case 'ArrowUp':
          e.preventDefault();
          nudgePosition(moveStep, 0);
          break;
        case 'ArrowDown':
          e.preventDefault();
          nudgePosition(-moveStep, 0);
          break;
        case 'ArrowRight':
          e.preventDefault();
          nudgePosition(0, moveStep);
          break;
        case 'ArrowLeft':
          e.preventDefault();
          nudgePosition(0, -moveStep);
          break;
        case 'q':
        case 'Q':
          e.preventDefault();
          rotateHeadingBy(e.shiftKey ? -15 : -1);
          break;
        case 'e':
        case 'E':
          e.preventDefault();
          rotateHeadingBy(e.shiftKey ? 15 : 1);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCalibrationOpen, nudgeStepMeters, nudgePosition, rotateHeadingBy]);

  // Calcular ángulo 0°-360° al arrastrar la brújula interactiva de rotación
  const updateHeadingFromPointer = useCallback((clientX: number, clientY: number) => {
    const svg = dialSvgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    // 0° = Norte (arriba), crece en sentido horario hacia Este (derecha)
    const angleDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const snapped = Math.round(normalizeDeg360(angleDeg) * 2) / 2;
    setCalibration((prev) => ({ ...prev, heading: normalizeDeg360(snapped) }));
  }, []);

  // Clic directo sobre la obra en Photorealistic 3D Tiles para reubicar la maqueta con precisión
  const handleMapClick = useCallback(
    (event: Map3DClickEvent) => {
      if (!isPickMode) return;
      const pos = event.detail?.position;
      if (!pos) return;

      const clickedLat = typeof pos.lat === 'number' ? pos.lat : Number(pos.lat);
      const clickedLng = typeof pos.lng === 'number' ? pos.lng : Number(pos.lng);
      if (!Number.isFinite(clickedLat) || !Number.isFinite(clickedLng)) return;

      const lngMetersPerDeg =
        METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((ALTAMIRA_EXACT_COORDS.lat * Math.PI) / 180));
      const northM = clampOffsetMeters(
        Math.round((clickedLat - ALTAMIRA_EXACT_COORDS.lat) * METERS_PER_DEG_LAT * 4) / 4
      );
      const eastM = clampOffsetMeters(
        Math.round((clickedLng - ALTAMIRA_EXACT_COORDS.lng) * lngMetersPerDeg * 4) / 4
      );

      setCalibration((prev) => ({
        ...prev,
        offsetNorthMeters: northM,
        offsetEastMeters: eastM,
      }));
      setIsPickMode(false);
    },
    [isPickMode]
  );

  // Actualizar escala y ajustar automáticamente el empotramiento del sótano proporcionalmente
  const handleScaleChange = useCallback((nextScale: number) => {
    const clamped = Math.max(0.45, Math.min(1.2, Math.round(nextScale * 100) / 100));
    const syncedBasement =
      -Math.round((GLB_BASEMENT_DEPTH_AT_UNIT_SCALE * clamped - MAPS_GROUND_CLEARANCE_M) * 100) / 100;
    setCalibration((prev) => ({
      ...prev,
      scale: clamped,
      altitudeOffset: syncedBasement,
    }));
  }, []);

  const handleCopyCalibration = useCallback(() => {
    const summary = JSON.stringify(
      {
        lat: Number(modelPosition.lat.toFixed(7)),
        lng: Number(modelPosition.lng.toFixed(7)),
        scale: calibration.scale,
        heading: modelOrientation.heading,
        tilt: modelOrientation.tilt,
        roll: modelOrientation.roll,
        altitudeOffset: calibration.altitudeOffset,
        offsetNorthMeters: calibration.offsetNorthMeters,
        offsetEastMeters: calibration.offsetEastMeters,
        parcelAreaM2: realWorldMetrics.parcelAreaM2,
      },
      null,
      2
    );
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(summary);
      setCopiedCalib(true);
      window.setTimeout(() => setCopiedCalib(false), 2000);
    }
  }, [
    modelPosition.lat,
    modelPosition.lng,
    calibration.scale,
    calibration.altitudeOffset,
    calibration.offsetNorthMeters,
    calibration.offsetEastMeters,
    modelOrientation,
    realWorldMetrics.parcelAreaM2,
  ]);

  const stopCinematicTour = useCallback(() => {
    setIsTourActive(false);
    if (tourAdvanceTimerRef.current) {
      window.clearTimeout(tourAdvanceTimerRef.current);
      tourAdvanceTimerRef.current = null;
    }
    map3dRef.current?.stopCameraAnimation();
  }, []);

  const flyToPreset = useCallback(
    (preset: MapsCameraPresetId) => {
      stopCinematicTour();
      setActiveHotspotId(null);
      setActivePreset(preset);
      setIsOrbiting(false);
      const mapRef = map3dRef.current;
      if (!mapRef) return;

      mapRef.stopCameraAnimation();

      const target = geodeticConfig.getPresetCameraTarget(preset, {
        lat: modelPosition.lat,
        lng: modelPosition.lng,
        altitude: buildingPivotAltitudeMsl,
      });

      setLiveCamera({
        heading: Math.round(target.heading),
        tilt: Math.round(target.tilt),
        range: Math.round(target.range),
      });

      mapRef.flyCameraTo({
        endCamera: target,
        durationMillis: 1200,
      });
    },
    [geodeticConfig, modelPosition.lat, modelPosition.lng, buildingPivotAltitudeMsl, stopCinematicTour]
  );

  // Controles directos en pantalla para rotar, inclinar y enfocar la cámara 3D alrededor de la obra
  const adjustCamera3D = useCallback(
    (delta: {
      headingDelta?: number;
      absoluteHeading?: number;
      tiltDelta?: number;
      absoluteTilt?: number;
      rangeFactor?: number;
      recenterOnModel?: boolean;
    }) => {
      const mapRef = map3dRef.current;
      const el = mapRef?.map3d;
      if (!mapRef || !el) return;

      stopCinematicTour();
      setIsOrbiting(false);
      mapRef.stopCameraAnimation();

      const currentHeading =
        typeof el.heading === 'number' ? el.heading : liveCamera.heading;
      const currentTilt =
        typeof el.tilt === 'number' ? el.tilt : liveCamera.tilt;
      const currentRange =
        typeof el.range === 'number' && el.range > 10 ? el.range : liveCamera.range;

      const nextHeading =
        delta.absoluteHeading !== undefined
          ? normalizeDeg360(delta.absoluteHeading)
          : normalizeDeg360(currentHeading + (delta.headingDelta ?? 0));
      const nextTilt =
        delta.absoluteTilt !== undefined
          ? Math.max(0, Math.min(82, delta.absoluteTilt))
          : Math.max(0, Math.min(82, currentTilt + (delta.tiltDelta ?? 0)));
      const nextRange = delta.rangeFactor
        ? Math.max(46, Math.min(2200, Math.round(currentRange * delta.rangeFactor)))
        : currentRange;

      setLiveCamera({
        heading: Math.round(nextHeading),
        tilt: Math.round(nextTilt),
        range: Math.round(nextRange),
      });

      mapRef.flyCameraTo({
        endCamera: {
          center: {
            lat: modelPosition.lat,
            lng: modelPosition.lng,
            altitude: buildingPivotAltitudeMsl,
          },
          range: nextRange,
          tilt: nextTilt,
          heading: nextHeading,
          roll: 0,
        },
        durationMillis: 480,
      });
    },
    [
      liveCamera.heading,
      liveCamera.tilt,
      liveCamera.range,
      modelPosition.lat,
      modelPosition.lng,
      buildingPivotAltitudeMsl,
      stopCinematicTour,
    ]
  );

  // Control continuo inmediato para el deslizador de inclinación 3D (0° Cenital -> 80° Perspectiva 3D)
  const setCameraTiltImmediate = useCallback(
    (nextTiltDeg: number) => {
      const mapRef = map3dRef.current;
      const el = mapRef?.map3d;
      if (!mapRef || !el) return;

      stopCinematicTour();
      setIsOrbiting(false);
      mapRef.stopCameraAnimation();

      const clampedTilt = Math.max(0, Math.min(80, Math.round(nextTiltDeg)));
      const currentHeading =
        typeof el.heading === 'number' ? normalizeDeg360(el.heading) : liveCamera.heading;
      const currentRange =
        typeof el.range === 'number' && el.range > 10 ? el.range : liveCamera.range;

      el.center = {
        lat: modelPosition.lat,
        lng: modelPosition.lng,
        altitude: buildingPivotAltitudeMsl,
      };
      el.tilt = clampedTilt;
      el.heading = currentHeading;
      el.range = currentRange;

      setLiveCamera({
        heading: Math.round(currentHeading),
        tilt: clampedTilt,
        range: Math.round(currentRange),
      });
      handleCameraChanged();
    },
    [
      liveCamera.heading,
      liveCamera.range,
      modelPosition.lat,
      modelPosition.lng,
      buildingPivotAltitudeMsl,
      stopCinematicTour,
      handleCameraChanged,
    ]
  );

  // Modo Órbita 3D Directa: arrastrar con clic izquierdo o 1 dedo rota 360° e inclina 0°-80° alrededor del edificio
  const handleOrbitPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (interactionMode !== 'orbit' || isPickMode) return;
      const mapRef = map3dRef.current;
      const el = mapRef?.map3d;
      if (!mapRef || !el) return;

      stopCinematicTour();
      setIsOrbiting(false);
      mapRef.stopCameraAnimation();

      e.currentTarget.setPointerCapture(e.pointerId);
      const startHeading =
        typeof el.heading === 'number' ? normalizeDeg360(el.heading) : liveCamera.heading;
      const startTilt =
        typeof el.tilt === 'number' ? Math.max(0, Math.min(80, el.tilt)) : liveCamera.tilt;
      const startRange =
        typeof el.range === 'number' && el.range > 10 ? el.range : liveCamera.range;

      orbitDragStateRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startHeading,
        startTilt,
        range: startRange,
      };
      setIsDraggingOrbit(true);
    },
    [interactionMode, isPickMode, liveCamera.heading, liveCamera.tilt, liveCamera.range, stopCinematicTour]
  );

  const handleOrbitPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = orbitDragStateRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      const el = map3dRef.current?.map3d;
      if (!el) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;

      // Arrastrar horizontal gira 360° alrededor de Residencias Caroní; arrastrar vertical inclina 0°–80°
      const nextHeading = normalizeDeg360(drag.startHeading - dx * 0.36);
      const nextTilt = Math.max(0, Math.min(80, Math.round((drag.startTilt + dy * 0.28) * 10) / 10));

      el.center = {
        lat: modelPosition.lat,
        lng: modelPosition.lng,
        altitude: buildingPivotAltitudeMsl,
      };
      el.heading = nextHeading;
      el.tilt = nextTilt;
      el.range = drag.range;

      setLiveCamera({
        heading: Math.round(nextHeading),
        tilt: Math.round(nextTilt),
        range: Math.round(drag.range),
      });
    },
    [modelPosition.lat, modelPosition.lng, buildingPivotAltitudeMsl]
  );

  const handleOrbitPointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const drag = orbitDragStateRef.current;
      if (!drag.active || drag.pointerId !== e.pointerId) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      orbitDragStateRef.current.active = false;
      orbitDragStateRef.current.pointerId = null;
      setIsDraggingOrbit(false);
      handleCameraChanged();
    },
    [handleCameraChanged]
  );

  const handleOrbitWheel = useCallback(
    (e: React.WheelEvent<HTMLDivElement>) => {
      if (interactionMode !== 'orbit' || isPickMode) return;
      const mapRef = map3dRef.current;
      const el = mapRef?.map3d;
      if (!mapRef || !el) return;

      e.preventDefault();
      stopCinematicTour();
      setIsOrbiting(false);
      mapRef.stopCameraAnimation();

      const currentRange =
        typeof el.range === 'number' && el.range > 10 ? el.range : liveCamera.range;
      const zoomFactor = e.deltaY > 0 ? 1.1 : 0.91;
      const nextRange = Math.max(46, Math.min(2000, Math.round(currentRange * zoomFactor)));

      el.center = {
        lat: modelPosition.lat,
        lng: modelPosition.lng,
        altitude: buildingPivotAltitudeMsl,
      };
      el.range = nextRange;
      orbitDragStateRef.current.range = nextRange;

      setLiveCamera((prev) => ({ ...prev, range: nextRange }));
      handleCameraChanged();
    },
    [
      interactionMode,
      isPickMode,
      liveCamera.range,
      modelPosition.lat,
      modelPosition.lng,
      buildingPivotAltitudeMsl,
      stopCinematicTour,
      handleCameraChanged,
    ]
  );

  // Coordenadas geográficas en tiempo real para los 3 puntos de interés arquitectónicos sobre el edificio
  const hotspotGeoPositions = useMemo(() => {
    const rad = (modelOrientation.heading * Math.PI) / 180;
    const cosH = Math.cos(rad);
    const sinH = Math.sin(rad);
    const metersPerDegLng =
      METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((modelPosition.lat * Math.PI) / 180));

    return ARCHITECTURAL_HOTSPOTS.map((spot) => {
      const scaledEast = spot.offsetEastM * calibration.scale;
      const scaledNorth = spot.offsetNorthM * calibration.scale;
      const rotEast = scaledEast * cosH + scaledNorth * sinH;
      const rotNorth = -scaledEast * sinH + scaledNorth * cosH;

      return {
        ...spot,
        position: {
          lat: modelPosition.lat + rotNorth / METERS_PER_DEG_LAT,
          lng: modelPosition.lng + rotEast / metersPerDegLng,
          altitude: spot.altitudeAboveGround,
        },
      };
    });
  }, [modelPosition.lat, modelPosition.lng, modelOrientation.heading, calibration.scale]);

  const activeHotspot = useMemo(
    () => ARCHITECTURAL_HOTSPOTS.find((spot) => spot.id === activeHotspotId) ?? null,
    [activeHotspotId]
  );

  const flyToHotspot = useCallback(
    (spot: ArchitecturalHotspot) => {
      stopCinematicTour();
      setIsOrbiting(false);
      setActiveHotspotId(spot.id);
      const mapRef = map3dRef.current;
      if (!mapRef) return;

      mapRef.stopCameraAnimation();
      mapRef.flyCameraTo({
        endCamera: {
          center: {
            lat: modelPosition.lat,
            lng: modelPosition.lng,
            altitude: Math.round((parcelGroundMsl + spot.camera.focusHeightAboveGround) * 10) / 10,
          },
          range: spot.camera.range,
          tilt: spot.camera.tilt,
          heading: spot.camera.heading,
          roll: 0,
        },
        durationMillis: 1300,
      });

      setLiveCamera({
        heading: Math.round(spot.camera.heading),
        tilt: Math.round(spot.camera.tilt),
        range: Math.round(spot.camera.range),
      });
    },
    [modelPosition.lat, modelPosition.lng, parcelGroundMsl, stopCinematicTour]
  );

  // Vuelo guiado a una parada específica del Tour Aéreo Cinematográfico
  const flyToTourStep = useCallback(
    (stepIdx: number, autoAdvance: boolean) => {
      const safeIdx = ((stepIdx % CINEMATIC_TOUR_STOPS.length) + CINEMATIC_TOUR_STOPS.length) % CINEMATIC_TOUR_STOPS.length;
      const stop = CINEMATIC_TOUR_STOPS[safeIdx];
      setTourStepIndex(safeIdx);
      setActivePreset(stop.preset);
      setActiveHotspotId(null);
      setIsOrbiting(false);

      if (tourAdvanceTimerRef.current) {
        window.clearTimeout(tourAdvanceTimerRef.current);
        tourAdvanceTimerRef.current = null;
      }

      const mapRef = map3dRef.current;
      if (mapRef) {
        mapRef.stopCameraAnimation();
        mapRef.flyCameraTo({
          endCamera: {
            center: {
              lat: modelPosition.lat,
              lng: modelPosition.lng,
              altitude: Math.round((parcelGroundMsl + stop.focusHeightAboveGround) * 10) / 10,
            },
            range: stop.range,
            tilt: stop.tilt,
            heading: stop.heading,
            roll: 0,
          },
          durationMillis: stop.durationMillis,
        });
      }

      setLiveCamera({
        heading: Math.round(stop.heading),
        tilt: Math.round(stop.tilt),
        range: Math.round(stop.range),
      });

      if (autoAdvance) {
        tourAdvanceTimerRef.current = window.setTimeout(() => {
          flyToTourStep(safeIdx + 1, true);
        }, stop.durationMillis + 4200);
      }
    },
    [modelPosition.lat, modelPosition.lng, parcelGroundMsl]
  );

  const toggleCinematicTour = useCallback(() => {
    if (isTourActive) {
      stopCinematicTour();
    } else {
      setIsTourActive(true);
      setIsCalibrationOpen(false);
      flyToTourStep(0, true);
    }
  }, [isTourActive, stopCinematicTour, flyToTourStep]);

  const resetToOriginalPosition = useCallback(() => {
    stopCinematicTour();
    setActiveHotspotId(null);
    setCalibration({
      ...DEFAULT_CALIBRATION,
      heading: geodeticConfig.glbAxisSync.baseModelOrientation.heading,
      tilt: geodeticConfig.glbAxisSync.baseModelOrientation.tilt,
      roll: geodeticConfig.glbAxisSync.baseModelOrientation.roll,
    });
    setFlattenParcelPad(true);
    setShowParcelOutline(true);
    setIsPickMode(false);
    setActivePreset('avila');
    setIsOrbiting(false);
    try {
      window.localStorage.removeItem(CALIBRATION_STORAGE_KEY);
      window.localStorage.removeItem(MAPS_CAMERA_STORAGE_KEY);
      setLastSavedTime(null);
    } catch {
      // Ignorar entornos sin almacenamiento disponible
    }
    const mapRef = map3dRef.current;
    if (mapRef) {
      mapRef.stopCameraAnimation();
      const heroTarget = geodeticConfig.getPresetCameraTarget('avila', {
        lat: ALTAMIRA_EXACT_COORDS.lat,
        lng: ALTAMIRA_EXACT_COORDS.lng,
        altitude: buildingPivotAltitudeMsl,
      });
      setLiveCamera({
        heading: Math.round(heroTarget.heading),
        tilt: Math.round(heroTarget.tilt),
        range: Math.round(heroTarget.range),
      });
      mapRef.flyCameraTo({
        endCamera: heroTarget,
        durationMillis: 1000,
      });
    }
  }, [geodeticConfig, buildingPivotAltitudeMsl, stopCinematicTour]);

  const toggleOrbit360 = useCallback(() => {
    const mapRef = map3dRef.current;
    if (!mapRef) return;

    stopCinematicTour();
    setActiveHotspotId(null);

    if (isOrbiting) {
      mapRef.stopCameraAnimation();
      setIsOrbiting(false);
    } else {
      setIsOrbiting(true);
      mapRef.flyCameraAround({
        camera: {
          center: {
            lat: modelPosition.lat,
            lng: modelPosition.lng,
            altitude: buildingPivotAltitudeMsl,
          },
          range: 142,
          tilt: 66,
          heading: liveCamera.heading,
          roll: 0,
        },
        durationMillis: 28000,
        repeatCount: 1,
      });
    }
  }, [
    isOrbiting,
    liveCamera.heading,
    modelPosition.lat,
    modelPosition.lng,
    buildingPivotAltitudeMsl,
    stopCinematicTour,
  ]);

  // SVG de perfil topográfico en corte (Altamira -> Parque Nacional El Ávila)
  const elevationSvgPaths = useMemo(() => {
    const topo = siteLocation.topography;
    if (!topo || topo.samples.length < 2) return null;

    const W = 240;
    const H = 64;
    const padX = 6;
    const padBottom = 8;
    const usableH = H - padBottom - 8;
    const maxRefRise = Math.max(topo.netRiseMeters, 400);
    const effectiveMax =
      maxRefRise / Math.min(2.6, Math.max(0.85, calibration.verticalScale * 0.72));

    const points = topo.samples.map((s, idx) => {
      const x = padX + (idx / (topo.samples.length - 1)) * (W - padX * 2);
      const ratio = Math.min(1, Math.max(0, s.riseMeters / effectiveMax));
      const y = H - padBottom - ratio * usableH;
      return { x, y };
    });

    const lineD = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaD = `${lineD} L ${(W - padX).toFixed(1)} ${(H - padBottom).toFixed(1)} L ${padX.toFixed(1)} ${(H - padBottom).toFixed(1)} Z`;

    return { lineD, areaD, width: W, height: H };
  }, [siteLocation.topography, calibration.verticalScale]);

  // Fallback CF3: sin WebGL2 disponible
  if (!hasWebGL2) {
    return (
      <div className="w-full h-full min-h-[360px] flex flex-col items-center justify-center bg-[#14120E] text-[#FAF8F5] px-6 text-center gap-4">
        <Globe className="w-10 h-10 text-[#C9A86A]" />
        <div className="max-w-md space-y-1.5">
          <h3 className="font-display text-lg text-[#FAF8F5]">
            Google Maps Photorealistic 3D Tiles requiere WebGL2 activo
          </h3>
          <p className="text-xs text-[#C9C4B5] leading-relaxed">
            Este navegador o entorno no expone aceleración gráfica WebGL2 para renderizar los
            mosaicos fotorealistas 3D. Puedes explorar la maqueta calibrada en el Estudio 3D o las
            Plantas Técnicas 2D.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onSwitchToStudio3D}
            className="font-meta text-[10px] px-4 py-2 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer"
          >
            VOLVER A ESTUDIO 3D
          </button>
          <button
            onClick={onSwitchToFloorPlan}
            className="font-meta text-[10px] px-4 py-2 rounded-full border border-[#C9A86A]/40 text-[#FAF8F5] hover:bg-white/5 cursor-pointer"
          >
            VER PLANTA 2D
          </button>
        </div>
      </div>
    );
  }

  // Fallback sin API key configurada
  if (!apiKey) {
    return (
      <div className="w-full h-full min-h-[360px] flex flex-col items-center justify-center bg-[#14120E] text-[#FAF8F5] px-6 text-center gap-4">
        <MapPin className="w-10 h-10 text-[#C9A86A]" />
        <div className="max-w-md space-y-1.5">
          <h3 className="font-display text-lg text-[#FAF8F5]">
            Llave de Google Maps Platform pendiente
          </h3>
          <p className="text-xs text-[#C9C4B5] leading-relaxed">
            Configura la variable <code className="text-[#C9A86A]">VITE_GOOGLE_MAPS_API_KEY</code>{' '}
            para activar la capa de Photorealistic 3D Tiles en Altamira (10.5077296, -66.8548157).
          </p>
        </div>
        <button
          onClick={onSwitchToStudio3D}
          className="font-meta text-[10px] px-4 py-2 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer"
        >
          EXPLORAR EN ESTUDIO 3D
        </button>
      </div>
    );
  }

  const map3DAttributionProps = {
    internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
  } as Partial<Map3DProps>;

  const activeTourStop = isTourActive ? CINEMATIC_TOUR_STOPS[tourStepIndex] : null;

  return (
    <div
      className={`relative w-full h-full min-h-[360px] bg-[#0F0E0C] overflow-hidden ${
        isPickMode ? 'cursor-crosshair' : ''
      }`}
    >
      <APIProvider
        apiKey={apiKey}
        libraries={['maps3d', 'marker']}
        language="es"
        region="VE"
        solutionChannel="gmp_mcp_codeassist_v1_aistudio"
        onError={() => {
          setMapLoadError(
            'Error al cargar Google Maps JavaScript API. Verifica la conexión o la cuota de tu cuenta.'
          );
        }}
      >
        <Map3D
          ref={handleMap3DRef}
          id="residencias-caroni-maps-3d"
          mode={mapMode}
          gestureHandling={GestureHandling.GREEDY}
          defaultUIHidden
          defaultCenter={initialDefaultCamera.center}
          defaultRange={initialDefaultCamera.range}
          defaultHeading={initialDefaultCamera.heading}
          defaultTilt={initialDefaultCamera.tilt}
          defaultRoll={initialDefaultCamera.roll}
          fov={dynamicFov}
          minTilt={0}
          maxTilt={82}
          description="Terreno topográfico real Photorealistic 3D Tiles de Residencias Caroní en Altamira frente al Parque Nacional El Ávila"
          style={{ width: '100%', height: '100%' }}
          onClick={handleMapClick}
          onCameraChanged={handleCameraChanged}
          onSteadyChange={(event) => {
            if (event.detail?.isSteady) setIsTerrainReady(true);
          }}
          onAnimationEnd={() => {
            setIsOrbiting(false);
            handleCameraChanged();
          }}
          onError={() => {
            setMapLoadError(
              'El visor Photorealistic 3D Tiles no pudo inicializar los mosaicos 3D en este dispositivo.'
            );
          }}
          {...map3DAttributionProps}
        >
          {/* Aplanamiento exacto del polígono de la obra (sin invadir Transversal 8 ni vecinos) */}
          {flattenParcelPad && <Flattener path={parcelPadPath} />}

          {/* Perímetro achaflanado real de la parcela acorde a la escala actual */}
          {showParcelOutline && (
            <Polygon3D
              path={parcelPerimeterPath}
              altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
              strokeColor="#C9A86A"
              strokeWidth={2}
              fillColor="rgba(201, 168, 106, 0.12)"
            />
          )}

          {/* Modelo Arquitectónico Real GLB proporcionado al área real de la obra */}
          <Model3D
            ref={model3dRef}
            src={modelSrc}
            position={modelPosition}
            altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
            scale={modelScale}
            orientation={modelOrientation}
          />

          {/* Marcador 3D Institucional sobre la cubierta de Residencias Caroní */}
          {showSitePin && (
            <Marker3D
              position={{
                lat: modelPosition.lat,
                lng: modelPosition.lng,
                altitude: Math.max(24, realWorldMetrics.heightAboveStreetM + 6),
              }}
              altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
              extruded
              onClick={() => flyToPreset('avila')}
              label={
                siteLocation.topography
                  ? `Residencias Caroní · ${Math.round(siteLocation.topography.parcelElevationMeters)} m s.n.m.`
                  : 'Residencias Caroní · Altamira'
              }
            >
              <Pin
                background="#1B1813"
                borderColor="#C9A86A"
                glyphColor="#C9A86A"
                scale={0.85}
              />
            </Marker3D>
          )}

          {/* Puntos de Interés Arquitectónicos Interactivos 3D sobre la edificación */}
          {showSitePin &&
            hotspotGeoPositions.map((spot) => (
              <Marker3D
                key={spot.id}
                position={spot.position}
                altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
                extruded
                onClick={() => flyToHotspot(spot)}
                label={spot.shortLabel}
              >
                <Pin
                  background={activeHotspotId === spot.id ? '#C9A86A' : '#14120E'}
                  borderColor="#C9A86A"
                  glyphColor={activeHotspotId === spot.id ? '#0A0908' : '#FAF8F5'}
                  scale={activeHotspotId === spot.id ? 0.8 : 0.66}
                />
              </Marker3D>
            ))}
        </Map3D>
      </APIProvider>

      {/* Viñeta cinematográfica: da contraste a la interfaz sin tapar el paisaje */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-40 z-[5] bg-gradient-to-b from-[#0F0E0C]/80 via-[#0F0E0C]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-52 z-[5] bg-gradient-to-t from-[#0F0E0C]/90 via-[#0F0E0C]/35 to-transparent"
      />

      {/* Capa Interactiva de Órbita 3D Directa: arrastrar gira 360° e inclina 0°-80° sin teclas auxiliares */}
      {interactionMode === 'orbit' && !isPickMode && !mapLoadError && (
        <div
          role="application"
          aria-label="Vista 3D del terreno de Residencias Caroní. Arrastra para girar e inclinar; usa la rueda para acercar o alejar."
          onPointerDown={(e) => {
            if (showGestureHint) dismissGestureHint();
            handleOrbitPointerDown(e);
          }}
          onPointerMove={handleOrbitPointerMove}
          onPointerUp={handleOrbitPointerUp}
          onPointerCancel={handleOrbitPointerUp}
          onWheel={(e) => {
            if (showGestureHint) dismissGestureHint();
            handleOrbitWheel(e);
          }}
          className={`absolute inset-0 z-10 touch-none select-none ${
            isDraggingOrbit ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />
      )}

      {/* Carga del terreno: cubre el lienzo hasta que los mosaicos 3D se estabilizan */}
      {!mapLoadError && (
        <div
          role="status"
          aria-live="polite"
          aria-hidden={isTerrainReady}
          className={`absolute inset-0 z-[35] grid place-items-center bg-[#0F0E0C] transition-opacity duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            isTerrainReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="flex flex-col items-center gap-3 px-6 text-center">
            <Mountain className="w-7 h-7 text-[#C9A86A]" strokeWidth={1.25} aria-hidden="true" />
            <p className="font-display text-2xl text-[#FAF8F5] text-balance">
              Cargando el terreno de Altamira
            </p>
            <p className="max-w-xs text-[13px] leading-relaxed text-[#C9C4B5]">
              Del Ávila a la Transversal 8, en mosaicos fotorrealistas 3D.
            </p>
            <div className="relative mt-2 h-px w-44 overflow-hidden bg-[#C9A86A]/20" aria-hidden="true">
              <span className="terrain-load-bar absolute inset-y-0 left-0 w-1/3 bg-[#C9A86A]" />
            </div>
          </div>
        </div>
      )}

      {/* Banner guía activo cuando el usuario está seleccionando el centro exacto de la obra */}
      {isPickMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 pointer-events-auto bg-[#C9A86A] text-[#0A0908] px-4 py-2 rounded-full shadow-xl flex items-center gap-2.5 font-meta text-[10px] font-bold tracking-[0.12em]">
          <Crosshair className="w-3.5 h-3.5" />
          <span className="whitespace-nowrap">HAZ CLIC SOBRE EL CENTRO DE LA OBRA PARA ANCLAR LA MAQUETA</span>
          <button
            onClick={() => setIsPickMode(false)}
            className="ml-1 px-2.5 py-0.5 rounded-full bg-[#0A0908]/15 hover:bg-[#0A0908]/25 cursor-pointer whitespace-nowrap"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Aviso si el visor no pudo iniciar */}
      {mapLoadError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#14120E] px-6 text-center gap-4">
          <Globe className="w-8 h-8 text-[#C9A86A]" strokeWidth={1.25} />
          <p className="font-display text-xl text-[#FAF8F5]">El terreno 3D no está disponible</p>
          <p className="text-[13px] text-[#C9C4B5] max-w-sm leading-relaxed">{mapLoadError}</p>
          <button
            onClick={onSwitchToStudio3D}
            className="font-meta text-[10px] px-5 h-10 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer hover:bg-[#D8BA7E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F5]"
          >
            Ver la maqueta 3D
          </button>
        </div>
      )}

      {/* Ubicación: texto sobre la viñeta, sin tarjeta, para que el paisaje mande */}
      <div className="absolute top-4 left-4 sm:top-6 sm:left-6 z-30 pointer-events-none max-w-[calc(100%-88px)] sm:max-w-md [text-shadow:0_1px_14px_rgba(0,0,0,0.65)]">
        <h3 className="font-display text-2xl sm:text-[2rem] leading-[1.05] text-[#FAF8F5]">
          Residencias Caroní
        </h3>
        <p className="mt-1 text-[13px] sm:text-sm text-[#EFEBE0]">Transversal 8 · Altamira, Caracas</p>
        <p className="mt-2 font-mono text-[11px] tabular-nums text-[#E6D6B3]">
          {Math.round(parcelGroundMsl)} m s.n.m.
          <span className="mx-1.5 text-[#C9A86A]/60" aria-hidden="true">·</span>
          {realWorldMetrics.parcelAreaM2} m²
          <span className="mx-1.5 text-[#C9A86A]/60" aria-hidden="true">·</span>
          {realWorldMetrics.heightAboveStreetM} m de altura
        </p>
        {canCalibrate && (
          <p className="mt-1 font-mono text-[10px] tabular-nums text-[#C9C4B5]/80">
            Inclinación {liveCamera.tilt}° · Azimut {liveCamera.heading}° · {liveCamera.range} m
          </p>
        )}
      </div>

      {/* Ficha editorial del recorrido aéreo o del punto de interés activo */}
      {(activeTourStop || activeHotspot) && !isCalibrationOpen && (
        <div className="absolute z-30 pointer-events-auto left-3 right-[64px] bottom-[112px] sm:left-auto sm:bottom-auto sm:top-6 sm:right-[76px] sm:w-[320px] bg-[#14120E]/90 backdrop-blur-xl border border-white/10 rounded-2xl p-4 shadow-[0_18px_44px_rgba(0,0,0,0.6)] text-[#FAF8F5]">
          {activeTourStop ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] tabular-nums text-[#C9A86A]">
                  {tourStepIndex + 1} / {CINEMATIC_TOUR_STOPS.length}
                </span>
                <button
                  onClick={stopCinematicTour}
                  aria-label="Cerrar recorrido aéreo"
                  className="w-8 h-8 -mr-1.5 -mt-1 grid place-items-center rounded-full text-[#C9C4B5] hover:text-white hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h4 className="font-display text-xl text-[#FAF8F5] leading-tight text-balance">
                {activeTourStop.title}
              </h4>
              <div className="text-xs text-[#E6D6B3] mt-0.5">{activeTourStop.subtitle}</div>
              <p className="text-[13px] text-[#D9D4C7] leading-relaxed mt-2.5">
                {activeTourStop.description}
              </p>
              <div className="flex items-center justify-between gap-2 mt-4">
                <button
                  onClick={() => flyToTourStep(tourStepIndex - 1, true)}
                  aria-label="Parada anterior"
                  className="w-9 h-9 grid place-items-center rounded-full border border-white/15 hover:border-[#C9A86A]/60 text-[#FAF8F5] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {CINEMATIC_TOUR_STOPS.map((stop, idx) => (
                    <button
                      key={stop.id}
                      onClick={() => flyToTourStep(idx, true)}
                      aria-label={`Ir a la parada ${idx + 1}: ${stop.title}`}
                      aria-current={idx === tourStepIndex ? 'step' : undefined}
                      className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                        idx === tourStepIndex ? 'w-6 bg-[#C9A86A]' : 'w-1.5 bg-white/30 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
                <button
                  onClick={() => flyToTourStep(tourStepIndex + 1, true)}
                  aria-label="Parada siguiente"
                  className="w-9 h-9 grid place-items-center rounded-full bg-[#C9A86A] text-[#0A0908] hover:bg-[#D8BA7E] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F5]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </>
          ) : activeHotspot ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#E6D6B3]">{activeHotspot.subtitle}</span>
                <button
                  onClick={() => setActiveHotspotId(null)}
                  aria-label="Cerrar ficha"
                  className="w-8 h-8 -mr-1.5 -mt-1 grid place-items-center rounded-full text-[#C9C4B5] hover:text-white hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h4 className="font-display text-xl text-[#FAF8F5] leading-tight text-balance">
                {activeHotspot.label}
              </h4>
              <p className="text-[13px] text-[#D9D4C7] leading-relaxed mt-2">
                {activeHotspot.description}
              </p>
              <div className="flex flex-wrap gap-2 mt-4">
                <button
                  onClick={onSwitchToStudio3D}
                  className="font-meta text-[10px] h-9 px-4 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer hover:bg-[#D8BA7E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F5]"
                >
                  Ver maqueta 3D
                </button>
                <button
                  onClick={onSwitchToFloorPlan}
                  className="font-meta text-[10px] h-9 px-4 rounded-full border border-white/20 hover:border-[#C9A86A]/60 text-[#FAF8F5] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
                >
                  Ver planta 2D
                </button>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* Riel de cámara: brújula, acercar/alejar, centrar y modos de navegación */}
      <div className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-30 pointer-events-auto flex flex-col items-center gap-2.5">
        <button
          onClick={() => adjustCamera3D({ absoluteHeading: 0 })}
          aria-label={`Orientar al norte, hacia El Ávila (rumbo actual ${liveCamera.heading}°)`}
          title="Orientar al norte (El Ávila)"
          className="relative w-11 h-11 grid place-items-center rounded-full bg-[#14120E]/80 backdrop-blur-md border border-white/10 shadow-[0_8px_22px_rgba(0,0,0,0.45)] cursor-pointer hover:border-[#C9A86A]/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
        >
          <svg
            viewBox="0 0 40 40"
            className="w-9 h-9 transition-transform duration-300 ease-out"
            style={{ transform: `rotate(${-liveCamera.heading}deg)` }}
            aria-hidden="true"
          >
            <path d="M20 6 L24 20 L20 18 L16 20 Z" fill="#C9A86A" />
            <path d="M20 34 L24 20 L20 22 L16 20 Z" fill="#6B665B" />
            <text x="20" y="5.5" textAnchor="middle" fontSize="6" fontWeight="700" fill="#FAF8F5" fontFamily="Inter, sans-serif">
              N
            </text>
          </svg>
        </button>

        <div className="flex flex-col rounded-full bg-[#14120E]/80 backdrop-blur-md border border-white/10 p-1 shadow-[0_8px_22px_rgba(0,0,0,0.45)]">
          {[
            { label: 'Acercar', icon: Plus, onClick: () => adjustCamera3D({ rangeFactor: 0.78 }) },
            { label: 'Alejar', icon: Minus, onClick: () => adjustCamera3D({ rangeFactor: 1.28 }) },
            { label: 'Centrar en Residencias Caroní', icon: Focus, onClick: () => flyToPreset('avila') },
          ].map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              onClick={onClick}
              aria-label={label}
              title={label}
              className="w-9 h-9 grid place-items-center rounded-full text-[#EFEBE0] hover:text-white hover:bg-white/10 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>

        <div className="flex flex-col rounded-full bg-[#14120E]/80 backdrop-blur-md border border-white/10 p-1 shadow-[0_8px_22px_rgba(0,0,0,0.45)]">
          {[
            {
              label: isOrbiting ? 'Detener giro de 360°' : 'Girar 360° alrededor del edificio',
              icon: RotateCw,
              active: isOrbiting,
              spin: isOrbiting,
              onClick: toggleOrbit360,
            },
            {
              label:
                interactionMode === 'pan'
                  ? 'Volver a girar alrededor del edificio'
                  : 'Explorar el vecindario libremente',
              icon: Hand,
              active: interactionMode === 'pan',
              spin: false,
              onClick: () => setInteractionMode((prev) => (prev === 'pan' ? 'orbit' : 'pan')),
            },
            {
              label: mapMode === MapMode.HYBRID ? 'Ocultar nombres de calles' : 'Mostrar nombres de calles',
              icon: Layers,
              active: mapMode === MapMode.HYBRID,
              spin: false,
              onClick: () =>
                setMapMode((prev) => (prev === MapMode.HYBRID ? MapMode.SATELLITE : MapMode.HYBRID)),
            },
          ].map(({ label, icon: Icon, active, spin, onClick }) => (
            <button
              key={label}
              onClick={onClick}
              aria-label={label}
              aria-pressed={active}
              title={label}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                active ? 'bg-[#C9A86A] text-[#0A0908]' : 'text-[#EFEBE0] hover:text-white hover:bg-white/10'
              }`}
            >
              <Icon className={`w-4 h-4 ${spin ? 'animate-spin [animation-duration:3s] motion-reduce:animate-none' : ''}`} />
            </button>
          ))}
        </div>

        {canCalibrate && (
          <div className="flex flex-col rounded-full bg-[#14120E]/80 backdrop-blur-md border border-dashed border-[#C9A86A]/50 p-1">
            <button
              onClick={() => setIsCalibrationOpen((prev) => !prev)}
              aria-label="Ajustar posición de la maqueta en obra (solo calibración)"
              aria-pressed={isCalibrationOpen}
              title="Ajustar en obra (solo calibración)"
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-colors ${
                isCalibrationOpen ? 'bg-[#C9A86A] text-[#0A0908]' : 'text-[#C9A86A] hover:bg-white/10'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              onClick={() => persistLiveMapsState(true)}
              aria-label="Guardar cámara y posición actuales (solo calibración)"
              title={savedHereFeedback ? `Guardado${lastSavedTime ? ` · ${lastSavedTime}` : ''}` : 'Guardar cámara (solo calibración)'}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-colors ${
                savedHereFeedback ? 'bg-emerald-600 text-white' : 'text-[#C9A86A] hover:bg-white/10'
              }`}
            >
              {savedHereFeedback ? <Check className="w-4 h-4" /> : <BookmarkCheck className="w-4 h-4" />}
            </button>
          </div>
        )}
      </div>

      {/* Pista de primer uso: cómo moverse por el terreno */}
      {showGestureHint && interactionMode === 'orbit' && !isTourActive && (
        <div
          role="status"
          className="maps3d-hint absolute left-1/2 -translate-x-1/2 bottom-[112px] sm:bottom-[120px] z-30 pointer-events-auto flex items-center gap-2.5 rounded-full bg-[#14120E]/88 backdrop-blur-md border border-white/10 pl-4 pr-1 py-1 text-[13px] text-[#EFEBE0] shadow-[0_10px_28px_rgba(0,0,0,0.5)] whitespace-nowrap"
        >
          <Hand className="w-4 h-4 text-[#C9A86A] shrink-0" aria-hidden="true" />
          <span>
            {isCoarsePointer
              ? 'Desliza para girar · usa + y − para acercar'
              : 'Arrastra para girar · rueda para acercar'}
          </span>
          <button
            onClick={dismissGestureHint}
            aria-label="Cerrar sugerencia"
            className="w-8 h-8 grid place-items-center rounded-full text-[#C9C4B5] hover:text-white hover:bg-white/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Barra inferior: recorrido aéreo, encuadres y puntos clave.
          Deja libre la franja inferior donde Google Maps exige mostrar su logotipo y atribución. */}
      <div className="absolute inset-x-0 bottom-0 z-30 pointer-events-none flex items-end px-3 pb-12 sm:px-6 sm:pb-12">
        <nav
          aria-label="Encuadres del terreno"
          className="maps3d-scenes pointer-events-auto flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar"
        >
          <button
            onClick={toggleCinematicTour}
            aria-pressed={isTourActive}
            className={`shrink-0 h-10 pl-3.5 pr-4 rounded-full font-meta text-[10.5px] font-bold flex items-center gap-2 cursor-pointer transition-colors shadow-[0_8px_22px_rgba(0,0,0,0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F5] ${
              isTourActive
                ? 'bg-[#FAF8F5] text-[#14120E]'
                : 'bg-[#C9A86A] text-[#0A0908] hover:bg-[#D8BA7E]'
            }`}
          >
            {isTourActive ? (
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            )}
            <span>{isTourActive ? 'Detener recorrido' : 'Recorrido aéreo'}</span>
          </button>

          <span className="shrink-0 w-px h-6 bg-white/15 mx-1" aria-hidden="true" />

          {(
            [
              { id: 'avila', label: 'El Ávila' },
              { id: 'street', label: 'Fachada' },
              { id: 'penthouse', label: 'Penthouse' },
              { id: 'aerial', label: 'Aérea' },
              { id: 'ridge', label: 'Corredor' },
              { id: 'top', label: 'Planta' },
            ] as const
          ).map((preset) => {
            const isActive =
              activePreset === preset.id && !isOrbiting && !activeHotspotId && !isTourActive;
            return (
              <button
                key={preset.id}
                onClick={() => flyToPreset(preset.id)}
                aria-pressed={isActive}
                className={`shrink-0 h-10 px-4 rounded-full text-[13px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                  isActive
                    ? 'bg-[#FAF8F5] text-[#14120E] font-semibold'
                    : 'bg-[#14120E]/75 backdrop-blur-md border border-white/15 text-[#EFEBE0] hover:text-white hover:border-white/35'
                }`}
              >
                {preset.label}
              </button>
            );
          })}

          <span className="shrink-0 w-px h-6 bg-white/15 mx-1" aria-hidden="true" />

          {ARCHITECTURAL_HOTSPOTS.map((spot) => {
            const isActive = activeHotspotId === spot.id;
            return (
              <button
                key={spot.id}
                onClick={() => flyToHotspot(spot)}
                aria-pressed={isActive}
                className={`shrink-0 h-10 pl-3 pr-4 rounded-full text-[13px] flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                  isActive
                    ? 'bg-[#C9A86A] text-[#0A0908] font-semibold'
                    : 'bg-[#14120E]/75 backdrop-blur-md border border-white/15 text-[#EFEBE0] hover:text-white hover:border-white/35'
                }`}
              >
                <MapPin className={`w-3.5 h-3.5 ${isActive ? '' : 'text-[#C9A86A]'}`} aria-hidden="true" />
                {spot.shortLabel}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Perfil topográfico real: Altamira → Parque Nacional El Ávila.
          Ocupa la esquina superior derecha y cede el sitio a la ficha del recorrido o del punto activo. */}
      {!(activeTourStop || activeHotspot) && !isCalibrationOpen && (
        <figure className="hidden lg:block absolute top-6 right-[76px] z-30 pointer-events-auto w-[272px] bg-[#14120E]/80 backdrop-blur-md border border-white/10 rounded-2xl px-4 pt-3 pb-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)] text-[#FAF8F5]">
          <figcaption className="flex items-baseline justify-between gap-2">
            <span className="font-display text-base leading-none">Hacia El Ávila</span>
            <span className="font-mono text-[10px] tabular-nums text-[#C9C4B5]">3,6 km al norte</span>
          </figcaption>

          {siteLocation.topography && elevationSvgPaths ? (
            <>
              <svg
                viewBox={`0 0 ${elevationSvgPaths.width} ${elevationSvgPaths.height}`}
                className="w-full h-[54px] mt-2 overflow-visible"
                role="img"
                aria-label={`Perfil topográfico: de ${Math.round(siteLocation.topography.parcelElevationMeters)} m en la parcela a ${Math.round(siteLocation.topography.avilaMaxElevationMeters)} m en El Ávila`}
              >
                <defs>
                  <linearGradient id="avilaTopoFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#C9A86A" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#C9A86A" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={elevationSvgPaths.areaD} fill="url(#avilaTopoFill)" />
                <path
                  d={elevationSvgPaths.lineD}
                  fill="none"
                  stroke="#C9A86A"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>

              <dl className="grid grid-cols-3 gap-2 mt-2.5 font-mono text-[11px] tabular-nums">
                <div>
                  <dt className="text-[10px] text-[#A8A293]">Parcela</dt>
                  <dd className="text-[#FAF8F5]">{Math.round(siteLocation.topography.parcelElevationMeters)} m</dd>
                </div>
                <div>
                  <dt className="text-[10px] text-[#A8A293]">Desnivel</dt>
                  <dd className="text-[#E6D6B3]">+{Math.round(siteLocation.topography.netRiseMeters)} m</dd>
                </div>
                <div className="text-right">
                  <dt className="text-[10px] text-[#A8A293]">Pendiente</dt>
                  <dd className="text-[#FAF8F5]">{siteLocation.topography.averageSlopePercent.toFixed(1)}%</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="mt-2 text-xs text-[#C9C4B5] leading-relaxed">
              {isLoadingTopography ? 'Consultando las cotas del terreno…' : 'Perfil topográfico no disponible.'}
            </p>
          )}
        </figure>
      )}

      {/* Panel Desplegable de Calibración Topográfica, Desplazamiento & Rotación 360° */}
      {canCalibrate && isCalibrationOpen && (
        <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-30 w-[292px] sm:w-[324px] bg-[#14120E]/95 backdrop-blur-xl border border-[#C9A86A]/45 rounded-2xl p-3.5 shadow-[0_24px_60px_rgba(0,0,0,0.85)] text-[#FAF8F5] max-h-[84vh] overflow-y-auto no-scrollbar">
          <div className="flex items-center justify-between border-b border-[#C9A86A]/20 pb-2 mb-3">
            <div>
              <div className="font-meta text-[10px] tracking-[0.16em] uppercase text-[#C9A86A] font-bold">
                Posición &amp; Rotación 3D en Obra
              </div>
              <div className="font-mono text-[9px] text-[#C9C4B5]/80">
                {realWorldMetrics.parcelAreaM2} m² · Azimut {modelOrientation.heading.toFixed(1)}° ·
                E {calibration.offsetEastMeters >= 0 ? '+' : ''}
                {calibration.offsetEastMeters.toFixed(1)}m / N{' '}
                {calibration.offsetNorthMeters >= 0 ? '+' : ''}
                {calibration.offsetNorthMeters.toFixed(1)}m
              </div>
            </div>
            <button
              onClick={() => setIsCalibrationOpen(false)}
              aria-label="Cerrar panel de calibración"
              className="p-1 rounded-full text-[#C9C4B5] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-3.5 text-[11px]">
            {/* Escala vertical topográfica (exageración del relieve hacia El Ávila) */}
            <div className="mb-3 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <span className="font-meta text-[10px] text-[#C9A86A] tracking-[0.12em] uppercase font-semibold">
                  Escala vertical
                </span>
                <span className="font-mono text-[10px] tabular-nums text-[#FAF8F5]">
                  {calibration.verticalScale.toFixed(1)}×
                </span>
              </div>
              <input
                type="range"
                aria-label="Escala vertical topográfica"
                min={1.0}
                max={3.0}
                step={0.1}
                value={calibration.verticalScale}
                onChange={(e) =>
                  setCalibration((prev) => ({ ...prev, verticalScale: Number(e.target.value) }))
                }
                className="w-full accent-[#C9A86A] cursor-pointer"
              />
            </div>

            {/* Acciones rápidas: Clic cenital + Enfocar cámara */}
            <div className="grid grid-cols-[1fr_auto] gap-1.5">
              <button
                onClick={() => {
                  setIsPickMode((prev) => !prev);
                  flyToPreset('top');
                }}
                className={`font-meta text-[10px] py-2 px-3 rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  isPickMode
                    ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                    : 'bg-[#C9A86A]/18 border border-[#C9A86A]/50 text-[#FAF8F5] hover:bg-[#C9A86A]/30'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>{isPickMode ? 'CLIC EN OBRA...' : 'ANCLAR POR CLIC (CENITAL)'}</span>
              </button>
              <button
                onClick={() => adjustCamera3D({ recenterOnModel: true })}
                title="Enfocar cámara en la maqueta"
                className="font-meta text-[9px] px-2.5 py-2 rounded-full bg-black/45 border border-white/15 hover:border-[#C9A86A]/55 text-[#EFEBE0] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <Focus className="w-3.5 h-3.5 text-[#C9A86A]" />
              </button>
            </div>

            {/* SECCIÓN 1: DESPLAZAMIENTO ESTE/OESTE Y NORTE/SUR DE PRECISIÓN */}
            <div className="bg-black/35 border border-[#C9A86A]/22 rounded-xl p-2.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-meta text-[9px] tracking-[0.14em] uppercase text-[#C9A86A] font-bold">
                  Desplazamiento E/O · N/S
                </span>
                <div className="flex items-center gap-1">
                  {[0.25, 1, 5, 15].map((step) => (
                    <button
                      key={step}
                      onClick={() => setNudgeStepMeters(step)}
                      className={`font-mono text-[9px] px-1.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                        nudgeStepMeters === step
                          ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                          : 'bg-black/45 text-[#C9C4B5] border border-white/10 hover:text-white'
                      }`}
                    >
                      {step}m
                    </button>
                  ))}
                </div>
              </div>

              {/* Cruceta Geodésica N / S / O / E */}
              <div className="grid grid-cols-3 gap-1.5 items-center max-w-[206px] mx-auto">
                <div />
                <button
                  onClick={() => nudgePosition(nudgeStepMeters, 0)}
                  aria-label="Mover maqueta al Norte"
                  className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
                >
                  <ArrowUp className="w-3.5 h-3.5 text-[#C9A86A]" />
                  <span className="font-mono text-[8px] text-[#C9C4B5]">NORTE</span>
                </button>
                <div />

                <button
                  onClick={() => nudgePosition(0, -nudgeStepMeters)}
                  aria-label="Mover maqueta al Oeste"
                  className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5 text-[#C9A86A]" />
                  <span className="font-mono text-[8px] text-[#C9C4B5]">OESTE</span>
                </button>
                <button
                  onClick={() =>
                    setCalibration((prev) => ({
                      ...prev,
                      offsetNorthMeters: 0,
                      offsetEastMeters: 0,
                    }))
                  }
                  title="Centrar desplazamiento en (0 m, 0 m)"
                  className="py-2 rounded-xl bg-[#C9A86A]/15 border border-[#C9A86A]/45 hover:bg-[#C9A86A]/30 font-mono text-[9px] text-[#C9A86A] font-bold cursor-pointer transition-colors"
                >
                  0,0
                </button>
                <button
                  onClick={() => nudgePosition(0, nudgeStepMeters)}
                  aria-label="Mover maqueta al Este"
                  className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <span className="font-mono text-[8px] text-[#C9C4B5]">ESTE</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#C9A86A]" />
                </button>

                <div />
                <button
                  onClick={() => nudgePosition(-nudgeStepMeters, 0)}
                  aria-label="Mover maqueta al Sur"
                  className="py-1.5 px-2 rounded-xl bg-black/55 border border-white/12 hover:border-[#C9A86A]/65 text-[#FAF8F5] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors"
                >
                  <span className="font-mono text-[8px] text-[#C9C4B5]">SUR</span>
                  <ArrowDown className="w-3.5 h-3.5 text-[#C9A86A]" />
                </button>
                <div />
              </div>

              {/* Control Fino Este / Oeste (±150 m + entrada numérica) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="text-[#C9C4B5]">Este (+) / Oeste (−)</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label="Desplazamiento Este Oeste en metros"
                      min={-MAX_OFFSET_METERS}
                      max={MAX_OFFSET_METERS}
                      step={0.25}
                      value={calibration.offsetEastMeters}
                      onChange={(e) =>
                        setCalibration((prev) => ({
                          ...prev,
                          offsetEastMeters: clampOffsetMeters(Number(e.target.value)),
                        }))
                      }
                      className="w-16 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1.5 py-0.5 text-right text-[10px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                    />
                    <span className="text-[#C9C4B5]/70 text-[9px]">m</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Deslizador Este Oeste"
                  min={-MAX_OFFSET_METERS}
                  max={MAX_OFFSET_METERS}
                  step={0.25}
                  value={calibration.offsetEastMeters}
                  onChange={(e) =>
                    setCalibration((prev) => ({
                      ...prev,
                      offsetEastMeters: clampOffsetMeters(Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-[#C9A86A] cursor-pointer"
                />
              </div>

              {/* Control Fino Norte / Sur (±150 m + entrada numérica) */}
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                  <span className="text-[#C9C4B5]">Norte (+) / Sur (−)</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      aria-label="Desplazamiento Norte Sur en metros"
                      min={-MAX_OFFSET_METERS}
                      max={MAX_OFFSET_METERS}
                      step={0.25}
                      value={calibration.offsetNorthMeters}
                      onChange={(e) =>
                        setCalibration((prev) => ({
                          ...prev,
                          offsetNorthMeters: clampOffsetMeters(Number(e.target.value)),
                        }))
                      }
                      className="w-16 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1.5 py-0.5 text-right text-[10px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                    />
                    <span className="text-[#C9C4B5]/70 text-[9px]">m</span>
                  </div>
                </div>
                <input
                  type="range"
                  aria-label="Deslizador Norte Sur"
                  min={-MAX_OFFSET_METERS}
                  max={MAX_OFFSET_METERS}
                  step={0.25}
                  value={calibration.offsetNorthMeters}
                  onChange={(e) =>
                    setCalibration((prev) => ({
                      ...prev,
                      offsetNorthMeters: clampOffsetMeters(Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-[#C9A86A] cursor-pointer"
                />
              </div>
              <div className="font-mono text-[8.5px] text-[#C9C4B5]/65 text-center">
                Teclado: ↑↓←→ mover · Q/E rotar · Shift ×5
              </div>
            </div>

            {/* SECCIÓN 2: BRÚJULA INTERACTIVA DE ROTACIÓN 3D (0° — 360° REAL) */}
            <div className="bg-black/35 border border-[#C9A86A]/22 rounded-xl p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-meta text-[9px] tracking-[0.14em] uppercase text-[#C9A86A] font-bold">
                  Rotación 3D (0°–360°)
                </span>
                <div className="flex items-center gap-1 font-mono text-[10px]">
                  <input
                    type="number"
                    aria-label="Ángulo de rotación 3D en grados"
                    min={0}
                    max={360}
                    step={0.5}
                    value={modelOrientation.heading}
                    onChange={(e) =>
                      setCalibration((prev) => ({
                        ...prev,
                        heading: normalizeDeg360(Number(e.target.value)),
                      }))
                    }
                    className="w-16 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1.5 py-0.5 text-right text-[10px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                  />
                  <span className="text-[#C9C4B5]/70 text-[9px]">°</span>
                </div>
              </div>

              {/* Dial Circular Arrastrable + Botones Cardinales */}
              <div className="flex items-center gap-2.5">
                <svg
                  ref={dialSvgRef}
                  viewBox="0 0 100 100"
                  role="slider"
                  tabIndex={0}
                  aria-label="Brújula interactiva de rotación 3D"
                  aria-valuemin={0}
                  aria-valuemax={360}
                  aria-valuenow={modelOrientation.heading}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      rotateHeadingBy(e.shiftKey ? 15 : 1);
                    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
                      e.preventDefault();
                      rotateHeadingBy(e.shiftKey ? -15 : -1);
                    }
                  }}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setIsDraggingDial(true);
                    updateHeadingFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!isDraggingDial) return;
                    updateHeadingFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={(e) => {
                    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                      e.currentTarget.releasePointerCapture(e.pointerId);
                    }
                    setIsDraggingDial(false);
                  }}
                  onPointerCancel={() => setIsDraggingDial(false)}
                  className="w-[88px] h-[88px] shrink-0 cursor-grab active:cursor-grabbing select-none touch-none focus:outline-none focus:ring-2 focus:ring-[#C9A86A] rounded-full"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="#0D0C0A"
                    stroke="#C9A86A"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                  />
                  {/* Marcas cada 30° */}
                  {Array.from({ length: 12 }).map((_, i) => {
                    const deg = i * 30;
                    const rad = (deg * Math.PI) / 180;
                    const x1 = 50 + Math.sin(rad) * 38;
                    const y1 = 50 - Math.cos(rad) * 38;
                    const x2 = 50 + Math.sin(rad) * 43;
                    const y2 = 50 - Math.cos(rad) * 43;
                    return (
                      <line
                        key={deg}
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="#C9A86A"
                        strokeOpacity={deg % 90 === 0 ? '0.85' : '0.35'}
                        strokeWidth={deg % 90 === 0 ? '1.6' : '1'}
                      />
                    );
                  })}
                  <text
                    x="50"
                    y="15"
                    textAnchor="middle"
                    fill="#C9A86A"
                    fontSize="8"
                    fontWeight="700"
                    fontFamily="monospace"
                  >
                    N
                  </text>
                  <text
                    x="86"
                    y="53"
                    textAnchor="middle"
                    fill="#C9C4B5"
                    fontSize="7"
                    fontFamily="monospace"
                  >
                    E
                  </text>
                  <text
                    x="50"
                    y="91"
                    textAnchor="middle"
                    fill="#C9C4B5"
                    fontSize="7"
                    fontFamily="monospace"
                  >
                    S
                  </text>
                  <text
                    x="14"
                    y="53"
                    textAnchor="middle"
                    fill="#C9C4B5"
                    fontSize="7"
                    fontFamily="monospace"
                  >
                    O
                  </text>

                  {/* Silueta real rotada del polígono de Residencias Caroní */}
                  <g transform={`rotate(${modelOrientation.heading} 50 50)`}>
                    <polygon
                      points={COMPASS_FOOTPRINT_SVG_POINTS}
                      fill="rgba(201, 168, 106, 0.28)"
                      stroke="#C9A86A"
                      strokeWidth="1.4"
                    />
                    <line
                      x1="50"
                      y1="50"
                      x2="50"
                      y2="14"
                      stroke="#FAF8F5"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                    <circle cx="50" cy="14" r="3.4" fill="#C9A86A" stroke="#0A0908" strokeWidth="1" />
                  </g>
                  <circle cx="50" cy="50" r="2.2" fill="#FAF8F5" />
                </svg>

                <div className="flex-1 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { deg: 0, label: '0° N' },
                      { deg: 90, label: '90° E' },
                      { deg: 180, label: '180° S' },
                      { deg: 270, label: '270° O' },
                    ].map((snap) => (
                      <button
                        key={snap.deg}
                        onClick={() =>
                          setCalibration((prev) => ({ ...prev, heading: snap.deg }))
                        }
                        className={`font-mono text-[9px] py-1 rounded-lg cursor-pointer transition-colors ${
                          Math.abs(modelOrientation.heading - snap.deg) < 0.6
                            ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                            : 'bg-black/45 text-[#C9C4B5] border border-white/10 hover:border-[#C9A86A]/50 hover:text-white'
                        }`}
                      >
                        {snap.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {[-90, -15, -1, 1, 15, 90].map((delta) => (
                      <button
                        key={delta}
                        onClick={() => rotateHeadingBy(delta)}
                        className="font-mono text-[9px] py-1 rounded-lg bg-black/50 text-[#EFEBE0] border border-white/10 hover:border-[#C9A86A]/55 cursor-pointer transition-colors"
                      >
                        {delta > 0 ? `+${delta}°` : `${delta}°`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <input
                type="range"
                aria-label="Deslizador de rotación 360 grados"
                min={0}
                max={359.5}
                step={0.5}
                value={modelOrientation.heading}
                onChange={(e) =>
                  setCalibration((prev) => ({
                    ...prev,
                    heading: normalizeDeg360(Number(e.target.value)),
                  }))
                }
                className="w-full accent-[#C9A86A] cursor-pointer"
              />

              {/* Subpanel de Apoyo de Planta & Ejes 3D (Inclinación X / Alabeo Y) */}
              <button
                onClick={() => setShowAdvancedAxes((prev) => !prev)}
                className="w-full flex items-center justify-between pt-1.5 border-t border-white/10 text-[9px] font-mono text-[#C9A86A] hover:text-[#FAF8F5] cursor-pointer"
              >
                <span className="font-semibold">
                  Apoyo de Planta / Ejes 3D (Tilt {modelOrientation.tilt}° · Roll{' '}
                  {modelOrientation.roll}°)
                </span>
                {showAdvancedAxes ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>

              {showAdvancedAxes && (
                <div className="space-y-2.5 pt-1">
                  {/* Presets rápidos para poner la planta horizontal sobre el suelo */}
                  <div className="grid grid-cols-2 gap-1">
                    {[
                      { label: 'DE PIE (270°)', tilt: 270, roll: 0 },
                      { label: 'DE PIE +90°', tilt: 270, roll: 90 },
                      { label: 'INVERTIR (90°)', tilt: 90, roll: 0 },
                      { label: 'LATERAL (0°)', tilt: 0, roll: 0 },
                    ].map((preset) => {
                      const isActive =
                        Math.abs(modelOrientation.tilt - preset.tilt) < 0.6 &&
                        Math.abs(modelOrientation.roll - preset.roll) < 0.6;
                      return (
                        <button
                          key={preset.label}
                          onClick={() =>
                            setCalibration((prev) => ({
                              ...prev,
                              tilt: preset.tilt,
                              roll: preset.roll,
                            }))
                          }
                          className={`font-mono text-[8.5px] py-1 rounded-lg cursor-pointer transition-colors ${
                            isActive
                              ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                              : 'bg-black/45 text-[#C9C4B5] border border-white/10 hover:border-[#C9A86A]/50 hover:text-white'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Inclinación (Tilt X) 0°-360° con deslizador + numérico + botones */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[9px]">
                      <span className="text-[#C9C4B5]">Inclinación (Tilt X)</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          aria-label="Inclinación Tilt X en grados"
                          min={0}
                          max={360}
                          step={1}
                          value={modelOrientation.tilt}
                          onChange={(e) =>
                            setCalibration((prev) => ({
                              ...prev,
                              tilt: normalizeDeg360(Number(e.target.value)),
                            }))
                          }
                          className="w-14 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1 py-0.5 text-right text-[9.5px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                        />
                        <span className="text-[#C9C4B5]/70">°</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Deslizador de inclinación Tilt X"
                      min={0}
                      max={359}
                      step={1}
                      value={modelOrientation.tilt}
                      onChange={(e) =>
                        setCalibration((prev) => ({
                          ...prev,
                          tilt: normalizeDeg360(Number(e.target.value)),
                        }))
                      }
                      className="w-full accent-[#C9A86A] cursor-pointer"
                    />
                    <div className="grid grid-cols-6 gap-1">
                      {[-90, -15, -1, 1, 15, 90].map((delta) => (
                        <button
                          key={delta}
                          onClick={() =>
                            setCalibration((prev) => ({
                              ...prev,
                              tilt: normalizeDeg360(prev.tilt + delta),
                            }))
                          }
                          className="font-mono text-[8.5px] py-0.5 rounded-md bg-black/45 text-[#EFEBE0] border border-white/10 hover:border-[#C9A86A]/55 cursor-pointer"
                        >
                          {delta > 0 ? `+${delta}°` : `${delta}°`}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Alabeo (Roll Y) 0°-360° con deslizador + numérico + botones */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[9px]">
                      <span className="text-[#C9C4B5]">Alabeo (Roll Y)</span>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          aria-label="Alabeo Roll Y en grados"
                          min={0}
                          max={360}
                          step={1}
                          value={modelOrientation.roll}
                          onChange={(e) =>
                            setCalibration((prev) => ({
                              ...prev,
                              roll: normalizeDeg360(Number(e.target.value)),
                            }))
                          }
                          className="w-14 bg-black/60 border border-[#C9A86A]/40 rounded-md px-1 py-0.5 text-right text-[9.5px] text-[#C9A86A] font-semibold focus:outline-none focus:border-[#C9A86A]"
                        />
                        <span className="text-[#C9C4B5]/70">°</span>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Deslizador de alabeo Roll Y"
                      min={0}
                      max={359}
                      step={1}
                      value={modelOrientation.roll}
                      onChange={(e) =>
                        setCalibration((prev) => ({
                          ...prev,
                          roll: normalizeDeg360(Number(e.target.value)),
                        }))
                      }
                      className="w-full accent-[#C9A86A] cursor-pointer"
                    />
                    <div className="grid grid-cols-6 gap-1">
                      {[-90, -15, -1, 1, 15, 90].map((delta) => (
                        <button
                          key={delta}
                          onClick={() =>
                            setCalibration((prev) => ({
                              ...prev,
                              roll: normalizeDeg360(prev.roll + delta),
                            }))
                          }
                          className="font-mono text-[8.5px] py-0.5 rounded-md bg-black/45 text-[#EFEBE0] border border-white/10 hover:border-[#C9A86A]/55 cursor-pointer"
                        >
                          {delta > 0 ? `+${delta}°` : `${delta}°`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    onClick={() => setCalibration((prev) => ({ ...prev, tilt: 270, roll: 0 }))}
                    className="w-full font-mono text-[8.5px] py-1 rounded-md bg-[#C9A86A]/15 border border-[#C9A86A]/45 hover:bg-[#C9A86A]/25 text-[#FAF8F5] cursor-pointer"
                  >
                    PLANTA DE PIE (TILT 270° · ROLL 0°)
                  </button>
                </div>
              )}
            </div>

            {/* SECCIÓN 3: ESCALA / PROPORCIÓN Y COTA DE SÓTANO */}
            <div className="space-y-2">
              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px]">
                  <span className="text-[#C9C4B5]">Escala acorde al Área</span>
                  <span className="text-[#C9A86A] font-semibold">
                    {calibration.scale.toFixed(2)}× ({realWorldMetrics.parcelAreaM2} m²)
                  </span>
                </div>
                <input
                  type="range"
                  min={0.45}
                  max={1.15}
                  step={0.01}
                  value={calibration.scale}
                  onChange={(e) => handleScaleChange(Number(e.target.value))}
                  className="w-full accent-[#C9A86A] cursor-pointer"
                />
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { val: 0.74, label: '0.74× ant.' },
                    { val: 0.85, label: '0.85×' },
                    { val: 0.92, label: '0.92×' },
                    { val: 1.0, label: '1:1 real' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      onClick={() => handleScaleChange(opt.val)}
                      className={`font-mono text-[9px] py-1 rounded-full cursor-pointer transition-colors ${
                        Math.abs(calibration.scale - opt.val) < 0.015
                          ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                          : 'bg-black/40 text-[#C9C4B5] border border-white/10 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <div className="flex justify-between font-mono text-[10px] mb-1">
                  <span className="text-[#C9C4B5]">Cota Sótano / Rasante</span>
                  <span className="text-[#C9A86A] font-semibold">
                    {calibration.altitudeOffset >= 0 ? '+' : ''}
                    {calibration.altitudeOffset.toFixed(1)} m
                  </span>
                </div>
                <input
                  type="range"
                  min={-10}
                  max={10}
                  step={0.1}
                  value={calibration.altitudeOffset}
                  onChange={(e) =>
                    setCalibration((prev) => ({
                      ...prev,
                      altitudeOffset: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-[#C9A86A] cursor-pointer"
                />
              </label>
            </div>

            {/* Toggles de Parcela */}
            <div className="grid grid-cols-1 gap-1.5">
              <div className="flex items-center justify-between gap-2 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5">
                <span className="font-mono text-[10px] text-[#C9C4B5]">
                  Aplanar Malla de Obra
                </span>
                <button
                  onClick={() => setFlattenParcelPad((prev) => !prev)}
                  className={`font-mono text-[9px] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                    flattenParcelPad
                      ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                      : 'bg-white/10 text-[#C9C4B5]'
                  }`}
                >
                  {flattenParcelPad ? 'ACTIVO' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5">
                <span className="font-mono text-[10px] text-[#C9C4B5]">
                  Perímetro Dorado de Parcela
                </span>
                <button
                  onClick={() => setShowParcelOutline((prev) => !prev)}
                  className={`font-mono text-[9px] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                    showParcelOutline
                      ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                      : 'bg-white/10 text-[#C9C4B5]'
                  }`}
                >
                  {showParcelOutline ? 'ACTIVO' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-black/35 border border-white/10 rounded-xl px-2.5 py-1.5">
                <span className="font-mono text-[10px] text-[#C9C4B5]">
                  Acoplar Escala Z al Volumen
                </span>
                <button
                  onClick={() =>
                    setCalibration((prev) => ({
                      ...prev,
                      coupleBuildingVerticalScale: !prev.coupleBuildingVerticalScale,
                    }))
                  }
                  className={`font-mono text-[9px] px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                    calibration.coupleBuildingVerticalScale
                      ? 'bg-[#C9A86A] text-[#0A0908] font-bold'
                      : 'bg-white/10 text-[#C9C4B5]'
                  }`}
                >
                  {calibration.coupleBuildingVerticalScale ? 'ACTIVO' : '1:1 REAL'}
                </button>
              </div>
            </div>

            {/* Acciones inferiores: Guardar Aquí + Copiar Cotas + Posición Original */}
            <div className="space-y-1.5 pt-1">
              <button
                onClick={() => persistLiveMapsState(true)}
                className={`w-full font-meta text-[9.5px] py-2 rounded-full flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  savedHereFeedback
                    ? 'bg-emerald-600 text-white font-bold'
                    : 'bg-[#C9A86A] text-[#0A0908] font-bold hover:bg-[#d8ba80]'
                }`}
              >
                {savedHereFeedback ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>POSICIÓN Y CÁMARA GUARDADAS{lastSavedTime ? ` (${lastSavedTime})` : ''}</span>
                  </>
                ) : (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span>GUARDAR POSICIÓN ACTUAL</span>
                  </>
                )}
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={handleCopyCalibration}
                  className="font-meta text-[9px] py-1.5 rounded-full border border-white/15 bg-black/40 text-[#EFEBE0] hover:border-[#C9A86A]/50 flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  {copiedCalib ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      COPIADO
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-[#C9A86A]" />
                      COPIAR COTAS
                    </>
                  )}
                </button>

                <button
                  onClick={resetToOriginalPosition}
                  className="font-meta text-[9px] py-1.5 rounded-full border border-[#C9A86A]/45 bg-[#C9A86A]/15 text-[#FAF8F5] hover:bg-[#C9A86A]/25 flex items-center justify-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3 text-[#C9A86A]" />
                  POSICIÓN ORIGINAL
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
