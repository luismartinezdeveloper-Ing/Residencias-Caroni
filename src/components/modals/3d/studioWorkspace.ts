import { UnitData } from '../../../types/brand';
import type { SolarTimeMode } from './ArchitecturalScene';

// Maqueta 3D (antes "Vista general" + "Por niveles", unificadas) y Entorno 3D. Los Planos 2D se retiraron.
export type StudioPrimaryViewMode = 'assembled' | 'maps3d';
export type StudioViewMode = StudioPrimaryViewMode;
export type StudioCameraView = 'iso' | 'north' | 'south' | 'east' | 'west' | 'top';
export type StudioFloorFilter = 'ALL' | 'PB' | 'P2' | 'P3' | 'MIRADOR';

export function getUnitFloorFilter(unit: UnitData): Exclude<StudioFloorFilter, 'ALL'> {
  if (unit.typology === 'Jardín') return 'PB';
  if (unit.level === 'P2') return 'P2';
  if (unit.level === 'P3') return 'P3';
  return 'MIRADOR';
}

export interface StudioTourStop {
  id: 'conjunt' | 'avila' | 'gardens' | 'penthouse';
  rotationX: number;
  rotationY: number;
  zoom: number;
  lookAtY: number;
  solarMode: SolarTimeMode;
  unitId?: string;
  durationMs: number;
}

export const STUDIO_GUIDED_TOUR_STOPS: ReadonlyArray<StudioTourStop> = [
  {
    id: 'conjunt',
    rotationX: 0.22,
    rotationY: -0.45,
    zoom: 112,
    lookAtY: 14.5,
    solarMode: 'morning',
    durationMs: 5600,
  },
  {
    id: 'avila',
    rotationX: 0.08,
    rotationY: -0.22,
    zoom: 136,
    lookAtY: 18.0,
    solarMode: 'morning',
    unitId: 'residencia-03-norte',
    durationMs: 5600,
  },
  {
    id: 'gardens',
    rotationX: 0.32,
    rotationY: 0.34,
    zoom: 66,
    lookAtY: 5.5,
    solarMode: 'golden',
    unitId: 'jardin-norte',
    durationMs: 5800,
  },
  {
    id: 'penthouse',
    rotationX: 0.24,
    rotationY: -0.28,
    zoom: 70,
    lookAtY: 20.5,
    solarMode: 'golden',
    unitId: 'mirador-norte',
    durationMs: 6000,
  },
];

/**
 * Exposición por momento del día para AgX (más neutro que ACES: no vira los verdes a lima
 * ni quema los blancos del concreto). Calibrada contra los renders oficiales.
 */
export const EXPOSURE_BY_SOLAR_MODE = { morning: 1.06, golden: 1.1, night: 1.0 } as const;

/**
 * Altura de enfoque por estrato (m), a mitad de cada unidad según las losas reales del modelo:
 * PB dúplex 4.4–12.4 · P2 12.4–16.4 · P3 16.4–20.4 · PH dúplex 20.4–28.4.
 */
export const FLOOR_FOCUS_Y: Record<StudioFloorFilter, number> = {
  ALL: 14.5,
  PB: 8.4,
  P2: 14.4,
  P3: 18.4,
  MIRADOR: 24.4,
};

// Calibrado para la huella real de 52.54m × 31.7m × 46.19m apoyada en Y=0
export const DEFAULT_ZOOM = 98;
export const MAX_ZOOM = 195;
export const MIN_ZOOM = 20;
export const MAX_PAN = 42;

export const STUDIO_WORKSPACE_STORAGE_KEY = 'residencias_caroni_3d_workspace_v1';

export interface SavedStudioWorkspace {
  viewMode: StudioPrimaryViewMode;
  cameraView: StudioCameraView;
  solarTimeMode: SolarTimeMode;
  activeFloorFilter: StudioFloorFilter;
  selectedUnitId?: string;
  camera: {
    rotationX: number;
    rotationY: number;
    zoom: number;
    panX: number;
    panZ: number;
    lookAtY: number;
  };
  savedAt: string;
}

export interface StudioControlsState {
  isDragging: boolean;
  dragMode: 'orbit' | 'pan';
  prevMouseX: number;
  prevMouseY: number;
  rotationX: number;
  rotationY: number;
  targetRotationX: number;
  targetRotationY: number;
  zoom: number;
  targetZoom: number;
  panX: number;
  targetPanX: number;
  panZ: number;
  targetPanZ: number;
  targetLookAtY: number;
  currentLookAtY: number;
  currentExplosion: number;
  targetExplosion: number;
  initialPinchDist: number;
  initialPinchZoom: number;
  prevTouchMidX: number;
  prevTouchMidY: number;
}

export const VALID_VIEW_MODES: ReadonlyArray<StudioPrimaryViewMode> = [
  'assembled',
  'maps3d',
];

export const VALID_CAMERA_VIEWS: ReadonlyArray<StudioCameraView> = [
  'iso',
  'north',
  'south',
  'east',
  'west',
  'top',
];

export const VALID_FLOOR_FILTERS: ReadonlyArray<StudioFloorFilter> = [
  'ALL',
  'PB',
  'P2',
  'P3',
  'MIRADOR',
];

export const VALID_SOLAR_MODES: ReadonlyArray<SolarTimeMode> = ['morning', 'golden', 'night'];

export function formatSavedTimeLabel(isoDate?: string | null): string | null {
  if (!isoDate) return null;
  try {
    return new Date(isoDate).toLocaleTimeString('es-VE', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

export function loadSavedStudioWorkspace(): SavedStudioWorkspace | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STUDIO_WORKSPACE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedStudioWorkspace>;
    if (!parsed || typeof parsed !== 'object' || !parsed.camera) return null;
    const cam = parsed.camera;
    if (
      typeof cam.rotationX !== 'number' ||
      typeof cam.rotationY !== 'number' ||
      typeof cam.zoom !== 'number'
    ) {
      return null;
    }
    return {
      viewMode: VALID_VIEW_MODES.includes(parsed.viewMode as StudioPrimaryViewMode)
        ? (parsed.viewMode as StudioPrimaryViewMode)
        : 'assembled',
      cameraView: VALID_CAMERA_VIEWS.includes(parsed.cameraView as StudioCameraView)
        ? (parsed.cameraView as StudioCameraView)
        : 'iso',
      solarTimeMode: VALID_SOLAR_MODES.includes(parsed.solarTimeMode as SolarTimeMode)
        ? (parsed.solarTimeMode as SolarTimeMode)
        : 'morning',
      activeFloorFilter: VALID_FLOOR_FILTERS.includes(parsed.activeFloorFilter as StudioFloorFilter)
        ? (parsed.activeFloorFilter as StudioFloorFilter)
        : 'ALL',
      selectedUnitId: typeof parsed.selectedUnitId === 'string' ? parsed.selectedUnitId : undefined,
      camera: {
        rotationX: Math.max(-0.08, Math.min(1.54, cam.rotationX)),
        rotationY: Number.isFinite(cam.rotationY) ? cam.rotationY : -0.34,
        zoom: Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, cam.zoom)),
        panX:
          typeof cam.panX === 'number' && Number.isFinite(cam.panX)
            ? Math.max(-MAX_PAN, Math.min(MAX_PAN, cam.panX))
            : 0,
        panZ:
          typeof cam.panZ === 'number' && Number.isFinite(cam.panZ)
            ? Math.max(-MAX_PAN, Math.min(MAX_PAN, cam.panZ))
            : 0,
        lookAtY:
          typeof cam.lookAtY === 'number' && Number.isFinite(cam.lookAtY)
            ? Math.max(0, Math.min(32, cam.lookAtY))
            : 14.5,
      },
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function createInitialStudioControlsState(
  saved: SavedStudioWorkspace | null
): StudioControlsState {
  return {
    isDragging: false,
    dragMode: 'orbit',
    prevMouseX: 0,
    prevMouseY: 0,
    // Entrada cinematográfica: la cámara llega en un barrido amplio desde el poniente y alto
    rotationX: saved?.camera.rotationX ?? 0.46,
    rotationY: saved?.camera.rotationY ?? -1.2,
    targetRotationX: saved?.camera.rotationX ?? 0.2,
    targetRotationY: saved?.camera.rotationY ?? -0.34,
    zoom: saved?.camera.zoom ?? 150,
    targetZoom: saved?.camera.zoom ?? DEFAULT_ZOOM,
    panX: saved?.camera.panX ?? 0,
    targetPanX: saved?.camera.panX ?? 0,
    panZ: saved?.camera.panZ ?? 0,
    targetPanZ: saved?.camera.panZ ?? 0,
    targetLookAtY: saved?.camera.lookAtY ?? 14.5,
    currentLookAtY: saved?.camera.lookAtY ?? 14.5,
    currentExplosion: 0,
    targetExplosion: 0,
    initialPinchDist: 0,
    initialPinchZoom: DEFAULT_ZOOM,
    prevTouchMidX: 0,
    prevTouchMidY: 0,
  };
}

export function applyUnitFocusToControls(ctrl: StudioControlsState, unit: UnitData): void {
  ctrl.targetRotationY = unit.orientation === 'Norte' ? -0.28 : 0.28;

  if (unit.typology === 'Jardín') {
    ctrl.targetRotationX = 0.2;
    ctrl.targetZoom = 52;
    ctrl.targetLookAtY = 4.5;
  } else if (unit.level === 'P2') {
    ctrl.targetRotationX = 0.15;
    ctrl.targetZoom = 50;
    ctrl.targetLookAtY = 9.6;
  } else if (unit.level === 'P3') {
    ctrl.targetRotationX = 0.15;
    ctrl.targetZoom = 50;
    ctrl.targetLookAtY = 13.8;
  } else if (unit.typology === 'Mirador') {
    ctrl.targetRotationX = 0.22;
    ctrl.targetZoom = 54;
    ctrl.targetLookAtY = 19.2;
  }
}

export function applyStudioPresetToControls(
  ctrl: StudioControlsState,
  preset: StudioCameraView,
  activeFloorFilter: StudioFloorFilter
): void {
  ctrl.targetPanX = 0;
  ctrl.targetPanZ = 0;
  ctrl.targetLookAtY = 14.0;

  if (preset === 'iso') {
    ctrl.targetRotationX = 0.2;
    ctrl.targetRotationY = -0.34;
    ctrl.targetZoom = DEFAULT_ZOOM;
    ctrl.targetLookAtY = 14.5;
  } else if (preset === 'north') {
    // Vista dedicada "ÁVILA": Encuadre frontal-isométrico con la monumental cordillera de El Ávila coronando Residencias Caroní
    ctrl.targetRotationX = -0.06;
    ctrl.targetRotationY = -0.14;
    ctrl.targetZoom = 165;
    ctrl.targetLookAtY = 30.0;
  } else if (preset === 'south') {
    ctrl.targetRotationX = 0.1;
    ctrl.targetRotationY = 0;
    ctrl.targetZoom = 102;
    ctrl.targetLookAtY = 13.5;
  } else if (preset === 'east') {
    ctrl.targetRotationX = 0.14;
    ctrl.targetRotationY = Math.PI * 0.42;
    ctrl.targetZoom = DEFAULT_ZOOM;
  } else if (preset === 'west') {
    ctrl.targetRotationX = 0.14;
    ctrl.targetRotationY = -Math.PI * 0.42;
    ctrl.targetZoom = DEFAULT_ZOOM;
  } else if (preset === 'top') {
    ctrl.targetRotationX = 1.52;
    ctrl.targetRotationY = 0;
    ctrl.targetZoom = 76;
    ctrl.targetLookAtY = activeFloorFilter === 'ALL' ? 12.0 : FLOOR_FOCUS_Y[activeFloorFilter];
  }
}

/**
 * Composición del encuadre: en escritorio la ficha de la residencia ocupa ~300 px
 * sobre el lienzo. Desplazamos la imagen óptica (film offset, como un descentrable de cámara de
 * arquitectura) para que el edificio quede centrado en el área libre, sin mover la órbita.
 */
export const STUDIO_LEFT_COLUMN_PX = 304;

export function applyStudioComposition(
  camera: { aspect: number; fov: number; zoom: number; filmOffset: number; getFilmWidth: () => number },
  viewportWidthPx: number
): void {
  // En vertical (móvil) el FOV de 38° es vertical: el edificio se recorta a los lados. Abrimos el
  // encuadre en proporción al aspecto para que entre completo, sin tocar la distancia de órbita.
  camera.zoom = camera.aspect < 1 ? Math.max(0.5, camera.aspect * 0.95) : 1;
  if (viewportWidthPx < 900) {
    camera.filmOffset = 0;
    return;
  }
  const shiftPx = STUDIO_LEFT_COLUMN_PX / 2;
  const halfTan = Math.tan((camera.fov * Math.PI) / 360);
  camera.filmOffset = -(shiftPx / viewportWidthPx) * camera.getFilmWidth() * 2 * halfTan * camera.aspect;
}
