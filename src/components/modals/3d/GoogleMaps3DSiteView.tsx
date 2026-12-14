/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — CAPA TOPOGRÁFICA REAL · GOOGLE MAPS PHOTOREALISTIC 3D TILES
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Integra Google Maps Photorealistic 3D Tiles mediante Map3DElement centrado
 * exactamente en Altamira (10.5077296, -66.8548157, 69), planta el modelo GLB
 * maestro calibrado a las proporciones reales de la obra y superpone la capa
 * topográfica real hacia el Parque Nacional El Ávila.
 * ============================================================================
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIntl } from 'react-intl';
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
  Polyline3D,
} from '@vis.gl/react-google-maps/3d';
import { Crosshair, Globe, MapPin } from 'lucide-react';
import type { SolarTimeMode } from './ArchitecturalScene';
import { FacadeLoadingBackdrop } from './FacadeLoadingBackdrop';
import {
  DEFAULT_ARCHITECTURAL_GLB_URL,
  prefetchArchitecturalModelBuffer,
} from './Progressive3DAssetPipeline';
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
import {
  ARCHITECTURAL_HOTSPOTS,
  CALIBRATION_STORAGE_KEY,
  CINEMATIC_TOUR_STOPS,
  DEFAULT_CALIBRATION,
  GLB_ABOVE_GROUND_HEIGHT_AT_UNIT_SCALE,
  GLB_BASEMENT_DEPTH_AT_UNIT_SCALE,
  GLB_PARCEL_AREA_AT_UNIT_SCALE,
  GLB_TOWER_FACADE_AT_UNIT_SCALE,
  MAPS_CAMERA_STORAGE_KEY,
  MAPS_GROUND_CLEARANCE_M,
  METERS_PER_DEG_LAT,
  MIN_VALID_ALTAMIRA_MSL,
  buildRealParcelPolygonLoop,
  clampOffsetMeters,
  computeCalibratedModelPosition,
  computeEntryFocusCameras,
  detectWebGL2Support,
  loadInitialCalibration,
  loadSavedMapsCamera,
  type ArchitecturalHotspot,
  type ParcelCalibrationState,
  type SavedMapsCameraState,
  type SiteLocationPayload,
} from './maps3dSiteData';
import { Maps3DTourAndHotspotCard } from './Maps3DTourAndHotspotCard';
import { Maps3DCameraControls } from './Maps3DCameraControls';
import { Maps3DCalibrationDrawer } from './Maps3DCalibrationDrawer';
import { Maps3DConstructionOverlay } from './Maps3DConstructionOverlay';
import {
  CONSTRUCTION_LEVELS,
  CONSTRUCTION_SITE_PREP_MS,
  CONSTRUCTION_STRUCTURE_MS,
  buildConstructionPlumbLines,
  buildConstructionSlabPolygon,
  computeConstructionSnapshot,
  type ConstructionStageId,
} from './maps3dConstruction';

export { ALTAMIRA_EXACT_COORDS };

interface GoogleMaps3DSiteViewProps {
  geodeticConfig?: Maps3DGeodeticConfig;
  solarTimeMode?: SolarTimeMode;
  onSelectSolarMode?: (mode: SolarTimeMode) => void;
  onSwitchToStudio3D: () => void;
  onSwitchToFloorPlan: () => void;
  allowStudioSwitch?: boolean;
  onClose?: () => void;
}

export const GoogleMaps3DSiteView: React.FC<GoogleMaps3DSiteViewProps> = ({
  geodeticConfig: externalGeodeticConfig,
  solarTimeMode = 'morning',
  onSelectSolarMode,
  onSwitchToStudio3D,
  onSwitchToFloorPlan,
  allowStudioSwitch = !import.meta.env.PROD,
  onClose,
}) => {
  const intl = useIntl();
  const isEn = intl.locale === 'en';
  const fallbackGeodeticConfig = useMaps3DGeodeticConfig();
  const geodeticConfig = externalGeodeticConfig ?? fallbackGeodeticConfig;

  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [hasWebGL2] = useState<boolean>(() => detectWebGL2Support());

  const [siteLocation, setSiteLocation] = useState<SiteLocationPayload>({
    lat: geodeticConfig.parcelCoords.lat,
    lng: geodeticConfig.parcelCoords.lng,
    altitude: geodeticConfig.parcelCoords.altitude,
    formattedAddress: 'Transversal 8, Altamira, Chacao, Caracas, Venezuela',
    placeId: null,
    source: 'user_parcel_exact',
    topography: null,
  });
  const [mapLoadError, setMapLoadError] = useState<string | null>(null);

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
  const prefersReducedMotion = useMemo(
    () =>
      typeof window !== 'undefined' &&
      !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );
  const [isModelAssetFetched, setIsModelAssetFetched] = useState<boolean>(false);
  const [modelDownloadProgress, setModelDownloadProgress] = useState<number>(0);
  const [isModelElementReady, setIsModelElementReady] = useState<boolean>(false);
  const [isMapSteady, setIsMapSteady] = useState<boolean>(false);
  const [isTerrainReady, setIsTerrainReady] = useState<boolean>(false);
  const [isModelGpuReady, setIsModelGpuReady] = useState<boolean>(false);
  const [constructionStage, setConstructionStage] = useState<ConstructionStageId>(() =>
    prefersReducedMotion ? 'completed' : 'idle'
  );
  const [constructionLevelsCount, setConstructionLevelsCount] = useState<number>(() =>
    prefersReducedMotion ? CONSTRUCTION_LEVELS.length : 0
  );
  const [constructionElevationM, setConstructionElevationM] = useState<number>(() =>
    prefersReducedMotion ? GLB_ABOVE_GROUND_HEIGHT_AT_UNIT_SCALE : 0
  );
  const [constructionProgressPct, setConstructionProgressPct] = useState<number>(() =>
    prefersReducedMotion ? 100 : 0
  );
  const [constructionWaitingForModel, setConstructionWaitingForModel] = useState<boolean>(false);
  const [hideInteriorSlabs, setHideInteriorSlabs] = useState<boolean>(false);
  const [showConstructionCompletedNotice, setShowConstructionCompletedNotice] =
    useState<boolean>(false);
  const [constructionRunId, setConstructionRunId] = useState<number>(0);
  const [showGestureHint, setShowGestureHint] = useState<boolean>(false);

  const modelAssetReadyAtRef = useRef<number | null>(null);
  const isModelGpuReadyRef = useRef<boolean>(false);
  const constructionStageRef = useRef<ConstructionStageId>(constructionStage);
  constructionStageRef.current = constructionStage;
  const hasStartedInitialConstructionRef = useRef<boolean>(false);
  const constructionRafRef = useRef<number>(0);
  const completedNoticeTimerRef = useRef<number | null>(null);
  const replayCameraTimerRef = useRef<number | null>(null);
  const isEntryFocusingRef = useRef<boolean>(false);
  const hasUserInteractedRef = useRef<boolean>(false);

  const isConstructing =
    constructionStage === 'site_prep' ||
    constructionStage === 'structure' ||
    constructionStage === 'finishing';
  const isConstructionComplete = constructionStage === 'completed';
  const isBackdropHidden = prefersReducedMotion
    ? isTerrainReady && isModelGpuReady
    : isTerrainReady;
  const isSceneInteractive = isBackdropHidden && isConstructionComplete;

  // Etapa 1: Precargar y validar el binario GLB en caché del navegador EN PARALELO con <Model3D>
  // (montado desde t=0 dentro de <Map3D>) para reportar progreso real y confirmar descarga completa.
  useEffect(() => {
    if (!hasWebGL2 || !apiKey) return;
    let cancelled = false;
    void prefetchArchitecturalModelBuffer(DEFAULT_ARCHITECTURAL_GLB_URL, (ratio) => {
      if (!cancelled) {
        setModelDownloadProgress((prev) => Math.max(prev, Math.min(1, ratio)));
      }
    })
      .then(() => {
        if (!cancelled) {
          modelAssetReadyAtRef.current = Date.now();
          setModelDownloadProgress(1);
          setIsModelAssetFetched(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          modelAssetReadyAtRef.current = Date.now();
          setIsModelAssetFetched(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hasWebGL2, apiKey]);

  // Compuerta A (Terreno): en cuanto Google Maps 3D estabiliza Altamira, levantamos la cortina
  // de inmediato para arrancar la secuencia constructiva arquitectónica sobre la parcela real.
  useEffect(() => {
    if (isTerrainReady || !isMapSteady) return;
    let raf1 = 0;
    let raf2 = 0;
    const settleTimer = window.setTimeout(() => {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsTerrainReady(true);
        });
      });
    }, 320);
    return () => {
      window.clearTimeout(settleTimer);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [isTerrainReady, isMapSteady]);

  // Respaldo de seguridad para la compuerta de terreno si onSteadyChange tarda demasiado
  useEffect(() => {
    if (isTerrainReady || !hasWebGL2 || !apiKey) return;
    const fallback = window.setTimeout(() => setIsTerrainReady(true), 4200);
    return () => window.clearTimeout(fallback);
  }, [isTerrainReady, hasWebGL2, apiKey]);

  // Compuerta B (Modelo 3D en GPU): garantiza que el binario .glb descargó, <gmp-model-3d>
  // está definido y mirth/WASM tuvo margen suficiente para decodificar la malla PBR antes de
  // emerger en la Fase 03 (acabados y entrega de obra).
  useEffect(() => {
    if (isModelGpuReady || !isModelAssetFetched || !isModelElementReady) return;
    const elapsedSinceFetch = modelAssetReadyAtRef.current
      ? Date.now() - modelAssetReadyAtRef.current
      : 0;
    const decodeCushionMs = Math.max(450, 950 - elapsedSinceFetch);
    const readyTimer = window.setTimeout(() => {
      isModelGpuReadyRef.current = true;
      setIsModelGpuReady(true);
    }, decodeCushionMs);
    return () => window.clearTimeout(readyTimer);
  }, [isModelGpuReady, isModelAssetFetched, isModelElementReady]);

  // Respaldo de seguridad para nunca retener indefinidamente la coronación si falla la precarga
  useEffect(() => {
    if (isModelGpuReady || !hasWebGL2 || !apiKey) return;
    const fallbackMs = isModelAssetFetched && isModelElementReady ? 5000 : 12000;
    const fallback = window.setTimeout(() => {
      isModelGpuReadyRef.current = true;
      setIsModelGpuReady(true);
    }, fallbackMs);
    return () => window.clearTimeout(fallback);
  }, [isModelGpuReady, isModelAssetFetched, isModelElementReady, hasWebGL2, apiKey]);

  useEffect(() => {
    if (!isSceneInteractive || showConstructionCompletedNotice) return;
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
  }, [isSceneInteractive, showConstructionCompletedNotice]);

  const dismissGestureHint = useCallback(() => {
    setShowGestureHint(false);
    try {
      localStorage.setItem('caroni_maps3d_gesture_hint', '1');
    } catch {
      // ignorar si localStorage no está disponible
    }
  }, []);

  const initialSavedCameraRef = useRef<SavedMapsCameraState | null>(loadSavedMapsCamera());
  const [calibration, setCalibration] = useState<ParcelCalibrationState>(loadInitialCalibration);

  const parcelGroundMsl =
    siteLocation.topography?.parcelElevationMeters ??
    geodeticConfig.groundElevationMsl ??
    ALTAMIRA_GROUND_ELEVATION_MSL;
  const buildingPivotAltitudeMsl = Math.round((parcelGroundMsl + BUILDING_MIDPOINT_OFFSET_M) * 10) / 10;

  // Plan de cámara de enfoque al entrar al Entorno 3D: siempre centrado en la posición calibrada del edificio.
  // Arranca desde un ángulo aéreo más abierto (tilt 48°, range 255 m) para acelerar la carga inicial de
  // mosaicos 3D detrás de la cortina y ejecuta un enfoque cinematográfico suave sobre Residencias Caroní.
  const entryFocusPlan = useMemo(() => {
    const initialModelPos = computeCalibratedModelPosition(calibration, ALTAMIRA_EXACT_COORDS);
    const heroHeading =
      geodeticConfig.baseMapCamera.tilt >= 28
        ? geodeticConfig.baseMapCamera.heading
        : normalizeDeg360(14 + GLB_TRUE_NORTH_CORRECTION_DEG);
    return computeEntryFocusCameras(initialModelPos, buildingPivotAltitudeMsl, heroHeading);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const initialDefaultCamera = useMemo(
    () => (prefersReducedMotion ? entryFocusPlan.focusCamera : entryFocusPlan.approachCamera),
    [prefersReducedMotion, entryFocusPlan]
  );

  const [mapMode, setMapMode] = useState<MapMode>(
    () => initialSavedCameraRef.current?.mapMode ?? MapMode.HYBRID
  );
  const [activePreset, setActivePreset] = useState<MapsCameraPresetId>('avila');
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
    heading: Math.round(entryFocusPlan.focusCamera.heading),
    tilt: Math.round(entryFocusPlan.focusCamera.tilt),
    range: Math.round(entryFocusPlan.focusCamera.range),
  }));
  const [showSitePin] = useState<boolean>(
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

  const map3dRef = useRef<Map3DRef | null>(null);
  const model3dRef = useRef<Model3DElement | null>(null);
  const cameraSaveTimerRef = useRef<number | null>(null);
  const savedFeedbackTimerRef = useRef<number | null>(null);
  const tourAdvanceTimerRef = useRef<number | null>(null);
  const copiedCalibTimerRef = useRef<number | null>(null);
  const orbitOverlayRef = useRef<HTMLDivElement | null>(null);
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

      if (!isSceneInteractive || isEntryFocusingRef.current) return;

      if (cameraSaveTimerRef.current) window.clearTimeout(cameraSaveTimerRef.current);
      cameraSaveTimerRef.current = window.setTimeout(() => {
        persistLiveMapsState(false);
      }, 420);
    },
    [isSceneInteractive, persistLiveMapsState]
  );

  useEffect(() => {
    return () => {
      if (cameraSaveTimerRef.current) window.clearTimeout(cameraSaveTimerRef.current);
      if (savedFeedbackTimerRef.current) window.clearTimeout(savedFeedbackTimerRef.current);
      if (tourAdvanceTimerRef.current) window.clearTimeout(tourAdvanceTimerRef.current);
      if (completedNoticeTimerRef.current) window.clearTimeout(completedNoticeTimerRef.current);
      if (replayCameraTimerRef.current) window.clearTimeout(replayCameraTimerRef.current);
      if (constructionRafRef.current) window.cancelAnimationFrame(constructionRafRef.current);
      if (hasUserInteractedRef.current) {
        persistLiveMapsState(false);
      }
    };
  }, [persistLiveMapsState]);

  const fetchVerifiedSiteTopography = useCallback(async () => {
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
      // Mantiene coordenadas exactas de Altamira sin bloquear el visor 3D
    }
  }, []);

  useEffect(() => {
    if (!hasWebGL2 || !apiKey) {
      return;
    }
    void fetchVerifiedSiteTopography();
  }, [hasWebGL2, apiKey, fetchVerifiedSiteTopography]);

  const modelPosition = useMemo(
    () => computeCalibratedModelPosition(calibration, ALTAMIRA_EXACT_COORDS),
    [
      calibration.offsetNorthMeters,
      calibration.offsetEastMeters,
      calibration.altitudeOffset,
    ]
  );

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

  const modelScale = useMemo<google.maps.Vector3DLiteral>(() => {
    const base = calibration.scale;
    const yFactor = calibration.coupleBuildingVerticalScale ? calibration.verticalScale : 1;
    return { x: base, y: base * yFactor, z: base };
  }, [calibration.scale, calibration.verticalScale, calibration.coupleBuildingVerticalScale]);

  const modelOrientation = useMemo(
    () => ({
      heading: normalizeDeg360(calibration.heading),
      tilt: normalizeDeg360(calibration.tilt),
      roll: normalizeDeg360(calibration.roll),
    }),
    [calibration.heading, calibration.tilt, calibration.roll]
  );

  // Referencias sincronizadas para que el bucle rAF a 60 FPS lea siempre la calibración vigente
  // sin reiniciar la secuencia ni provocar contienda de props con React.
  const modelPositionRef = useRef(modelPosition);
  modelPositionRef.current = modelPosition;
  const modelScaleRef = useRef(modelScale);
  modelScaleRef.current = modelScale;
  const buildingPivotAltitudeRef = useRef(buildingPivotAltitudeMsl);
  buildingPivotAltitudeRef.current = buildingPivotAltitudeMsl;
  const finalHeightMetersRef = useRef(realWorldMetrics.heightAboveStreetM);
  finalHeightMetersRef.current = realWorldMetrics.heightAboveStreetM;

  // Mientras dura la secuencia constructiva, React entrega props con identidad estable estacionando
  // el modelo 3D bajo rasante (residente en GPU desde t=0) para que rAF lo eleve sin saltos ni pop-in.
  const renderedModelPosition = useMemo(
    () =>
      isConstructionComplete
        ? modelPosition
        : {
            lat: modelPosition.lat,
            lng: modelPosition.lng,
            altitude: Math.min(modelPosition.altitude, -4.5),
          },
    [isConstructionComplete, modelPosition]
  );

  const renderedModelScale = useMemo<google.maps.Vector3DLiteral>(
    () =>
      isConstructionComplete
        ? modelScale
        : {
            x: modelScale.x,
            y: 0.001,
            z: modelScale.z,
          },
    [isConstructionComplete, modelScale]
  );

  // Geometría arquitectónica sobria (cimentación + 5 losas translúcidas + 4 plomadas doradas)
  const constructionGeometry = useMemo(() => {
    const foundationPath = buildConstructionSlabPolygon(
      modelPosition.lat,
      modelPosition.lng,
      calibration.scale,
      modelOrientation.heading,
      0.94,
      0.45
    );
    const slabs = CONSTRUCTION_LEVELS.map((level) => ({
      ...level,
      path: buildConstructionSlabPolygon(
        modelPosition.lat,
        modelPosition.lng,
        calibration.scale,
        modelOrientation.heading,
        level.footprintScale,
        level.altitudeMeters
      ),
    }));
    return { foundationPath, slabs };
  }, [modelPosition.lat, modelPosition.lng, calibration.scale, modelOrientation.heading]);

  const constructionPlumbLines = useMemo(() => {
    if (!isConstructing || hideInteriorSlabs) return [];
    const topAltitude =
      constructionLevelsCount > 0
        ? CONSTRUCTION_LEVELS[Math.min(CONSTRUCTION_LEVELS.length - 1, constructionLevelsCount - 1)]
            .altitudeMeters + 1.4
        : 2.4;
    return buildConstructionPlumbLines(
      modelPosition.lat,
      modelPosition.lng,
      calibration.scale,
      modelOrientation.heading,
      0.78,
      topAltitude
    );
  }, [
    isConstructing,
    hideInteriorSlabs,
    constructionLevelsCount,
    modelPosition.lat,
    modelPosition.lng,
    calibration.scale,
    modelOrientation.heading,
  ]);

  const skipConstructionToComplete = useCallback(
    (shouldFocusCamera = false) => {
      if (constructionRafRef.current) {
        window.cancelAnimationFrame(constructionRafRef.current);
        constructionRafRef.current = 0;
      }
      if (replayCameraTimerRef.current) {
        window.clearTimeout(replayCameraTimerRef.current);
        replayCameraTimerRef.current = null;
      }
      if (completedNoticeTimerRef.current) {
        window.clearTimeout(completedNoticeTimerRef.current);
        completedNoticeTimerRef.current = null;
      }

      const pos = modelPositionRef.current;
      const scl = modelScaleRef.current;
      const el = model3dRef.current;
      if (el) {
        el.scale = { x: scl.x, y: scl.y, z: scl.z };
        el.position = { lat: pos.lat, lng: pos.lng, altitude: pos.altitude };
      }

      setHideInteriorSlabs(false);
      setConstructionLevelsCount(CONSTRUCTION_LEVELS.length);
      setConstructionElevationM(finalHeightMetersRef.current);
      setConstructionProgressPct(100);
      setConstructionWaitingForModel(false);
      setShowConstructionCompletedNotice(false);
      setConstructionStage('completed');

      if (shouldFocusCamera && map3dRef.current) {
        isEntryFocusingRef.current = true;
        const targetCamera = {
          ...entryFocusPlan.focusCamera,
          center: {
            lat: pos.lat,
            lng: pos.lng,
            altitude: buildingPivotAltitudeRef.current,
          },
        };
        setLiveCamera({
          heading: Math.round(targetCamera.heading),
          tilt: Math.round(targetCamera.tilt),
          range: Math.round(targetCamera.range),
        });
        map3dRef.current.flyCameraTo({
          endCamera: targetCamera,
          durationMillis: 900,
        });
      }
    },
    [entryFocusPlan]
  );

  // Disparo automático de la secuencia constructiva justo al estabilizarse el terreno de Altamira
  useEffect(() => {
    if (!isBackdropHidden || hasStartedInitialConstructionRef.current) return;
    hasStartedInitialConstructionRef.current = true;
    if (prefersReducedMotion) {
      setConstructionStage('completed');
      return;
    }
    setConstructionStage('site_prep');
    setConstructionRunId((prev) => prev + 1);
  }, [isBackdropHidden, prefersReducedMotion]);

  // Coreografía constructiva a 60 FPS:
  // Fase 01 (0–0.9s): trazado y cimentación sobre la parcela
  // Fase 02 (0.9–2.3s): 5 losas translúcidas + plomadas doradas (espera elástica si .glb sigue bajando)
  // Fase 03 (2.3–3.6s): emergencia suave del edificio terminado + cámara de enfoque hacia Residencias Caroní
  useEffect(() => {
    if (constructionRunId === 0) return;

    let cancelled = false;
    const startTs = performance.now();
    let finishingStartTs: number | null = null;
    let finishingCameraStarted = false;
    let lastStage: ConstructionStageId = 'site_prep';
    let lastLevels = 0;
    let lastWaiting = false;
    let lastHideSlabs = false;
    let lastHudUpdateTs = 0;

    const initialPos = modelPositionRef.current;
    const initialScale = modelScaleRef.current;
    const initialTuckedAlt = Math.min(initialPos.altitude, -4.5);
    if (model3dRef.current) {
      model3dRef.current.scale = { x: initialScale.x, y: 0.001, z: initialScale.z };
      model3dRef.current.position = {
        lat: initialPos.lat,
        lng: initialPos.lng,
        altitude: initialTuckedAlt,
      };
    }

    setHideInteriorSlabs(false);
    setShowConstructionCompletedNotice(false);
    setConstructionStage('site_prep');
    setConstructionLevelsCount(0);
    setConstructionElevationM(0);
    setConstructionProgressPct(4);
    setConstructionWaitingForModel(false);

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsedMs = now - startTs;
      const pos = modelPositionRef.current;
      const scl = modelScaleRef.current;
      const tuckedAlt = Math.min(pos.altitude, -4.5);

      if (
        finishingStartTs === null &&
        elapsedMs >= CONSTRUCTION_SITE_PREP_MS + CONSTRUCTION_STRUCTURE_MS &&
        isModelGpuReadyRef.current
      ) {
        finishingStartTs = now;
      }

      const finishingElapsedMs = finishingStartTs !== null ? now - finishingStartTs : null;
      const snapshot = computeConstructionSnapshot(
        elapsedMs,
        finishingElapsedMs,
        isModelGpuReadyRef.current,
        finalHeightMetersRef.current
      );

      if (snapshot.stage === 'finishing') {
        if (!finishingCameraStarted) {
          finishingCameraStarted = true;
          const mapRef = map3dRef.current;
          if (mapRef) {
            isEntryFocusingRef.current = true;
            const targetCamera = {
              ...entryFocusPlan.focusCamera,
              center: {
                lat: pos.lat,
                lng: pos.lng,
                altitude: buildingPivotAltitudeRef.current,
              },
            };
            setLiveCamera({
              heading: Math.round(targetCamera.heading),
              tilt: Math.round(targetCamera.tilt),
              range: Math.round(targetCamera.range),
            });
            mapRef.flyCameraTo({
              endCamera: targetCamera,
              durationMillis: entryFocusPlan.durationMillis,
            });
          }
        }

        const el = model3dRef.current;
        if (el) {
          const yScale = Math.max(0.002, scl.y * snapshot.finishingRatio);
          const currentAlt = tuckedAlt + (pos.altitude - tuckedAlt) * snapshot.finishingRatio;
          el.scale = { x: scl.x, y: yScale, z: scl.z };
          el.position = { lat: pos.lat, lng: pos.lng, altitude: currentAlt };
        }

        if (snapshot.finishingRatio > 0.55 && !lastHideSlabs) {
          lastHideSlabs = true;
          setHideInteriorSlabs(true);
        }
      }

      if (snapshot.stage === 'completed') {
        const el = model3dRef.current;
        if (el) {
          el.scale = { x: scl.x, y: scl.y, z: scl.z };
          el.position = { lat: pos.lat, lng: pos.lng, altitude: pos.altitude };
        }
        constructionRafRef.current = 0;
        setHideInteriorSlabs(false);
        setConstructionLevelsCount(CONSTRUCTION_LEVELS.length);
        setConstructionElevationM(snapshot.currentElevationM);
        setConstructionProgressPct(100);
        setConstructionWaitingForModel(false);
        setConstructionStage('completed');
        setShowConstructionCompletedNotice(true);
        if (completedNoticeTimerRef.current) {
          window.clearTimeout(completedNoticeTimerRef.current);
        }
        completedNoticeTimerRef.current = window.setTimeout(() => {
          setShowConstructionCompletedNotice(false);
        }, 1800);
        return;
      }

      if (
        snapshot.stage !== lastStage ||
        snapshot.visibleLevelsCount !== lastLevels ||
        snapshot.waitingForModel !== lastWaiting ||
        now - lastHudUpdateTs >= 70
      ) {
        lastStage = snapshot.stage;
        lastLevels = snapshot.visibleLevelsCount;
        lastWaiting = snapshot.waitingForModel;
        lastHudUpdateTs = now;
        setConstructionStage(snapshot.stage);
        setConstructionLevelsCount(snapshot.visibleLevelsCount);
        setConstructionElevationM(snapshot.currentElevationM);
        setConstructionProgressPct(snapshot.progressPercent);
        setConstructionWaitingForModel(snapshot.waitingForModel);
      }

      constructionRafRef.current = window.requestAnimationFrame(tick);
    };

    constructionRafRef.current = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (constructionRafRef.current) {
        window.cancelAnimationFrame(constructionRafRef.current);
        constructionRafRef.current = 0;
      }
    };
  }, [constructionRunId, entryFocusPlan]);

  const replayConstruction = useCallback(() => {
    if (constructionRafRef.current) {
      window.cancelAnimationFrame(constructionRafRef.current);
      constructionRafRef.current = 0;
    }
    if (completedNoticeTimerRef.current) {
      window.clearTimeout(completedNoticeTimerRef.current);
      completedNoticeTimerRef.current = null;
    }
    if (replayCameraTimerRef.current) {
      window.clearTimeout(replayCameraTimerRef.current);
      replayCameraTimerRef.current = null;
    }
    if (tourAdvanceTimerRef.current) {
      window.clearTimeout(tourAdvanceTimerRef.current);
      tourAdvanceTimerRef.current = null;
    }

    setIsTourActive(false);
    setIsOrbiting(false);
    setActiveHotspotId(null);
    setIsCalibrationOpen(false);
    setIsPickMode(false);
    setShowConstructionCompletedNotice(false);
    setHideInteriorSlabs(false);

    const pos = modelPositionRef.current;
    const scl = modelScaleRef.current;
    const el = model3dRef.current;
    if (el) {
      el.scale = { x: scl.x, y: 0.001, z: scl.z };
      el.position = { lat: pos.lat, lng: pos.lng, altitude: Math.min(pos.altitude, -4.5) };
    }

    const mapRef = map3dRef.current;
    if (mapRef) {
      mapRef.stopCameraAnimation();
      isEntryFocusingRef.current = true;
      const approachTarget = {
        ...entryFocusPlan.approachCamera,
        center: {
          lat: pos.lat,
          lng: pos.lng,
          altitude: buildingPivotAltitudeRef.current,
        },
      };
      setLiveCamera({
        heading: Math.round(approachTarget.heading),
        tilt: Math.round(approachTarget.tilt),
        range: Math.round(approachTarget.range),
      });
      mapRef.flyCameraTo({
        endCamera: approachTarget,
        durationMillis: 700,
      });
    }

    setConstructionLevelsCount(0);
    setConstructionElevationM(0);
    setConstructionProgressPct(4);
    setConstructionWaitingForModel(false);
    setConstructionStage('site_prep');

    replayCameraTimerRef.current = window.setTimeout(() => {
      setConstructionRunId((prev) => prev + 1);
    }, 320);
  }, [entryFocusPlan]);

  const dynamicFov = useMemo(() => {
    const normalized = Math.max(0, Math.min(1, (calibration.verticalScale - 1) / 2));
    return Math.round((40 - normalized * 9) * 10) / 10;
  }, [calibration.verticalScale]);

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

  const handleMap3DRef = useCallback((instance: Map3DRef | null) => {
    map3dRef.current = instance;
    if (instance?.map3d) {
      instance.map3d.setAttribute(
        'internal-usage-attribution-ids',
        'gmp_mcp_codeassist_v1_aistudio'
      );
    }
  }, []);

  const handleModel3DRef = useCallback((instance: Model3DElement | null) => {
    model3dRef.current = instance;
    if (!instance) return;
    if (typeof window !== 'undefined' && window.customElements?.whenDefined) {
      void window.customElements
        .whenDefined('gmp-model-3d')
        .then(() => {
          if (model3dRef.current === instance) {
            setIsModelElementReady(true);
          }
        })
        .catch(() => {
          if (model3dRef.current === instance) {
            setIsModelElementReady(true);
          }
        });
    } else {
      setIsModelElementReady(true);
    }
  }, []);

  useEffect(() => {
    const el = map3dRef.current?.map3d;
    if (el) {
      el.fov = dynamicFov;
    }
  }, [dynamicFov]);

  const nudgePosition = useCallback((deltaNorthMeters: number, deltaEastMeters: number) => {
    setCalibration((prev) => ({
      ...prev,
      offsetNorthMeters: clampOffsetMeters(prev.offsetNorthMeters + deltaNorthMeters),
      offsetEastMeters: clampOffsetMeters(prev.offsetEastMeters + deltaEastMeters),
    }));
  }, []);

  const rotateHeadingBy = useCallback((deltaDeg: number) => {
    setCalibration((prev) => ({
      ...prev,
      heading: normalizeDeg360(prev.heading + deltaDeg),
    }));
  }, []);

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
        verticalScale: calibration.verticalScale,
        coupleBuildingVerticalScale: calibration.coupleBuildingVerticalScale,
        parcelAreaM2: realWorldMetrics.parcelAreaM2,
      },
      null,
      2
    );
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(summary)
        .then(() => {
          setCopiedCalib(true);
          if (copiedCalibTimerRef.current !== null) {
            window.clearTimeout(copiedCalibTimerRef.current);
          }
          copiedCalibTimerRef.current = window.setTimeout(() => {
            copiedCalibTimerRef.current = null;
            setCopiedCalib(false);
          }, 2000);
        })
        .catch(() => {
          // Clipboard permission may be restricted inside sandboxed iframes
        });
    }
  }, [
    modelPosition.lat,
    modelPosition.lng,
    calibration.scale,
    calibration.altitudeOffset,
    calibration.offsetNorthMeters,
    calibration.offsetEastMeters,
    calibration.verticalScale,
    calibration.coupleBuildingVerticalScale,
    modelOrientation,
    realWorldMetrics.parcelAreaM2,
  ]);

  const stopCinematicTour = useCallback(() => {
    hasUserInteractedRef.current = true;
    isEntryFocusingRef.current = false;
    if (
      constructionStageRef.current !== 'completed' ||
      constructionRafRef.current !== 0 ||
      replayCameraTimerRef.current !== null
    ) {
      skipConstructionToComplete(false);
    }
    setIsTourActive(false);
    if (tourAdvanceTimerRef.current) {
      window.clearTimeout(tourAdvanceTimerRef.current);
      tourAdvanceTimerRef.current = null;
    }
    map3dRef.current?.stopCameraAnimation();
  }, [skipConstructionToComplete]);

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

  const handleOrbitPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (interactionMode !== 'orbit' || isPickMode) return;
      const mapRef = map3dRef.current;
      const el = mapRef?.map3d;
      if (!mapRef || !el) return;

      stopCinematicTour();
      setIsOrbiting(false);
      mapRef.stopCameraAnimation();

      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors on synthetic or canceled pointers
      }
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
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore releasePointerCapture errors when pointer is already released
      }
      orbitDragStateRef.current.active = false;
      orbitDragStateRef.current.pointerId = null;
      setIsDraggingOrbit(false);
      handleCameraChanged();
    },
    [handleCameraChanged]
  );

  const handleOrbitWheel = useCallback(
    (e: WheelEvent) => {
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

  useEffect(() => {
    const overlayEl = orbitOverlayRef.current;
    if (!overlayEl || !isBackdropHidden || interactionMode !== 'orbit' || isPickMode || mapLoadError) {
      return;
    }
    const onNativeWheel = (event: WheelEvent) => {
      if (showGestureHint) dismissGestureHint();
      handleOrbitWheel(event);
    };
    overlayEl.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      overlayEl.removeEventListener('wheel', onNativeWheel);
    };
  }, [
    isBackdropHidden,
    interactionMode,
    isPickMode,
    mapLoadError,
    showGestureHint,
    dismissGestureHint,
    handleOrbitWheel,
  ]);

  useEffect(() => {
    return () => {
      if (copiedCalibTimerRef.current !== null) {
        window.clearTimeout(copiedCalibTimerRef.current);
        copiedCalibTimerRef.current = null;
      }
    };
  }, []);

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

  if (!hasWebGL2) {
    return (
      <div className="w-full h-full min-h-[360px] flex flex-col items-center justify-center bg-[#14120E] text-[#FAF8F5] px-6 text-center gap-4">
        <Globe className="w-10 h-10 text-[#C9A86A]" />
        <div className="max-w-md space-y-1.5">
          <h3 className="font-display text-lg text-[#FAF8F5]">
            {intl.formatMessage({ id: 'maps3d.webgl.title' })}
          </h3>
          <p className="text-xs text-[#C9C4B5] leading-relaxed">
            {intl.formatMessage({ id: 'maps3d.webgl.body' })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {allowStudioSwitch ? (
            <>
              <button
                type="button"
                onClick={onSwitchToStudio3D}
                className="font-meta text-[10px] px-4 py-2 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer"
              >
                {intl.formatMessage({ id: 'maps3d.webgl.backStudio' })}
              </button>
              <button
                type="button"
                onClick={onSwitchToFloorPlan}
                className="font-meta text-[10px] px-4 py-2 rounded-full border border-[#C9A86A]/40 text-[#FAF8F5] hover:bg-white/5 cursor-pointer"
              >
                {intl.formatMessage({ id: 'maps3d.webgl.viewPlans' })}
              </button>
            </>
          ) : (
            onClose && (
              <button
                type="button"
                onClick={onClose}
                className="font-meta text-[10px] px-5 py-2 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer"
              >
                {isEn ? 'Close' : 'Cerrar'}
              </button>
            )
          )}
        </div>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="w-full h-full min-h-[360px] flex flex-col items-center justify-center bg-[#14120E] text-[#FAF8F5] px-6 text-center gap-4">
        <MapPin className="w-10 h-10 text-[#C9A86A]" />
        <div className="max-w-md space-y-1.5">
          <h3 className="font-display text-lg text-[#FAF8F5]">
            {isEn ? 'Google Maps Platform key required' : 'Llave de Google Maps Platform pendiente'}
          </h3>
          <p className="text-xs text-[#C9C4B5] leading-relaxed">
            {isEn ? (
              <>
                Configure <code className="text-[#C9A86A]">VITE_GOOGLE_MAPS_API_KEY</code> to
                enable Photorealistic 3D Tiles in Altamira (10.5077296, -66.8548157).
              </>
            ) : (
              <>
                Configura la variable <code className="text-[#C9A86A]">VITE_GOOGLE_MAPS_API_KEY</code>{' '}
                para activar la capa de Photorealistic 3D Tiles en Altamira (10.5077296, -66.8548157).
              </>
            )}
          </p>
        </div>
        {allowStudioSwitch ? (
          <button
            type="button"
            onClick={onSwitchToStudio3D}
            className="font-meta text-[10px] px-4 py-2 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer"
          >
            {intl.formatMessage({ id: 'maps3d.webgl.backStudio' })}
          </button>
        ) : (
          onClose && (
            <button
              type="button"
              onClick={onClose}
              className="font-meta text-[10px] px-5 py-2 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer"
            >
              {isEn ? 'Close' : 'Cerrar'}
            </button>
          )
        )}
      </div>
    );
  }

  const map3DAttributionProps = {
    internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
  } as Partial<Map3DProps>;

  const activeTourStop = isTourActive ? CINEMATIC_TOUR_STOPS[tourStepIndex] : null;
  const loadingProgressPercent = isBackdropHidden
    ? 100
    : !isMapSteady
      ? Math.round(18 + modelDownloadProgress * 54)
      : prefersReducedMotion && !isModelGpuReady
        ? 86
        : 94;
  const loadingStageSubtitle = !isMapSteady
    ? isEn
      ? 'Preparing Altamira & El Ávila photorealistic 3D terrain...'
      : 'Preparando la topografía 3D real de Altamira y El Ávila...'
    : prefersReducedMotion && !isModelGpuReady
      ? isEn
        ? 'Finalizing Residencias Caroní 3D architectural model...'
        : 'Finalizando el modelo arquitectónico 3D de Residencias Caroní...'
      : isEn
        ? 'Setting up site survey on Transversal 8...'
        : 'Preparando replanteo sobre la parcela de Transversal 8...';

  return (
    <div
      className={`relative w-full h-full min-h-[360px] bg-[#0F0E0C] overflow-hidden ${
        isPickMode ? 'cursor-crosshair' : ''
      }`}
    >
      <APIProvider
        apiKey={apiKey}
        libraries={['maps3d', 'marker']}
        language={isEn ? 'en' : 'es'}
        region="VE"
        solutionChannel="gmp_mcp_codeassist_v1_aistudio"
        onError={() => {
          setMapLoadError(
            isEn
              ? 'Unable to load Google Maps JavaScript API. Please check your network connection or account quota.'
              : 'Error al cargar Google Maps JavaScript API. Verifica la conexión o la cuota de tu cuenta.'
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
          description={
            isEn
              ? 'Photorealistic 3D terrain surrounding Residencias Caroní in Altamira facing El Ávila National Park'
              : 'Terreno topográfico real Photorealistic 3D Tiles de Residencias Caroní en Altamira frente al Parque Nacional El Ávila'
          }
          style={{
            width: '100%',
            height: '100%',
            filter:
              solarTimeMode === 'golden'
                ? 'sepia(0.24) saturate(1.22) contrast(1.05) brightness(0.95)'
                : solarTimeMode === 'night'
                  ? 'brightness(0.56) contrast(1.14) saturate(0.75) hue-rotate(-12deg)'
                  : 'none',
            transition: 'filter 700ms ease',
          }}
          onClick={handleMapClick}
          onCameraChanged={handleCameraChanged}
          onSteadyChange={(event) => {
            setIsMapSteady(Boolean(event.detail?.isSteady));
          }}
          onAnimationEnd={() => {
            isEntryFocusingRef.current = false;
            setIsOrbiting(false);
            handleCameraChanged();
          }}
          onError={() => {
            setMapLoadError(
              isEn
                ? 'Photorealistic 3D Tiles could not initialize 3D rendering on this device.'
                : 'El visor Photorealistic 3D Tiles no pudo inicializar los mosaicos 3D en este dispositivo.'
            );
          }}
          {...map3DAttributionProps}
        >
          {flattenParcelPad && <Flattener path={parcelPadPath} />}

          {showParcelOutline && (
            <Polygon3D
              path={parcelPerimeterPath}
              altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
              strokeColor="#C9A86A"
              strokeWidth={2}
              fillColor="rgba(201, 168, 106, 0.12)"
            />
          )}

          {/* Simulación constructiva arquitectónica sobria: cimentación, losas translúcidas por nivel y plomadas doradas */}
          {isConstructing && (
            <Polygon3D
              path={constructionGeometry.foundationPath}
              altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
              extruded
              strokeColor="#C9A86A"
              strokeWidth={2}
              fillColor="rgba(232, 224, 208, 0.24)"
            />
          )}

          {isConstructing &&
            !hideInteriorSlabs &&
            constructionGeometry.slabs.slice(0, constructionLevelsCount).map((slab, idx) => (
              <Polygon3D
                key={slab.id}
                path={slab.path}
                altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
                strokeColor="#C9A86A"
                strokeWidth={2}
                fillColor={
                  idx === constructionLevelsCount - 1
                    ? 'rgba(201, 168, 106, 0.30)'
                    : 'rgba(244, 240, 232, 0.20)'
                }
              />
            ))}

          {isConstructing &&
            !hideInteriorSlabs &&
            constructionPlumbLines.map((coords, idx) => (
              <Polyline3D
                key={`plumb-${idx}`}
                coordinates={coords}
                altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
                strokeColor="rgba(201, 168, 106, 0.80)"
                strokeWidth={2}
              />
            ))}

          {/* Montado desde t=0 en paralelo con los mosaicos 3D para que el motor WASM decodifique el .glb sin esperar etapas secuenciales */}
          <Model3D
            ref={handleModel3DRef}
            src={modelSrc}
            position={renderedModelPosition}
            altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
            scale={renderedModelScale}
            orientation={modelOrientation}
          />

          {showSitePin && isConstructionComplete && (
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

          {showSitePin &&
            isConstructionComplete &&
            hotspotGeoPositions.map((spot) => (
              <Marker3D
                key={spot.id}
                position={spot.position}
                altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
                extruded
                onClick={() => flyToHotspot(spot)}
                label={isEn ? spot.shortLabelEn : spot.shortLabel}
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

      {/* Viñeta cinematográfica modulada por horario solar */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-40 z-[5] bg-gradient-to-b transition-colors duration-700 ${
          solarTimeMode === 'golden'
            ? 'from-[#241309]/85 via-[#4A2511]/35 to-transparent'
            : solarTimeMode === 'night'
              ? 'from-[#05070D]/92 via-[#0A0F1C]/45 to-transparent'
              : 'from-[#0F0E0C]/80 via-[#0F0E0C]/30 to-transparent'
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 bottom-0 h-52 z-[5] bg-gradient-to-t transition-colors duration-700 ${
          solarTimeMode === 'golden'
            ? 'from-[#1A0E07]/90 via-[#2E180B]/35 to-transparent'
            : solarTimeMode === 'night'
              ? 'from-[#05070D]/95 via-[#090D18]/45 to-transparent'
              : 'from-[#0F0E0C]/90 via-[#0F0E0C]/35 to-transparent'
        }`}
      />

      {/* Capa Interactiva de Órbita 3D Directa (activa en cuanto el terreno es visible; arrastrar o hacer zoom completa la obra al instante) */}
      {isBackdropHidden && interactionMode === 'orbit' && !isPickMode && !mapLoadError && (
        <div
          ref={orbitOverlayRef}
          role="application"
          aria-label={
            isEn
              ? '3D terrain view of Residencias Caroní. Drag to orbit and tilt; scroll to zoom.'
              : 'Vista 3D del terreno de Residencias Caroní. Arrastra para girar e inclinar; usa la rueda para acercar o alejar.'
          }
          onPointerDown={(e) => {
            if (showGestureHint) dismissGestureHint();
            handleOrbitPointerDown(e);
          }}
          onPointerMove={handleOrbitPointerMove}
          onPointerUp={handleOrbitPointerUp}
          onPointerCancel={handleOrbitPointerUp}
          className={`absolute inset-0 z-10 touch-none select-none ${
            isDraggingOrbit ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />
      )}

      {/* Cortina breve sobre la fachada oficial mientras estabiliza el terreno Photorealistic 3D */}
      {!mapLoadError && (
        <FacadeLoadingBackdrop
          title={intl.formatMessage({ id: 'maps3d.loading.title' })}
          subtitle={loadingStageSubtitle}
          progressPercent={loadingProgressPercent}
          footerLabel={`${loadingProgressPercent}% · ALTAMIRA · EL ÁVILA`}
          hidden={isBackdropHidden}
          fadeOutOnReady
          className="z-[35]"
        />
      )}

      {/* Franja arquitectónica minimalista durante la simulación constructiva y aviso breve de obra concluida */}
      {isBackdropHidden && !mapLoadError && (
        <Maps3DConstructionOverlay
          stage={constructionStage}
          visibleLevelsCount={constructionLevelsCount}
          currentElevationM={constructionElevationM}
          progressPercent={constructionProgressPct}
          waitingForModel={constructionWaitingForModel}
          showCompletedNotice={showConstructionCompletedNotice}
          onSkip={() => skipConstructionToComplete(true)}
        />
      )}

      {/* Banner guía de anclaje */}
      {isPickMode && (
        <div className="absolute top-[calc(env(safe-area-inset-top)+4.25rem)] sm:top-[68px] left-1/2 -translate-x-1/2 z-40 pointer-events-auto max-w-[calc(100vw-1.5rem)] bg-[#C9A86A] text-[#0A0908] px-4 py-2 rounded-full shadow-xl flex items-center gap-2.5 font-meta text-[10px] font-bold tracking-[0.12em]">
          <Crosshair className="w-3.5 h-3.5" />
          <span className="whitespace-nowrap">
            {isEn
              ? 'CLICK THE CENTER OF THE SITE TO ANCHOR THE MODEL'
              : 'HAZ CLIC SOBRE EL CENTRO DE LA OBRA PARA ANCLAR LA MAQUETA'}
          </span>
          <button
            onClick={() => setIsPickMode(false)}
            className="ml-1 px-2.5 py-0.5 rounded-full bg-[#0A0908]/15 hover:bg-[#0A0908]/25 cursor-pointer whitespace-nowrap"
          >
            {isEn ? 'Cancel' : 'Cancelar'}
          </button>
        </div>
      )}

      {/* Aviso de error de carga */}
      {mapLoadError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-[#14120E] px-6 text-center gap-4">
          <Globe className="w-8 h-8 text-[#C9A86A]" strokeWidth={1.25} />
          <p className="font-display text-xl text-[#FAF8F5]">
            {intl.formatMessage({ id: 'maps3d.error.title' })}
          </p>
          <p className="text-[13px] text-[#C9C4B5] max-w-sm leading-relaxed">{mapLoadError}</p>
          <div className="flex items-center gap-2">
            {allowStudioSwitch ? (
              <button
                type="button"
                onClick={onSwitchToStudio3D}
                className="font-meta text-[10px] px-5 h-10 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer hover:bg-[#D8BA7E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F5]"
              >
                {intl.formatMessage({ id: 'maps3d.error.backToStudio' })}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setMapLoadError(null)}
                  className="font-meta text-[10px] px-5 h-10 rounded-full bg-[#C9A86A] text-[#0A0908] font-bold cursor-pointer hover:bg-[#D8BA7E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F5]"
                >
                  {isEn ? 'Retry' : 'Reintentar'}
                </button>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="font-meta text-[10px] px-5 h-10 rounded-full border border-[#C9A86A]/45 text-[#FAF8F5] hover:bg-white/10 cursor-pointer transition-colors"
                  >
                    {isEn ? 'Close' : 'Cerrar'}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Resumen de ubicación visible desde que se descubre la parcela de Altamira */}
      <div
        className={`transition-opacity duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isBackdropHidden ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isBackdropHidden}
      >
        <div className="absolute top-[calc(env(safe-area-inset-top)+4.25rem)] left-4 sm:top-[70px] sm:left-6 z-30 pointer-events-none max-w-[calc(100%-84px)] sm:max-w-md [text-shadow:0_1px_14px_rgba(0,0,0,0.65)]">
          <h3 className="font-display text-xl min-[390px]:text-2xl sm:text-[2rem] leading-[1.05] text-[#FAF8F5]">
            Residencias Caroní
          </h3>
          <p className="mt-1 text-[13px] sm:text-sm text-[#EFEBE0]">
            {intl.formatMessage({ id: 'maps3d.summary.location' })}
          </p>
          <p className="mt-2 font-mono text-[11px] tabular-nums text-[#E6D6B3]">
            {Math.round(parcelGroundMsl)} {isEn ? 'm ASL' : 'm s.n.m.'}
            <span className="mx-1.5 text-[#C9A86A]/60" aria-hidden="true">·</span>
            {realWorldMetrics.parcelAreaM2} m²
            <span className="mx-1.5 text-[#C9A86A]/60" aria-hidden="true">·</span>
            {intl.formatMessage(
              { id: 'maps3d.summary.height' },
              { height: realWorldMetrics.heightAboveStreetM }
            )}
          </p>
          {canCalibrate && (
            <p className="mt-1 font-mono text-[10px] tabular-nums text-[#C9C4B5]/80">
              Inclinación {liveCamera.tilt}° · Azimut {liveCamera.heading}° · {liveCamera.range} m
            </p>
          )}
        </div>
      </div>

      {/* Controles y tarjetas interactivas visibles en cuanto concluye la construcción */}
      <div
        className={`transition-opacity duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isSceneInteractive ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isSceneInteractive}
      >
        {!isCalibrationOpen && (
          <Maps3DTourAndHotspotCard
            activeTourStop={activeTourStop}
            tourStepIndex={tourStepIndex}
            activeHotspot={activeHotspot}
            onStopTour={stopCinematicTour}
            onSelectTourStep={(idx) => flyToTourStep(idx, true)}
            onCloseHotspot={() => setActiveHotspotId(null)}
            onSwitchToStudio3D={onSwitchToStudio3D}
            onSwitchToFloorPlan={onSwitchToFloorPlan}
            allowStudioSwitch={allowStudioSwitch}
          />
        )}

        <Maps3DCameraControls
          liveHeading={liveCamera.heading}
          isOrbiting={isOrbiting}
          interactionMode={interactionMode}
          mapMode={mapMode}
          canCalibrate={canCalibrate}
          isCalibrationOpen={isCalibrationOpen}
          showGestureHint={showGestureHint}
          isCoarsePointer={isCoarsePointer}
          isTourActive={isTourActive}
          isConstructing={isConstructing}
          activePreset={activePreset}
          activeHotspotId={activeHotspotId}
          solarTimeMode={solarTimeMode}
          onSelectSolarMode={(mode) => onSelectSolarMode?.(mode)}
          onAlignNorth={() => adjustCamera3D({ absoluteHeading: 0 })}
          onZoomIn={() => adjustCamera3D({ rangeFactor: 0.78 })}
          onZoomOut={() => adjustCamera3D({ rangeFactor: 1.28 })}
          onCenterModel={() => flyToPreset('avila')}
          onToggleOrbit360={toggleOrbit360}
          onToggleInteractionMode={() => setInteractionMode((prev) => (prev === 'pan' ? 'orbit' : 'pan'))}
          onToggleMapLabels={() =>
            setMapMode((prev) => (prev === MapMode.HYBRID ? MapMode.SATELLITE : MapMode.HYBRID))
          }
          onReplayConstruction={replayConstruction}
          onToggleCalibration={() => setIsCalibrationOpen((prev) => !prev)}
          onDismissGestureHint={dismissGestureHint}
          onToggleTour={toggleCinematicTour}
          onFlyToPreset={flyToPreset}
          onFlyToHotspot={flyToHotspot}
        />
      </div>

      {canCalibrate && isCalibrationOpen && (
        <Maps3DCalibrationDrawer
          calibration={calibration}
          setCalibration={setCalibration}
          modelOrientation={modelOrientation}
          realWorldMetrics={realWorldMetrics}
          isPickMode={isPickMode}
          flattenParcelPad={flattenParcelPad}
          showParcelOutline={showParcelOutline}
          savedHereFeedback={savedHereFeedback}
          lastSavedTime={lastSavedTime}
          copiedCalib={copiedCalib}
          onClose={() => setIsCalibrationOpen(false)}
          onTogglePickMode={() => {
            setIsPickMode((prev) => !prev);
            flyToPreset('top');
          }}
          onRecenterCamera={() => adjustCamera3D({ recenterOnModel: true })}
          onNudgePosition={nudgePosition}
          onRotateHeadingBy={rotateHeadingBy}
          onScaleChange={handleScaleChange}
          onToggleFlattenParcelPad={() => setFlattenParcelPad((prev) => !prev)}
          onToggleShowParcelOutline={() => setShowParcelOutline((prev) => !prev)}
          onSavePosition={() => persistLiveMapsState(true)}
          onCopyCalibration={handleCopyCalibration}
          onResetOriginal={resetToOriginalPosition}
        />
      )}
    </div>
  );
};
