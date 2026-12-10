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
  const [isModelAssetFetched, setIsModelAssetFetched] = useState<boolean>(false);
  const [modelDownloadProgress, setModelDownloadProgress] = useState<number>(0);
  const [isModelElementReady, setIsModelElementReady] = useState<boolean>(false);
  const [isMapSteady, setIsMapSteady] = useState<boolean>(false);
  const [isSceneFullyReady, setIsSceneFullyReady] = useState<boolean>(false);
  const [showGestureHint, setShowGestureHint] = useState<boolean>(false);

  // Etapa 1: Descargar y validar el binario GLB completo en caché del navegador antes de montar <Model3D>
  // para asegurar que el motor WASM de Google Maps 3D lea el edificio al instante y sin cortes de red.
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
          setModelDownloadProgress(1);
          setIsModelAssetFetched(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          // Permitir montaje directo de <Model3D> como respaldo si el prefetch falla
          setIsModelAssetFetched(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hasWebGL2, apiKey]);

  // Etapa 2: Esperar a que tanto el modelo 3D GLB (montado y actualizado) como el terreno 3D
  // alcancen estado estable sostenido + margen de decodificación WASM/GPU antes de retirar la cortina.
  useEffect(() => {
    if (isSceneFullyReady || !isModelAssetFetched || !isModelElementReady || !isMapSteady) {
      return;
    }
    let raf1 = 0;
    let raf2 = 0;
    const settleTimer = window.setTimeout(() => {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          setIsSceneFullyReady(true);
        });
      });
    }, 1200);
    return () => {
      window.clearTimeout(settleTimer);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [isSceneFullyReady, isModelAssetFetched, isModelElementReady, isMapSteady]);

  // Respaldo de seguridad para nunca bloquear la escena indefinidamente si onSteadyChange no estabiliza
  useEffect(() => {
    if (isSceneFullyReady || !hasWebGL2 || !apiKey) return;
    const fallbackMs = isModelAssetFetched && isModelElementReady ? 8500 : 22000;
    const fallback = window.setTimeout(() => setIsSceneFullyReady(true), fallbackMs);
    return () => window.clearTimeout(fallback);
  }, [isSceneFullyReady, isModelAssetFetched, isModelElementReady, hasWebGL2, apiKey]);

  useEffect(() => {
    if (!isSceneFullyReady) return;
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
  }, [isSceneFullyReady]);

  const dismissGestureHint = useCallback(() => {
    setShowGestureHint(false);
    try {
      localStorage.setItem('caroni_maps3d_gesture_hint', '1');
    } catch {
      // ignorar si localStorage no está disponible
    }
  }, []);

  const initialSavedCameraRef = useRef<SavedMapsCameraState | null>(loadSavedMapsCamera());

  const parcelGroundMsl =
    siteLocation.topography?.parcelElevationMeters ??
    geodeticConfig.groundElevationMsl ??
    ALTAMIRA_GROUND_ELEVATION_MSL;
  const buildingPivotAltitudeMsl = Math.round((parcelGroundMsl + BUILDING_MIDPOINT_OFFSET_M) * 10) / 10;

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
  const [calibration, setCalibration] = useState<ParcelCalibrationState>(loadInitialCalibration);

  const map3dRef = useRef<Map3DRef | null>(null);
  const model3dRef = useRef<Model3DElement | null>(null);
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
  const loadingProgressPercent = isSceneFullyReady
    ? 100
    : !isModelAssetFetched
      ? Math.round(12 + modelDownloadProgress * 50)
      : !isModelElementReady || !isMapSteady
        ? 78
        : 94;
  const loadingStageSubtitle = !isModelAssetFetched
    ? isEn
      ? 'Downloading the 3D architectural model and preparing Altamira surroundings...'
      : 'Descargando el modelo arquitectónico 3D y preparando el entorno de Altamira...'
    : !isModelElementReady || !isMapSteady
      ? isEn
        ? 'Positioning Residencias Caroní onto El Ávila photorealistic 3D terrain...'
        : 'Integrando Residencias Caroní sobre la topografía 3D real de El Ávila...'
      : isEn
        ? 'Finalizing 3D building and surrounding render...'
        : 'Finalizando el renderizado del modelo 3D y su entorno...';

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

          {isModelAssetFetched && (
            <Model3D
              ref={handleModel3DRef}
              src={modelSrc}
              position={modelPosition}
              altitudeMode={AltitudeMode.RELATIVE_TO_GROUND}
              scale={modelScale}
              orientation={modelOrientation}
            />
          )}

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

          {showSitePin &&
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

      {/* Capa Interactiva de Órbita 3D Directa (activa una vez cargada la escena y el modelo 3D) */}
      {isSceneFullyReady && interactionMode === 'orbit' && !isPickMode && !mapLoadError && (
        <div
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
          onWheel={(e) => {
            if (showGestureHint) dismissGestureHint();
            handleOrbitWheel(e);
          }}
          className={`absolute inset-0 z-10 touch-none select-none ${
            isDraggingOrbit ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />
      )}

      {/* Carga del terreno y modelo 3D sobre la fachada oficial de Residencias Caroní */}
      {!mapLoadError && (
        <FacadeLoadingBackdrop
          title={intl.formatMessage({ id: 'maps3d.loading.title' })}
          subtitle={loadingStageSubtitle}
          progressPercent={loadingProgressPercent}
          footerLabel={`${loadingProgressPercent}% · ALTAMIRA · EL ÁVILA`}
          hidden={isSceneFullyReady}
          fadeOutOnReady
          className="z-[35]"
        />
      )}

      {/* Banner guía de anclaje */}
      {isPickMode && (
        <div className="absolute top-[98px] sm:top-[68px] left-1/2 -translate-x-1/2 z-40 pointer-events-auto bg-[#C9A86A] text-[#0A0908] px-4 py-2 rounded-full shadow-xl flex items-center gap-2.5 font-meta text-[10px] font-bold tracking-[0.12em]">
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

      {/* Controles y resumen visibles únicamente cuando la escena y el modelo 3D están completamente cargados */}
      <div
        className={`transition-opacity duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isSceneFullyReady ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!isSceneFullyReady}
      >
        {/* Resumen de ubicación en esquina superior izquierda */}
        <div className="absolute top-[102px] left-4 sm:top-[70px] sm:left-6 z-30 pointer-events-none max-w-[calc(100%-88px)] sm:max-w-md [text-shadow:0_1px_14px_rgba(0,0,0,0.65)]">
          <h3 className="font-display text-2xl sm:text-[2rem] leading-[1.05] text-[#FAF8F5]">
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
