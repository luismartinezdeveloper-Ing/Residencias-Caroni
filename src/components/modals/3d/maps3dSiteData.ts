import { MapMode } from '@vis.gl/react-google-maps/3d';
import {
  GLB_TRUE_NORTH_CORRECTION_DEG,
  normalizeDeg360,
  type MapsCameraPresetId,
} from '../../../hooks/useMaps3DGeodeticConfig';

export interface ElevationSamplePoint {
  lat: number;
  lng: number;
  elevationMeters: number;
  distanceMeters: number;
  riseMeters: number;
}

export interface SiteTopographyProfile {
  parcelElevationMeters: number;
  avilaMaxElevationMeters: number;
  netRiseMeters: number;
  transectLengthMeters: number;
  averageSlopePercent: number;
  samples: ElevationSamplePoint[];
  source: 'google_elevation_api';
}

export interface SiteLocationPayload {
  lat: number;
  lng: number;
  altitude: number;
  formattedAddress: string;
  placeId: string | null;
  source: string;
  topography: SiteTopographyProfile | null;
}

export interface ParcelCalibrationState {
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

export interface RealWorldMetrics {
  parcelAreaM2: number;
  facadeWidthM: number;
  heightAboveStreetM: number;
  recommendedBasementOffset: number;
}

export interface CinematicTourStop {
  id: string;
  preset: MapsCameraPresetId;
  title: string;
  titleEn: string;
  subtitle: string;
  subtitleEn: string;
  description: string;
  descriptionEn: string;
  heading: number;
  tilt: number;
  range: number;
  focusHeightAboveGround: number;
  durationMillis: number;
}

export interface ArchitecturalHotspot {
  id: string;
  label: string;
  labelEn: string;
  shortLabel: string;
  shortLabelEn: string;
  subtitle: string;
  subtitleEn: string;
  description: string;
  descriptionEn: string;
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

export interface SavedMapsCameraState {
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

export const CINEMATIC_TOUR_STOPS: ReadonlyArray<CinematicTourStop> = [
  {
    id: 'facade',
    preset: 'street',
    title: 'Fachada Principal · Transversal 8',
    titleEn: 'Primary Facade · 8th Transversal',
    subtitle: 'Aproximación a cota peatonal',
    subtitleEn: 'Pedestrian-level approach',
    description:
      'Lectura frontal del volumen de 24 m de fachada en concreto arquitectónico y piedra caliza sobre el eje de Transversal 8.',
    descriptionEn:
      'Frontal reading of the 24 m architectural concrete and limestone facade anchored along 8th Transversal.',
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
    titleEn: 'Direct Dialogue with El Ávila',
    subtitle: 'Perspectiva 3/4 Noroeste',
    subtitleEn: 'Northwest 3/4 perspective',
    description:
      'Orientación calibrada al Norte Geográfico para abrir las terrazas y balcones hacia los +1.434 m de desnivel del Parque Nacional.',
    descriptionEn:
      'Calibrated True North orientation opening terraces and wraparound balconies directly onto the +1,434 m National Park ridge.',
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
    titleEn: 'Penthouse Crown Overlook',
    subtitle: 'Cota superior 360°',
    subtitleEn: 'Upper 360° horizon',
    description:
      'Vista elevada sobre la cubierta habitable y la copa arbórea de Altamira con horizonte despejado hacia el valle de Caracas.',
    descriptionEn:
      'Elevated vantage over the landscaped roof terrace and Altamira tree canopy with unobstructed views of the Caracas valley.',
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
    titleEn: 'Urban Setting in Altamira',
    subtitle: 'Baja densidad · 8 residencias',
    subtitleEn: 'Low density · 8 residences',
    description:
      'Inserción respetuosa entre 2da y 3ra Avenida, integrando topografía real y privacidad absoluta.',
    descriptionEn:
      'Measured siting between 2nd and 3rd Avenue, uniting real mountain topography with total residential privacy.',
    heading: normalizeDeg360(328 + GLB_TRUE_NORTH_CORRECTION_DEG),
    tilt: 56,
    range: 195,
    focusHeightAboveGround: 10,
    durationMillis: 2800,
  },
];

export const ARCHITECTURAL_HOTSPOTS: ReadonlyArray<ArchitecturalHotspot> = [
  {
    id: 'acceso',
    label: 'Acceso Transversal 8',
    labelEn: '8th Transversal Entry',
    shortLabel: 'Acceso',
    shortLabelEn: 'Entry',
    subtitle: 'Nivel Calle · +0.0 m',
    subtitleEn: 'Street Level · +0.0 m',
    description:
      'Llegada vehicular resguardada con rampa hacia sótano empotrado y lobby de doble altura en travertino.',
    descriptionEn:
      'Sheltered vehicular arrival descending into a recessed basement garage alongside a double-height travertine lobby.',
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
    labelEn: 'North Facade · El Ávila',
    shortLabel: 'Terrazas Norte',
    shortLabelEn: 'North Terraces',
    subtitle: 'Niveles Residenciales · +8 a +16 m',
    subtitleEn: 'Residential Levels · +8 to +16 m',
    description:
      'Amplias terrazas continuas protegidas del asoleamiento directo con visual frontal ininterrumpida al macizo del Ávila.',
    descriptionEn:
      'Expansive wraparound terraces shaded from direct glare with uninterrupted front-row views of El Ávila massif.',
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
    labelEn: '360° Penthouse Overlook',
    shortLabel: 'Mirador PH',
    shortLabelEn: 'PH Overlook',
    subtitle: 'Cubierta · +27.3 m',
    subtitleEn: 'Roof Deck · +27.3 m',
    description:
      'Terraza panorámica privada sobre las copas de Altamira con vista simultánea al Ávila al Norte y al valle al Sur.',
    descriptionEn:
      'Private panoramic sky terrace above the Altamira canopy commanding simultaneous views of El Ávila and the southern valley.',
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

export const METERS_PER_DEG_LAT = 111320;
// v9: el desplazamiento guardado en v8 ya está incorporado al centro del lote (ALTAMIRA_EXACT_COORDS)
export const CALIBRATION_STORAGE_KEY = 'residencias_caroni_maps3d_calibration_v9';
export const MAPS_CAMERA_STORAGE_KEY = 'residencias_caroni_maps3d_camera_v4';
export const MAX_OFFSET_METERS = 150;
export const MIN_VALID_ALTAMIRA_MSL = 400;

export function loadSavedMapsCamera(): SavedMapsCameraState | null {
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

export function clampOffsetMeters(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(-MAX_OFFSET_METERS, Math.min(MAX_OFFSET_METERS, Math.round(val * 100) / 100));
}

export const GLB_PARCEL_HULL_XZ: ReadonlyArray<readonly [number, number]> = [
  [-26.27, -3.53],
  [-23.47, -16.16],
  [18.07, -23.09],
  [26.27, 15.77],
  [7.87, 20.47],
  [-5.25, 23.1],
  [-17.7, 7.99],
];

export const COMPASS_FOOTPRINT_SVG_POINTS = GLB_PARCEL_HULL_XZ.map(([x, z]) => {
  const sx = 50 + (x / 30) * 28;
  const sy = 50 + (z / 30) * 28;
  return `${sx.toFixed(1)},${sy.toFixed(1)}`;
}).join(' ');

export const GLB_PARCEL_AREA_AT_UNIT_SCALE = 1705;
export const GLB_TOWER_FACADE_AT_UNIT_SCALE = 32.3;
export const GLB_ABOVE_GROUND_HEIGHT_AT_UNIT_SCALE = 27.3;
export const GLB_BASEMENT_DEPTH_AT_UNIT_SCALE = 4.4;
export const MAPS_GROUND_CLEARANCE_M = 0.25;

export const DEFAULT_CALIBRATION: ParcelCalibrationState = {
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

export function loadInitialCalibration(): ParcelCalibrationState {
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

export function detectWebGL2Support(): boolean {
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

export function buildRealParcelPolygonLoop(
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
    let localEast = gltfX * scale;
    let localNorth = -gltfZ * scale;

    if (expandMeters !== 0) {
      const dist = Math.hypot(localEast, localNorth) || 1;
      localEast += (localEast / dist) * expandMeters;
      localNorth += (localNorth / dist) * expandMeters;
    }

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

export interface EntryFocusCameraPlan {
  approachCamera: {
    center: { lat: number; lng: number; altitude: number };
    range: number;
    heading: number;
    tilt: number;
    roll: number;
  };
  focusCamera: {
    center: { lat: number; lng: number; altitude: number };
    range: number;
    heading: number;
    tilt: number;
    roll: number;
  };
  durationMillis: number;
}

/**
 * Calcula la posición geodésica exacta del modelo 3D aplicando los desplazamientos
 * Norte/Sur y Este/Oeste calibrados sobre las coordenadas base de Altamira.
 */
export function computeCalibratedModelPosition(
  calibration: Pick<ParcelCalibrationState, 'offsetNorthMeters' | 'offsetEastMeters' | 'altitudeOffset'>,
  baseCoords: { lat: number; lng: number }
): { lat: number; lng: number; altitude: number } {
  const latOffset = calibration.offsetNorthMeters / METERS_PER_DEG_LAT;
  const lngMetersPerDeg =
    METERS_PER_DEG_LAT * Math.max(0.2, Math.cos((baseCoords.lat * Math.PI) / 180));
  const lngOffset = calibration.offsetEastMeters / lngMetersPerDeg;

  return {
    lat: baseCoords.lat + latOffset,
    lng: baseCoords.lng + lngOffset,
    altitude: calibration.altitudeOffset,
  };
}

/**
 * Genera el plano de cámara de aproximación y enfoque cinematográfico al entrar al Entorno 3D:
 * - `approachCamera`: ángulo elevado con menor inclinación (tilt 48°) que acelera la carga inicial
 *   de mosaicos 3D de Google Maps mientras la cortina está activa.
 * - `focusCamera`: encuadre arquitectónico protagonista centrado exactamente sobre Residencias Caroní.
 */
export function computeEntryFocusCameras(
  modelPos: { lat: number; lng: number },
  pivotAltitudeMsl: number,
  heroHeading: number = normalizeDeg360(14 + GLB_TRUE_NORTH_CORRECTION_DEG)
): EntryFocusCameraPlan {
  const center = {
    lat: modelPos.lat,
    lng: modelPos.lng,
    altitude: pivotAltitudeMsl,
  };

  return {
    approachCamera: {
      center,
      range: 255,
      heading: normalizeDeg360(heroHeading - 18),
      tilt: 48,
      roll: 0,
    },
    focusCamera: {
      center,
      range: 132,
      heading: normalizeDeg360(heroHeading),
      tilt: 67,
      roll: 0,
    },
    durationMillis: 1900,
  };
}

