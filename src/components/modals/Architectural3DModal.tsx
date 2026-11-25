import React, { useCallback, useEffect, useRef, useState, Suspense, lazy } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as THREE from './3d/three';
import {
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  Sparkles,
  RotateCw,
  MessageSquare,
  Globe,
  Hand,
  BookmarkCheck,
  Check,
  ArrowUp,
  ArrowDown,
  Plus,
  Minus,
  Focus,
  Mountain,
} from 'lucide-react';
import { UnitData } from '../../types/brand';
import { AIChatbot } from './AIChatbot';
import { SilentErrorBoundary } from '../ui/SilentErrorBoundary';
import { useModalA11y } from '../../hooks/useModalA11y';
import {
  useMaps3DGeodeticConfig,
  type StudioSphericalState,
} from '../../hooks/useMaps3DGeodeticConfig';

const GoogleMaps3DSiteView = lazy(() =>
  import('./3d/GoogleMaps3DSiteView').then((m) => ({ default: m.GoogleMaps3DSiteView }))
);

import { UNITS_DATA, BRAND_INFO, MILESTONES_DATA } from '../../data/brandData';
import { CaroniIsotype, ArchitecturalElevation, FloorPlanSchema } from '../ui/ArchitecturalDrawings';
import { useConfidentiality } from '../../context/ConfidentialityContext';
import { VoiceNavigationController, VoiceNavigationCommand, VoiceFeedback } from '../../utils/voiceNavigationController';
import { VoiceControlHUD } from '../ui/VoiceControlHUD';
import { trackConversionEvent } from '../../services/analyticsService';
import { captureHandledException, captureTelemetryMessage } from '../../services/errorMonitoring';
import {
  createArchitecturalEnvironmentMap,
  SceneMaterials,
  UnitMeshRegistry,
  UnitAnchor,
  SolarTimeMode,
} from './3d/ArchitecturalScene';
import { createAltamiraModelContext } from './3d/AltamiraModelContext';
import { loadArchitecturalBuilding } from './3d/ArchitecturalModelLoader';
import type { HqRenderer } from './3d/hqRender';

/**
 * Exposición por momento del día para AgX (más neutro que ACES: no vira los verdes a lima
 * ni quema los blancos del concreto). Calibrada contra los renders oficiales.
 */
const EXPOSURE_BY_SOLAR_MODE = { morning: 1.18, golden: 1.24, night: 1.0 } as const;

/**
 * Altura de enfoque por estrato (m), a mitad de cada unidad según las losas reales del modelo:
 * PB dúplex 4.4–12.4 · P2 12.4–16.4 · P3 16.4–20.4 · PH dúplex 20.4–28.4.
 */
const FLOOR_FOCUS_Y = { ALL: 14.5, PB: 8.4, P2: 14.4, P3: 18.4, MIRADOR: 24.4 } as const;
import {
  createProgressive3DAssetPipeline,
  yieldToMainThread,
  ProgressiveLoadStageInfo,
  Progressive3DPipelineInstance,
} from './3d/Progressive3DAssetPipeline';

interface Architectural3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedUnit: UnitData;
  onSelectUnit: (unit: UnitData) => void;
  initialViewMode?: 'assembled' | 'exploded' | 'floorplan' | 'maps3d';
}

const STUDIO_WORKSPACE_STORAGE_KEY = 'residencias_caroni_3d_workspace_v1';

interface SavedStudioWorkspace {
  viewMode: 'assembled' | 'exploded' | 'floorplan' | 'maps3d';
  cameraView: 'iso' | 'north' | 'south' | 'east' | 'west' | 'top';
  solarTimeMode: SolarTimeMode;
  activeFloorFilter: 'ALL' | 'PB' | 'P2' | 'P3' | 'MIRADOR';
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

const VALID_VIEW_MODES: ReadonlyArray<'assembled' | 'exploded' | 'floorplan' | 'maps3d'> = [
  'assembled',
  'exploded',
  'floorplan',
  'maps3d',
];
const VALID_CAMERA_VIEWS: ReadonlyArray<'iso' | 'north' | 'south' | 'east' | 'west' | 'top'> = [
  'iso',
  'north',
  'south',
  'east',
  'west',
  'top',
];
const VALID_FLOOR_FILTERS: ReadonlyArray<'ALL' | 'PB' | 'P2' | 'P3' | 'MIRADOR'> = [
  'ALL',
  'PB',
  'P2',
  'P3',
  'MIRADOR',
];
const VALID_SOLAR_MODES: ReadonlyArray<SolarTimeMode> = ['morning', 'golden', 'night'];

function loadSavedStudioWorkspace(): SavedStudioWorkspace | null {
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
      viewMode: VALID_VIEW_MODES.includes(parsed.viewMode as 'assembled')
        ? (parsed.viewMode as SavedStudioWorkspace['viewMode'])
        : 'assembled',
      cameraView: VALID_CAMERA_VIEWS.includes(parsed.cameraView as 'iso')
        ? (parsed.cameraView as SavedStudioWorkspace['cameraView'])
        : 'iso',
      solarTimeMode: VALID_SOLAR_MODES.includes(parsed.solarTimeMode as SolarTimeMode)
        ? (parsed.solarTimeMode as SolarTimeMode)
        : 'morning',
      activeFloorFilter: VALID_FLOOR_FILTERS.includes(parsed.activeFloorFilter as 'ALL')
        ? (parsed.activeFloorFilter as SavedStudioWorkspace['activeFloorFilter'])
        : 'ALL',
      selectedUnitId: typeof parsed.selectedUnitId === 'string' ? parsed.selectedUnitId : undefined,
      camera: {
        rotationX: Math.max(-0.08, Math.min(1.54, cam.rotationX)),
        rotationY: Number.isFinite(cam.rotationY) ? cam.rotationY : -0.34,
        zoom: Math.max(20, Math.min(195, cam.zoom)),
        panX: typeof cam.panX === 'number' && Number.isFinite(cam.panX) ? Math.max(-42, Math.min(42, cam.panX)) : 0,
        panZ: typeof cam.panZ === 'number' && Number.isFinite(cam.panZ) ? Math.max(-42, Math.min(42, cam.panZ)) : 0,
        lookAtY: typeof cam.lookAtY === 'number' && Number.isFinite(cam.lookAtY) ? Math.max(0, Math.min(32, cam.lookAtY)) : 14.5,
      },
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export const Architectural3DModal: React.FC<Architectural3DModalProps> = ({
  isOpen,
  onClose,
  selectedUnit,
  onSelectUnit,
  initialViewMode = 'assembled',
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const { isAccredited, activeLead, credentials } = useConfidentiality();
  // Foco atrapado, devolución del foco y scroll bloqueado (Escape ya lo gestiona el efecto principal)
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose, { escape: false });

  const initialSavedRef = useRef<SavedStudioWorkspace | null>(loadSavedStudioWorkspace());
  const sanitizedInitial =
    typeof initialViewMode === 'string' &&
    VALID_VIEW_MODES.includes(initialViewMode as 'assembled')
      ? (initialViewMode as 'assembled' | 'exploded' | 'floorplan' | 'maps3d')
      : 'assembled';

  // Si el usuario dejó guardada una vista previa, restaurarla salvo que se solicite una pestaña específica distinta al valor por defecto
  const [viewMode, setViewMode] = useState<'assembled' | 'exploded' | 'floorplan' | 'maps3d' | 'pricing'>(() => {
    if (sanitizedInitial !== 'assembled') return sanitizedInitial;
    return initialSavedRef.current?.viewMode ?? sanitizedInitial;
  });

  useEffect(() => {
    if (!isOpen) return;
    const saved = loadSavedStudioWorkspace();
    if (sanitizedInitial !== 'assembled') {
      setViewMode(sanitizedInitial);
    } else if (saved?.viewMode) {
      setViewMode(saved.viewMode);
    }
    if (saved) {
      controlsStateRef.current.rotationX = saved.camera.rotationX;
      controlsStateRef.current.targetRotationX = saved.camera.rotationX;
      controlsStateRef.current.rotationY = saved.camera.rotationY;
      controlsStateRef.current.targetRotationY = saved.camera.rotationY;
      controlsStateRef.current.zoom = saved.camera.zoom;
      controlsStateRef.current.targetZoom = saved.camera.zoom;
      controlsStateRef.current.panX = saved.camera.panX;
      controlsStateRef.current.targetPanX = saved.camera.panX;
      controlsStateRef.current.panZ = saved.camera.panZ;
      controlsStateRef.current.targetPanZ = saved.camera.panZ;
      controlsStateRef.current.currentLookAtY = saved.camera.lookAtY;
      controlsStateRef.current.targetLookAtY = saved.camera.lookAtY;
      setCameraView(saved.cameraView);
      setSolarTimeMode(saved.solarTimeMode);
      setActiveFloorFilter(saved.activeFloorFilter);
      if (saved.selectedUnitId && saved.selectedUnitId !== selectedUnit.id) {
        const restoredUnit = UNITS_DATA.find((u) => u.id === saved.selectedUnitId);
        if (restoredUnit) onSelectUnitRef.current(restoredUnit);
      }
      setLastSavedLabel(
        new Date(saved.savedAt).toLocaleTimeString('es-VE', {
          hour: '2-digit',
          minute: '2-digit',
        })
      );
      requestRender();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, sanitizedInitial]);
  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [activeFloorFilter, setActiveFloorFilter] = useState<'ALL' | 'PB' | 'P2' | 'P3' | 'MIRADOR'>(
    () => initialSavedRef.current?.activeFloorFilter ?? 'ALL'
  );
  const [cameraView, setCameraView] = useState<'iso' | 'north' | 'south' | 'east' | 'west' | 'top'>(
    () => initialSavedRef.current?.cameraView ?? 'iso'
  );
  const [solarTimeMode, setSolarTimeMode] = useState<SolarTimeMode>(
    () => initialSavedRef.current?.solarTimeMode ?? 'morning'
  );
  const [interactionTool, setInteractionTool] = useState<'orbit' | 'pan'>('orbit');
  const interactionToolRef = useRef<'orbit' | 'pan'>('orbit');
  useEffect(() => {
    interactionToolRef.current = interactionTool;
  }, [interactionTool]);
  const [saveToastVisible, setSaveToastVisible] = useState<boolean>(false);
  const [lastSavedLabel, setLastSavedLabel] = useState<string | null>(() =>
    initialSavedRef.current?.savedAt
      ? new Date(initialSavedRef.current.savedAt).toLocaleTimeString('es-VE', {
          hour: '2-digit',
          minute: '2-digit',
        })
      : null
  );
  const saveTimerRef = useRef<number | null>(null);
  const saveToastTimerRef = useRef<number | null>(null);
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [hoverTooltip, setHoverTooltip] = useState<{
    unit: UnitData;
    x: number;
    y: number;
  } | null>(null);
  const [hasWebGLError, setHasWebGLError] = useState<boolean>(false);
  const [isSceneReady, setIsSceneReady] = useState<boolean>(false);
  const [progressiveStage, setProgressiveStage] = useState<ProgressiveLoadStageInfo>({
    stageIndex: 1,
    totalStages: 5,
    progressPercent: 18,
    stageLabel: 'Inicializando DRACOLoader (WASM) & KTX2Loader',
    technicalDetail: 'Configurando workers WebAssembly y detección de compresión GPU...',
    gpuCompressionFormat: 'KTX2',
    vramReductionPercent: 0,
    isBuildingInteractive: false,
  });
  const [retryKey, setRetryKey] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [planType, setPlanType] = useState<'Social' | 'Privada'>('Social');
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [isAvilaDebug, setIsAvilaDebug] = useState<boolean>(false);
  const isAvilaDebugRef = useRef<boolean>(false);
  useEffect(() => {
    isAvilaDebugRef.current = isAvilaDebug;
  }, [isAvilaDebug]);

  // Voice Navigation State
  const voiceControllerRef = useRef<VoiceNavigationController | null>(null);
  const [isVoiceListening, setIsVoiceListening] = useState<boolean>(false);
  const [isVoiceSupported, setIsVoiceSupported] = useState<boolean>(false);
  const [voiceFeedback, setVoiceFeedback] = useState<VoiceFeedback | null>(null);
  const [lastVoiceCommand, setLastVoiceCommand] = useState<VoiceNavigationCommand | null>(null);

  // Callbacks del padre en refs: App los recrea en cada render y, si fueran dependencias
  // del efecto principal, cada selección de unidad reconstruiría la escena completa.
  const onCloseRef = useRef(onClose);
  const onSelectUnitRef = useRef(onSelectUnit);
  useEffect(() => {
    onCloseRef.current = onClose;
    onSelectUnitRef.current = onSelectUnit;
  }, [onClose, onSelectUnit]);

  // Render bajo demanda: el bucle solo dibuja cuando algo cambió en la escena
  const needsRenderRef = useRef<boolean>(true);
  const requestRender = () => {
    needsRenderRef.current = true;
  };
  const viewModeRef = useRef(viewMode);
  const lastTrackedUnitIdRef = useRef<string>(selectedUnit.id);
  const [studioCameraSnapshot, setStudioCameraSnapshot] = useState<StudioSphericalState | undefined>(
    undefined
  );

  useEffect(() => {
    viewModeRef.current = viewMode;
    if (viewMode === 'maps3d') {
      setStudioCameraSnapshot({
        rotationX: controlsStateRef.current.rotationX,
        rotationY: controlsStateRef.current.rotationY,
        zoom: controlsStateRef.current.zoom,
      });
    }
    requestRender();
    if (isOpen) {
      trackConversionEvent('model_3d_view_mode', { mode: viewMode, unitId: selectedUnit.id });
    }
  }, [viewMode, isOpen, selectedUnit.id]);

  // Hook de configuración geodésica: calcula heading y tilt del mapa base sincronizando los ejes del GLB con el Norte Geográfico
  const maps3dGeodeticConfig = useMaps3DGeodeticConfig({
    cameraView,
    studioRotation: studioCameraSnapshot,
    selectedUnitOrientation: selectedUnit.orientation,
  });

  useEffect(() => {
    if (isOpen && selectedUnit?.id && lastTrackedUnitIdRef.current !== selectedUnit.id) {
      lastTrackedUnitIdRef.current = selectedUnit.id;
      trackConversionEvent('unit_selected', {
        unitId: selectedUnit.id,
        level: selectedUnit.level,
      });
    }
  }, [isOpen, selectedUnit]);
  const hoveredUnitIdRef = useRef<string | null>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Ref to hold states for requestAnimationFrame loop without stale closures
  const isRotatingRef = useRef<boolean>(false);
  useEffect(() => {
    isRotatingRef.current = isRotating;
  }, [isRotating]);

  const solarModeRef = useRef<SolarTimeMode>('morning');
  useEffect(() => {
    solarModeRef.current = solarTimeMode;
  }, [solarTimeMode]);

  // Three.js instances ref
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const pmremGenRef = useRef<THREE.PMREMGenerator | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const materialsRef = useRef<SceneMaterials | null>(null);
  const groundMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const updateLightingModeRef = useRef<((mode: SolarTimeMode, immediate?: boolean) => void) | null>(null);
  const transitionStepRef = useRef<((mode: SolarTimeMode, deltaFactor?: number) => boolean) | null>(null);
  const updateEnvMapRef = useRef<((mode: SolarTimeMode) => void) | null>(null);
  const updateContextSolarModeRef = useRef<((mode: SolarTimeMode, deltaFactor?: number, cameraPosition?: THREE.Vector3) => void) | null>(null);
  const setAvilaDebugModeRef = useRef<((enabled: boolean) => void) | null>(null);
  const getAvilaFurthestDistanceRef = useRef<((cameraPosition: THREE.Vector3) => number) | null>(null);
  const progressivePipelineRef = useRef<Progressive3DPipelineInstance | null>(null);

  // References to 3D elements
  const unitMeshesRef = useRef<UnitMeshRegistry>({});
  const levelGroupsRef = useRef<{ [key: string]: THREE.Group }>({});
  const unitAnchorsRef = useRef<UnitAnchor[]>([]);
  const connectionLinesGroupRef = useRef<THREE.Group | null>(null);
  const buildingRootRef = useRef<THREE.Group | null>(null);
  const altamiraContextGroupRef = useRef<THREE.Group | null>(null);

  // Interaction controls state (calibrado para la huella real de 52.54m × 31.7m × 46.19m apoyada en Y=0)
  const DEFAULT_ZOOM = 108;
  const MAX_ZOOM = 195;
  const MIN_ZOOM = 20;
  const MAX_PAN = 42;
  // Brújula del riel: se actualiza desde el bucle de render, sin re-render de React
  const compassRef = useRef<SVGSVGElement | null>(null);
  const controlsStateRef = useRef({
    isDragging: false,
    dragMode: 'orbit' as 'orbit' | 'pan',
    prevMouseX: 0,
    prevMouseY: 0,
    rotationX: initialSavedRef.current?.camera.rotationX ?? 0.32,
    rotationY: initialSavedRef.current?.camera.rotationY ?? -0.74,
    targetRotationX: initialSavedRef.current?.camera.rotationX ?? 0.2,
    targetRotationY: initialSavedRef.current?.camera.rotationY ?? -0.34,
    zoom: initialSavedRef.current?.camera.zoom ?? 128,
    targetZoom: initialSavedRef.current?.camera.zoom ?? DEFAULT_ZOOM,
    panX: initialSavedRef.current?.camera.panX ?? 0,
    targetPanX: initialSavedRef.current?.camera.panX ?? 0,
    panZ: initialSavedRef.current?.camera.panZ ?? 0,
    targetPanZ: initialSavedRef.current?.camera.panZ ?? 0,
    targetLookAtY: initialSavedRef.current?.camera.lookAtY ?? 14.5,
    currentLookAtY: initialSavedRef.current?.camera.lookAtY ?? 14.5,
    currentExplosion: 0,
    targetExplosion: 0,
    initialPinchDist: 0,
    initialPinchZoom: DEFAULT_ZOOM,
    prevTouchMidX: 0,
    prevTouchMidY: 0,
  });

  // Guardar exactamente el punto actual (cámara, pan, estrato, modo solar y pestaña) en localStorage
  const cameraViewRef = useRef(cameraView);
  const activeFloorFilterRef = useRef(activeFloorFilter);
  const selectedUnitIdRef = useRef(selectedUnit.id);
  useEffect(() => {
    cameraViewRef.current = cameraView;
  }, [cameraView]);
  useEffect(() => {
    activeFloorFilterRef.current = activeFloorFilter;
  }, [activeFloorFilter]);
  useEffect(() => {
    selectedUnitIdRef.current = selectedUnit.id;
  }, [selectedUnit.id]);

  const persistWorkspaceNow = useCallback((showFeedback = false) => {
    if (typeof window === 'undefined') return;
    const ctrl = controlsStateRef.current;
    const modeToSave: SavedStudioWorkspace['viewMode'] =
      viewModeRef.current === 'pricing' ? 'assembled' : viewModeRef.current;
    const nowIso = new Date().toISOString();
    const payload: SavedStudioWorkspace = {
      viewMode: modeToSave,
      cameraView: cameraViewRef.current,
      solarTimeMode: solarModeRef.current,
      activeFloorFilter: activeFloorFilterRef.current,
      selectedUnitId: selectedUnitIdRef.current,
      camera: {
        rotationX: Number(ctrl.targetRotationX.toFixed(4)),
        rotationY: Number(ctrl.targetRotationY.toFixed(4)),
        zoom: Number(ctrl.targetZoom.toFixed(2)),
        panX: Number(ctrl.targetPanX.toFixed(2)),
        panZ: Number(ctrl.targetPanZ.toFixed(2)),
        lookAtY: Number(ctrl.targetLookAtY.toFixed(2)),
      },
      savedAt: nowIso,
    };
    try {
      window.localStorage.setItem(STUDIO_WORKSPACE_STORAGE_KEY, JSON.stringify(payload));
      setLastSavedLabel(
        new Date(nowIso).toLocaleTimeString('es-VE', {
          hour: '2-digit',
          minute: '2-digit',
        })
      );
      if (showFeedback) {
        setSaveToastVisible(true);
        if (saveToastTimerRef.current) window.clearTimeout(saveToastTimerRef.current);
        saveToastTimerRef.current = window.setTimeout(() => setSaveToastVisible(false), 2200);
      }
    } catch {
      // Ignorar entornos con almacenamiento bloqueado
    }
  }, []);

  const scheduleWorkspaceSave = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      persistWorkspaceNow(false);
    }, 420);
  }, [persistWorkspaceNow]);

  // Guardar automáticamente al cambiar pestaña, vista, iluminación, estrato o al cerrar la página
  useEffect(() => {
    if (!isOpen) return;
    scheduleWorkspaceSave();
  }, [isOpen, viewMode, cameraView, solarTimeMode, activeFloorFilter, selectedUnit.id, scheduleWorkspaceSave]);

  useEffect(() => {
    if (!isOpen) return;
    const handleBeforeUnload = () => persistWorkspaceNow(false);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (saveToastTimerRef.current) window.clearTimeout(saveToastTimerRef.current);
      persistWorkspaceNow(false);
    };
  }, [isOpen, persistWorkspaceNow]);

  // Decoupled mouse coordinates ref for high-framerate raycasting in RAF
  const mouseCoordsRef = useRef<{ clientX: number; clientY: number; dirty: boolean }>({
    clientX: 0,
    clientY: 0,
    dirty: false,
  });

  // Sync explosion target when viewMode changes
  useEffect(() => {
    if (viewMode === 'exploded') {
      controlsStateRef.current.targetExplosion = 1.0;
    } else {
      controlsStateRef.current.targetExplosion = 0.0;
    }
  }, [viewMode]);

  // Sync Lighting Mode & Environment Reflections (Morning / Golden Hour / Night)
  useEffect(() => {
    if (updateLightingModeRef.current) {
      updateLightingModeRef.current(solarTimeMode);
    }
    if (updateEnvMapRef.current) {
      updateEnvMapRef.current(solarTimeMode);
    }
    if (sceneRef.current) {
      if (solarTimeMode === 'morning') {
        const bgCol = new THREE.Color('#9AC2E6');
        sceneRef.current.background = bgCol;
        sceneRef.current.fog = new THREE.FogExp2(bgCol.getHex(), 0.0011);
      } else if (solarTimeMode === 'golden') {
        const bgCol = new THREE.Color('#342117');
        sceneRef.current.background = bgCol;
        sceneRef.current.fog = new THREE.FogExp2(bgCol.getHex(), 0.0022);
      } else {
        const bgCol = new THREE.Color('#0B0E16');
        sceneRef.current.background = bgCol;
        sceneRef.current.fog = new THREE.FogExp2(bgCol.getHex(), 0.0026);
      }
    }
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
    requestRender();
  }, [solarTimeMode]);

  // Filter Floor Visibility and Highlight Selected Unit
  useEffect(() => {
    const groups = levelGroupsRef.current;
    if (!groups) return;

    // Floor visibility filter
    if (groups.sotano) groups.sotano.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'PB';
    if (groups.pb) groups.pb.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'PB';
    if (groups.p2) groups.p2.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'P2';
    if (groups.p3) groups.p3.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'P3';
    if (groups.mirador) groups.mirador.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'MIRADOR';
    if (groups.pergola) groups.pergola.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'MIRADOR';

    // Unit highlighting & transparency management
    if (unitMeshesRef.current) {
      (Object.entries(unitMeshesRef.current) as [string, THREE.Mesh[]][]).forEach(([unitId, meshes]) => {
        const isSelected = unitId === selectedUnit.id;
        const isHovered = unitId === hoveredUnitId;

        meshes.forEach((mesh) => {
          // CRITICAL: El modelo arquitectónico real GLB posee materiales PBR fotorrealistas
          // (concreto visto obra limpia, teca noble, piedra laja negra, terracota, perfiles obsidiana).
          // NUNCA sobreescribir sus colores con blanco ni alterar su paleta arquitectónica institucional.
          if (mesh.userData.isRealModel) {
            return;
          }

          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (!mat) return;

          if (mesh.userData.origColor === undefined && mat.color) {
            mesh.userData.origColor = mat.color.getHex();
          }

          if (isSelected) {
            if (mesh.userData.origColor !== undefined) {
              mat.color.setHex(mesh.userData.origColor);
            }
            mat.emissive.setHex(0xC9A86A); // Warm gold architectural glow
            mat.emissiveIntensity = solarTimeMode === 'night' ? 0.75 : 0.45;
          } else if (isHovered) {
            if (mesh.userData.origColor !== undefined) {
              mat.color.setHex(mesh.userData.origColor);
            }
            mat.emissive.setHex(0x8C7452);
            mat.emissiveIntensity = 0.25;
          } else {
            if (mesh.userData.origColor !== undefined) {
              mat.color.setHex(mesh.userData.origColor);
            }
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        });
      });
    }

    // Ocultar o mostrar niveles cambia las sombras proyectadas
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
    requestRender();
  }, [selectedUnit, hoveredUnitId, activeFloorFilter, solarTimeMode, isSceneReady]);

  // Smooth cinematic camera focus transition to selected unit
  const focusCameraOnUnit = (unit: UnitData) => {
    setIsRotating(false);
    if (unit.orientation === 'Norte') {
      controlsStateRef.current.targetRotationY = -0.28;
    } else {
      controlsStateRef.current.targetRotationY = 0.28;
    }

    if (unit.typology === 'Jardín') {
      controlsStateRef.current.targetRotationX = 0.2;
      controlsStateRef.current.targetZoom = 52;
      controlsStateRef.current.targetLookAtY = 4.5;
    } else if (unit.level === 'P2') {
      controlsStateRef.current.targetRotationX = 0.15;
      controlsStateRef.current.targetZoom = 50;
      controlsStateRef.current.targetLookAtY = 9.6;
    } else if (unit.level === 'P3') {
      controlsStateRef.current.targetRotationX = 0.15;
      controlsStateRef.current.targetZoom = 50;
      controlsStateRef.current.targetLookAtY = 13.8;
    } else if (unit.typology === 'Mirador') {
      controlsStateRef.current.targetRotationX = 0.22;
      controlsStateRef.current.targetZoom = 54;
      controlsStateRef.current.targetLookAtY = 19.2;
    }
  };

  // Main Three.js Scene Setup & Render Engine
  useEffect(() => {
    if (!isOpen || !mountRef.current) return;

    setIsSceneReady(false);
    const container = mountRef.current;
    const width = Math.max(1, container.clientWidth || window.innerWidth || 800);
    const height = Math.max(1, container.clientHeight || window.innerHeight || 500);

    let renderer: THREE.WebGLRenderer | null = null;
    let scene: THREE.Scene | null = null;
    let camera: THREE.PerspectiveCamera | null = null;

    // 1. SCENE
    scene = new THREE.Scene();
    const initialBgHex =
      solarModeRef.current === 'morning'
        ? '#9AC2E6'
        : solarModeRef.current === 'golden'
        ? '#342117'
        : '#0B0E16';
    const initialBgCol = new THREE.Color(initialBgHex);
    scene.background = initialBgCol;
    scene.fog = new THREE.FogExp2(
      initialBgCol.getHex(),
      solarModeRef.current === 'morning' ? 0.0011 : solarModeRef.current === 'golden' ? 0.0022 : 0.0026
    );
    sceneRef.current = scene;

    // 2. CAMERA (Calibrated wide architectural FOV with extended frustum depth for El Ávila)
    camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 5000);
    camera.position.set(0, 20, DEFAULT_ZOOM);
    cameraRef.current = camera;

    // 3. RENDERER (Safely initialize with Hardware MSAA & Software WebGL Detection)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') || probe.getContext('webgl');
        if (!gl) return true;
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const rendererInfo = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|Software|Basic Render Driver/i.test(rendererInfo);
      } catch {
        return true;
      }
    })();

    const isDesktopDevice =
      typeof window !== 'undefined' &&
      !('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
      window.innerWidth >= 768;
    const optimalPixelRatio = isSoftwareGl
      ? 1.0
      : isDesktopDevice
      ? Math.min(window.devicePixelRatio || 1, 1.35)
      : Math.min(window.devicePixelRatio || 1, 1.0);

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl, // Disable MSAA on software/fallback rasterizers to avoid stalls
        alpha: true,
        powerPreference: isDesktopDevice ? 'high-performance' : 'default',
        precision: isSoftwareGl ? 'mediump' : 'highp',
        stencil: false,
        depth: true,
        failIfMajorPerformanceCaveat: false,
      });
      renderer.debug.checkShaderErrors = false; // Suppresses non-fatal ANGLE/DirectX HLSL compiler warning logs and prevents synchronous GPU pipeline stalls
      renderer.setSize(width, height);
      renderer.setPixelRatio(optimalPixelRatio);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = !isSoftwareGl;
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = EXPOSURE_BY_SOLAR_MODE.morning;
      // La refracción del vidrio ya es difusa: el pase de transmisión (que redibuja toda la escena)
      // a media resolución cuesta un cuarto de los píxeles sin diferencia visible.
      renderer.transmissionResolutionScale = 0.5;
      rendererRef.current = renderer;
      // Diagnóstico de rendimiento (solo desarrollo): permite medir llamadas y costo por capa
      if (import.meta.env.DEV) {
        (window as unknown as { __caroniStudio?: unknown }).__caroniStudio = { renderer, scene, camera };
      }

      while (container.firstChild) {
        container.removeChild(container.firstChild);
      }
      container.appendChild(renderer.domElement);
      setHasWebGLError(false);
    } catch (e) {
      console.warn('WebGLRenderer context creation failed, using vector fallback:', e);
      captureHandledException(e, {
        boundary: 'Architectural3DModal.WebGLRenderer',
        tags: { fallback: 'vector' },
      });
      setHasWebGLError(true);
      setIsSceneReady(true);
      return;
    }

    // Calidad en reposo (oclusión ambiental GTAO): sólo escritorio con GPU real; ?hq la fuerza para QA.
    // Se carga bajo demanda para no pesar en la apertura del modal.
    let hq: HqRenderer | null = null;
    let hqTornDown = false;
    const wantsHq =
      (!isSoftwareGl && isDesktopDevice) || new URLSearchParams(window.location.search).has('hq');
    if (wantsHq && scene && camera) {
      const hqRenderer = renderer;
      const hqScene = scene;
      const hqCamera = camera;
      import('./3d/hqRender')
        .then(({ createHqRenderer }) => {
          if (hqTornDown) return;
          hq = createHqRenderer(hqRenderer, hqScene, hqCamera, width, height);
          if (import.meta.env.DEV) console.info('[Estudio 3D] render de calidad en reposo (GTAO) activo');
          needsRenderRef.current = true;
        })
        .catch((err) => console.warn('Render de calidad no disponible:', err));
    }

    // 4. ENVIRONMENT MAP & IBL GENERATOR (Lazy on-demand PMREM caching so initial open only compiles active mode)
    const pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader();
    pmremGenRef.current = pmremGen;

    const envMapCache = new Map<SolarTimeMode, THREE.Texture>();
    const getOrCreateEnvMap = (mode: SolarTimeMode): THREE.Texture | null => {
      const existing = envMapCache.get(mode);
      if (existing) return existing;
      try {
        const envTex = createArchitecturalEnvironmentMap(mode);
        const renderTarget = pmremGen.fromEquirectangular(envTex);
        envMapCache.set(mode, renderTarget.texture);
        envTex.dispose();
        return renderTarget.texture;
      } catch (err) {
        console.warn('Failed to generate env map for mode:', mode, err);
        return null;
      }
    };

    const updateEnvMap = (mode: SolarTimeMode) => {
      if (!scene) return;
      const cached = getOrCreateEnvMap(mode);
      if (cached) {
        scene.environment = cached;
        scene.environmentIntensity = mode === 'morning' ? 0.95 : mode === 'golden' ? 1.05 : 0.55;
      }
    };
    updateEnvMapRef.current = updateEnvMap;
    updateEnvMap(solarModeRef.current);

    let contextRecoveryTimer: number | null = null;

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      captureTelemetryMessage('WebGL context lost in Architectural3DModal', 'warning', {
        isMobile: !isDesktopDevice,
      });
      setHasWebGLError(true);
      if (typeof window !== 'undefined') {
        if (contextRecoveryTimer) window.clearTimeout(contextRecoveryTimer);
        contextRecoveryTimer = window.setTimeout(() => {
          setHasWebGLError(false);
          setRetryKey((k) => k + 1);
        }, 1200);
      }
    };

    const handleContextRestored = () => {
      if (contextRecoveryTimer && typeof window !== 'undefined') {
        window.clearTimeout(contextRecoveryTimer);
      }
      setHasWebGLError(false);
      setRetryKey((k) => k + 1);
    };

    if (renderer && renderer.domElement) {
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored, false);
    }

    // 5. PROGRESSIVE DRACO + KTX2 ASSET PIPELINE (Non-blocking multi-stage loader for mobile & desktop)
    const isMobileDevice = !isDesktopDevice;
    const rawMaxAnisotropy = renderer ? renderer.capabilities.getMaxAnisotropy() : 16;
    const maxAnisotropy = isMobileDevice ? Math.min(rawMaxAnisotropy, 4) : rawMaxAnisotropy;

    const assetPipeline = createProgressive3DAssetPipeline(renderer, {
      isMobileDevice,
      maxAnisotropy,
    });
    progressivePipelineRef.current = assetPipeline;

    setProgressiveStage({
      stageIndex: 1,
      totalStages: 5,
      progressPercent: 20,
      stageLabel: 'DRACOLoader (WASM) · KTX2Loader Activos',
      technicalDetail: `Formato GPU detectado: ${assetPipeline.gpuCompressionFormat}`,
      gpuCompressionFormat: assetPipeline.gpuCompressionFormat,
      vramReductionPercent: isMobileDevice ? 68 : 42,
      isBuildingInteractive: false,
    });

    // Raycasting setup (populated progressively as building meshes mount)
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const allSelectableMeshes: THREE.Mesh[] = [];

    let isDisposed = false;
    let isProgressiveLoadComplete = false;
    let warmupFrameId: number | null = null;

    const runProgressiveLoad = async () => {
      // Ceder un turno al navegador para que el modal pinte su contenedor a 60fps sin bloqueo inicial
      await yieldToMainThread();
      if (isDisposed || !scene || !camera || !renderer) return;

      // ETAPA 2 (25% -> 68%): Descarga en caché/streaming y montaje directo del modelo GLB real
      setProgressiveStage((prev) => ({
        ...prev,
        stageIndex: 2,
        progressPercent: 28,
        stageLabel: 'Cargando Volumetría Maestra (GLB)',
        technicalDetail: 'Descargando geometría arquitectónica y calibrando 10 materiales PBR...',
      }));

      const {
        buildingRoot,
        unitMeshesMap,
        levelGroups,
        unitAnchors,
        lightsGroup,
        updateLightingMode,
        transitionStep,
        isRealGLBModel,
        fallbackMaterials,
      } = await loadArchitecturalBuilding(assetPipeline, {
        isLowPower: isSoftwareGl || isMobileDevice,
        maxAnisotropy,
        onProgress: (ratio) => {
          if (isDisposed) return;
          const pct = Math.min(68, 28 + Math.round(ratio * 40));
          setProgressiveStage((prev) => ({
            ...prev,
            progressPercent: pct,
            technicalDetail: `Descargando modelo maestro 3D: ${Math.round(ratio * 100)}%`,
          }));
        },
      });

      if (isDisposed || !scene || !camera || !renderer) return;
      materialsRef.current = fallbackMaterials ?? null;

      buildingRoot.renderOrder = 10;
      buildingRoot.traverse((child) => {
        if ((child as THREE.Mesh).isMesh || (child as THREE.Line).isLine) {
          if (
            child instanceof THREE.Mesh &&
            child.material &&
            (child.material as THREE.Material).transparent
          ) {
            child.renderOrder = Math.max(child.renderOrder || 0, 12);
          } else {
            child.renderOrder = Math.max(child.renderOrder || 0, 10);
          }
        }
      });

      scene.add(buildingRoot);
      scene.add(lightsGroup);
      buildingRootRef.current = buildingRoot;
      unitMeshesRef.current = unitMeshesMap;
      levelGroupsRef.current = levelGroups;
      unitAnchorsRef.current = unitAnchors;
      updateLightingModeRef.current = updateLightingMode;
      transitionStepRef.current = transitionStep;

      allSelectableMeshes.length = 0;
      Object.values(unitMeshesMap).forEach((meshes) => allSelectableMeshes.push(...meshes));

      updateLightingMode(solarModeRef.current, true);

      // Líneas guía de despiece estructural
      const connLinesGroup = new THREE.Group();
      const lineCoords = [
        [-11.0, -8.0],
        [11.0, -8.0],
        [-11.0, 8.0],
        [11.0, 8.0],
      ];
      lineCoords.forEach(([x, z]) => {
        const linePoints = [new THREE.Vector3(x, -4.0, z), new THREE.Vector3(x, 26.5, z)];
        const lineGeo = new THREE.BufferGeometry().setFromPoints(linePoints);
        const dottedLineMat = new THREE.LineDashedMaterial({
          color: 0x8c7452,
          dashSize: 0.6,
          gapSize: 0.4,
          transparent: true,
          opacity: 0.6,
        });
        const axisLine = new THREE.Line(lineGeo, dottedLineMat);
        axisLine.computeLineDistances();
        connLinesGroup.add(axisLine);
      });
      connLinesGroup.visible = false;
      scene.add(connLinesGroup);
      connectionLinesGroupRef.current = connLinesGroup;

      // Habilitar interacción inmediata con el edificio mientras el entorno de El Ávila termina de montarse
      needsRenderRef.current = true;
      setIsSceneReady(true);

      await yieldToMainThread();
      if (isDisposed || !scene || !camera || !renderer) return;

      // ETAPA 3 (75%): Carga progresiva en segundo plano del mapa urbano de Altamira y cordillera de El Ávila
      setProgressiveStage((prev) => ({
        ...prev,
        stageIndex: 3,
        progressPercent: 76,
        stageLabel: 'Cargando Topografía de El Ávila y Contexto Urbano',
        technicalDetail: 'Integrando malla topográfica y contexto de Altamira sin bloqueo...',
        isBuildingInteractive: true,
      }));

      const {
        rootGroup: altamiraContextGroup,
        updateContextSolarMode,
        setAvilaDebugMode,
        getAvilaFurthestPointDistance,
      } = createAltamiraModelContext();
      scene.add(altamiraContextGroup);
      altamiraContextGroupRef.current = altamiraContextGroup;
      updateContextSolarModeRef.current = updateContextSolarMode;
      setAvilaDebugModeRef.current = setAvilaDebugMode;
      getAvilaFurthestDistanceRef.current = getAvilaFurthestPointDistance;

      const initialMaxDist = getAvilaFurthestPointDistance(camera.position);
      camera.far = initialMaxDist * 1.5;
      camera.updateProjectionMatrix();

      updateContextSolarMode(solarModeRef.current, 1.0, camera.position);
      if (isAvilaDebugRef.current) {
        setAvilaDebugMode(true);
      }
      needsRenderRef.current = true;

      await yieldToMainThread();
      if (isDisposed || !scene || !camera || !renderer) return;

      // ETAPA 4: Solo ejecutar compresión KTX2 sobre texturas procedurales cuando se usa el fallback procedural.
      // Cuando el modelo maestro GLB real está activo, los 10 materiales PBR ya están optimizados y agrupados.
      let ktx2Summary = '10 materiales PBR compartidos · Geometría GLB optimizada';
      if (!isRealGLBModel && fallbackMaterials) {
        setProgressiveStage((prev) => ({
          ...prev,
          stageIndex: 4,
          progressPercent: 86,
          stageLabel: `Comprimiendo Texturas (${assetPipeline.gpuCompressionFormat})`,
          technicalDetail: 'Transcodificando texturas PBR en lotes no bloqueantes...',
          isBuildingInteractive: true,
        }));

        const ktx2Result = await assetPipeline.transcodeMaterialsToKTX2(
          fallbackMaterials,
          (completed, total) => {
            if (isDisposed) return;
            const pct = Math.min(96, 82 + Math.round((completed / Math.max(1, total)) * 14));
            setProgressiveStage((prev) => ({
              ...prev,
              progressPercent: pct,
              technicalDetail: `Texturas KTX2 optimizadas: ${completed}/${total} (-${prev.vramReductionPercent}% VRAM)`,
            }));
          }
        );
        ktx2Summary = `${ktx2Result.transcodedCount} texturas KTX2 · -${ktx2Result.vramReductionPercent}% VRAM`;
      }

      if (isDisposed || !scene || !camera || !renderer) return;
      needsRenderRef.current = true;

      // ETAPA 5 (100%): Pre-compilación final de shaders en GPU
      if (typeof window !== 'undefined') {
        warmupFrameId = window.requestAnimationFrame(() => {
          if (isDisposed) return;
          try {
            if (renderer && scene && camera && !isSoftwareGl) {
              renderer.compile(scene, camera);
            }
          } catch {
            // Ignore fallback
          }
          if (renderer) {
            renderer.shadowMap.needsUpdate = true;
          }
          isProgressiveLoadComplete = true;
          needsRenderRef.current = true;
          setProgressiveStage((prev) => ({
            ...prev,
            stageIndex: 5,
            progressPercent: 100,
            stageLabel: isRealGLBModel
              ? 'Maqueta 3D Maestra Lista (GLB + PBR)'
              : 'Maqueta 3D Optimizada (DRACO + KTX2)',
            technicalDetail: ktx2Summary,
            isBuildingInteractive: true,
          }));
        });
      } else {
        isProgressiveLoadComplete = true;
      }
    };

    void runProgressiveLoad();

    const getRaycastResult = (clientX: number, clientY: number) => {
      if (
        !mountRef.current ||
        !camera ||
        !buildingRootRef.current ||
        allSelectableMeshes.length === 0
      ) {
        return null;
      }
      const rect = mountRef.current.getBoundingClientRect();
      mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouse, camera);
      const intersects = raycaster.intersectObjects(allSelectableMeshes, false);
      if (intersects.length > 0) {
        const firstHit = intersects[0];
        const hitMesh = firstHit.object as THREE.Mesh;
        const uId = (hitMesh as unknown as { userData?: { unitId?: string } }).userData?.unitId || null;
        return { unitId: uId, point: firstHit.point };
      }
      return null;
    };

    const getRaycastHit = (clientX: number, clientY: number) => {
      const res = getRaycastResult(clientX, clientY);
      return res ? res.unitId : null;
    };

    // Desplaza el pivote de cámara (panXZ) relativo al ángulo de visión actual para inspeccionar el plano 3D
    const applyScreenPan = (deltaX: number, deltaY: number) => {
      const ctrl = controlsStateRef.current;
      const panScale = Math.max(0.035, ctrl.zoom * 0.00145);
      const yaw = ctrl.rotationY;
      // Vector derecha de cámara en XZ: (cos(yaw), -sin(yaw)); adelante en XZ: (-sin(yaw), -cos(yaw))
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const forwardX = -Math.sin(yaw);
      const forwardZ = -Math.cos(yaw);

      const moveRight = -deltaX * panScale;
      const moveForward = deltaY * panScale;

      ctrl.targetPanX = Math.max(
        -MAX_PAN,
        Math.min(MAX_PAN, ctrl.targetPanX + rightX * moveRight + forwardX * moveForward)
      );
      ctrl.targetPanZ = Math.max(
        -MAX_PAN,
        Math.min(MAX_PAN, ctrl.targetPanZ + rightZ * moveRight + forwardZ * moveForward)
      );
      requestRender();
    };

    // EVENT HANDLERS
    let clickStartX = 0;
    let clickStartY = 0;

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button') || (e.target as HTMLElement)?.closest('.hotspot-badge')) return;
      const shouldPan =
        e.button === 2 ||
        e.button === 1 ||
        e.shiftKey ||
        interactionToolRef.current === 'pan';

      controlsStateRef.current.isDragging = true;
      controlsStateRef.current.dragMode = shouldPan ? 'pan' : 'orbit';
      controlsStateRef.current.prevMouseX = e.clientX;
      controlsStateRef.current.prevMouseY = e.clientY;
      clickStartX = e.clientX;
      clickStartY = e.clientY;
      setIsRotating(false);
      if (mountRef.current) {
        mountRef.current.style.cursor = shouldPan ? 'move' : 'grabbing';
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (controlsStateRef.current.isDragging) {
        const deltaX = e.clientX - controlsStateRef.current.prevMouseX;
        const deltaY = e.clientY - controlsStateRef.current.prevMouseY;

        if (controlsStateRef.current.dragMode === 'pan') {
          applyScreenPan(deltaX, deltaY);
        } else {
          controlsStateRef.current.targetRotationY -= deltaX * 0.0065;
          controlsStateRef.current.targetRotationX = Math.max(
            -0.08,
            Math.min(1.54, controlsStateRef.current.targetRotationX + deltaY * 0.0065)
          );
          requestRender();
        }

        controlsStateRef.current.prevMouseX = e.clientX;
        controlsStateRef.current.prevMouseY = e.clientY;
      } else {
        // High-performance decoupled coordinates update for RAF loop
        mouseCoordsRef.current.clientX = e.clientX;
        mouseCoordsRef.current.clientY = e.clientY;
        mouseCoordsRef.current.dirty = true;
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      const wasDragging = controlsStateRef.current.isDragging;
      controlsStateRef.current.isDragging = false;
      if (mountRef.current) {
        mountRef.current.style.cursor =
          interactionToolRef.current === 'pan'
            ? 'move'
            : hoveredUnitIdRef.current
            ? 'pointer'
            : 'grab';
      }
      if (!wasDragging) return;
      const dist = Math.hypot(e.clientX - clickStartX, e.clientY - clickStartY);
      if (dist < 5 && e.button === 0) {
        const hitUnitId = getRaycastHit(e.clientX, e.clientY);
        if (hitUnitId) {
          const found = UNITS_DATA.find((u) => u.id === hitUnitId);
          if (found) {
            onSelectUnitRef.current(found);
            focusCameraOnUnit(found);
          }
        }
      } else {
        scheduleWorkspaceSave();
      }
    };

    // Doble clic sobre cualquier parte del edificio enfoca suavemente el pivote en ese punto
    const onDoubleClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button') || (e.target as HTMLElement)?.closest('.hotspot-badge')) return;
      const hit = getRaycastResult(e.clientX, e.clientY);
      if (!hit) return;
      setIsRotating(false);
      controlsStateRef.current.targetPanX = Math.max(-MAX_PAN, Math.min(MAX_PAN, hit.point.x));
      controlsStateRef.current.targetPanZ = Math.max(-MAX_PAN, Math.min(MAX_PAN, hit.point.z));
      controlsStateRef.current.targetLookAtY = Math.max(0, Math.min(32, hit.point.y));
      controlsStateRef.current.targetZoom = Math.max(
        MIN_ZOOM,
        Math.min(controlsStateRef.current.targetZoom, 58)
      );
      requestRender();
      scheduleWorkspaceSave();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const zoomStep = e.deltaY * (controlsStateRef.current.targetZoom * 0.00075 + 0.015);
      controlsStateRef.current.targetZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, controlsStateRef.current.targetZoom + zoomStep)
      );
      requestRender();
      scheduleWorkspaceSave();
    };

    container.addEventListener('contextmenu', onContextMenu);
    container.addEventListener('mousedown', onMouseDown);
    container.addEventListener('dblclick', onDoubleClick);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    container.addEventListener('wheel', onWheel, { passive: false });

    // Touch support with Pinch-to-Zoom + Two-Finger Pan
    const getTouchDistance = (t1: Touch, t2: Touch) => {
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    };

    const onTouchStart = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest('button') || (e.target as HTMLElement)?.closest('.hotspot-badge')) return;
      if (e.touches.length === 1) {
        controlsStateRef.current.isDragging = true;
        controlsStateRef.current.dragMode = interactionToolRef.current === 'pan' ? 'pan' : 'orbit';
        controlsStateRef.current.prevMouseX = e.touches[0].clientX;
        controlsStateRef.current.prevMouseY = e.touches[0].clientY;
        setIsRotating(false);
      } else if (e.touches.length === 2) {
        controlsStateRef.current.isDragging = false;
        controlsStateRef.current.initialPinchDist = getTouchDistance(e.touches[0], e.touches[1]);
        controlsStateRef.current.initialPinchZoom = controlsStateRef.current.targetZoom;
        controlsStateRef.current.prevTouchMidX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
        controlsStateRef.current.prevTouchMidY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1 && controlsStateRef.current.isDragging) {
        const deltaX = e.touches[0].clientX - controlsStateRef.current.prevMouseX;
        const deltaY = e.touches[0].clientY - controlsStateRef.current.prevMouseY;

        if (controlsStateRef.current.dragMode === 'pan') {
          applyScreenPan(deltaX, deltaY);
        } else {
          controlsStateRef.current.targetRotationY -= deltaX * 0.0068;
          controlsStateRef.current.targetRotationX = Math.max(
            -0.08,
            Math.min(1.54, controlsStateRef.current.targetRotationX + deltaY * 0.0068)
          );
          requestRender();
        }

        controlsStateRef.current.prevMouseX = e.touches[0].clientX;
        controlsStateRef.current.prevMouseY = e.touches[0].clientY;
      } else if (e.touches.length === 2 && controlsStateRef.current.initialPinchDist > 0) {
        const currentDist = getTouchDistance(e.touches[0], e.touches[1]);
        const factor = controlsStateRef.current.initialPinchDist / Math.max(currentDist, 10);
        const newZoom = controlsStateRef.current.initialPinchZoom * factor;
        controlsStateRef.current.targetZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, newZoom));

        const midX = (e.touches[0].clientX + e.touches[1].clientX) * 0.5;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) * 0.5;
        applyScreenPan(
          midX - controlsStateRef.current.prevTouchMidX,
          midY - controlsStateRef.current.prevTouchMidY
        );
        controlsStateRef.current.prevTouchMidX = midX;
        controlsStateRef.current.prevTouchMidY = midY;
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length === 0) {
        controlsStateRef.current.isDragging = false;
        controlsStateRef.current.initialPinchDist = 0;
        scheduleWorkspaceSave();
      } else if (e.touches.length === 1) {
        controlsStateRef.current.isDragging = true;
        controlsStateRef.current.dragMode = interactionToolRef.current === 'pan' ? 'pan' : 'orbit';
        controlsStateRef.current.prevMouseX = e.touches[0].clientX;
        controlsStateRef.current.prevMouseY = e.touches[0].clientY;
        controlsStateRef.current.initialPinchDist = 0;
      }
    };

    container.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);

    // Resize with strict zero-division protection & ResizeObserver for Framer Motion container settling
    const handleResize = () => {
      if (!mountRef.current || !renderer || !camera) return;
      const w = Math.max(1, mountRef.current.clientWidth);
      const h = Math.max(1, mountRef.current.clientHeight);
      const currentIsDesktop =
        typeof window !== 'undefined' &&
        !('ontouchstart' in window || navigator.maxTouchPoints > 0) &&
        window.innerWidth >= 768;
      const currentPixelRatio = isSoftwareGl
        ? 1.0
        : currentIsDesktop
        ? Math.min(window.devicePixelRatio || 1, 1.35)
        : Math.min(window.devicePixelRatio || 1, 1.0);

      camera.aspect = w / h;
      if (getAvilaFurthestDistanceRef.current) {
        const maxDist = getAvilaFurthestDistanceRef.current(camera.position);
        camera.far = maxDist * 1.5;
      }
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(currentPixelRatio);
      hq?.setSize(w, h);
      needsRenderRef.current = true;
    };
    window.addEventListener('resize', handleResize);
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        handleResize();
      });
      resizeObserver.observe(container);
    }

    // ANIMATION LOOP & GRACEFUL DEGRADATION WITH RECOVERY
    let lastTime = performance.now();
    let lowFpsFrames = 0;
    let highFpsFrames = 0;
    let isDegraded = false;

    // Render bajo demanda: tras cada cambio se dibujan unos frames más para que las
    // interpolaciones suaves (luz, materiales, exposición) terminen de asentarse.
    const SETTLE_FRAMES = 24;
    // El faro del Humboldt parpadea en atardecer y noche: en reposo se dibuja a ~15 fps.
    const IDLE_ANIMATED_INTERVAL_MS = 66;
    let settleFrames = SETTLE_FRAMES;
    let lastRenderTime = 0;
    let renderedPrevFrame = false;

    const animate = () => {
      animationFrameRef.current = requestAnimationFrame(animate);

      // En planta 2D o Google Maps 3D el canvas Three.js está oculto: no gastar GPU
      if (viewModeRef.current === 'floorplan' || viewModeRef.current === 'maps3d') {
        renderedPrevFrame = false;
        return;
      }

      // FPS Monitor for Thermal Throttling & Graceful Degradation
      // Solo mide una vez completada la carga progresiva inicial y descarta pausas de inactividad (>250ms).
      const currentTime = performance.now();
      const deltaTime = currentTime - lastTime;
      lastTime = currentTime;
      const measureFps = renderedPrevFrame && isProgressiveLoadComplete && deltaTime <= 250;

      if (!measureFps) {
        // sin muestra válida (en reposo o durante la carga progresiva inicial)
      } else if (!isDegraded) {
        if (deltaTime > 85) {
          lowFpsFrames++;
        } else {
          lowFpsFrames = Math.max(0, lowFpsFrames - 1);
        }

        // Si se mantienen <12 FPS durante ~120 frames reales consecutivos, ajusta pixelRatio sin apagar sombras
        if (lowFpsFrames > 120) {
          isDegraded = true;
          highFpsFrames = 0;
          if (renderer) {
            renderer.setPixelRatio(1);
          }
        }
      } else {
        if (deltaTime < 33) {
          highFpsFrames++;
        } else {
          highFpsFrames = Math.max(0, highFpsFrames - 2);
        }

        if (highFpsFrames > 300) {
          isDegraded = false;
          lowFpsFrames = 0;
          highFpsFrames = 0;
          if (renderer) {
            renderer.setPixelRatio(optimalPixelRatio);
          }
        }
      }

      if (isRotatingRef.current) {
        controlsStateRef.current.targetRotationY += 0.0035;
      }

      // Continuous smooth interpolation for glass materials, HDRI environment reflections, and solar trajectory
      const isLightingTransitioning = transitionStepRef.current
        ? transitionStepRef.current(solarModeRef.current, 0.08)
        : false;

      if (updateContextSolarModeRef.current) {
        updateContextSolarModeRef.current(solarModeRef.current, 0.08, camera.position);
      }

      let isExposureTransitioning = false;
      if (renderer) {
        const targetExposure = EXPOSURE_BY_SOLAR_MODE[solarModeRef.current];
        const exposureDelta = targetExposure - renderer.toneMappingExposure;
        renderer.toneMappingExposure += exposureDelta * 0.08;
        isExposureTransitioning = Math.abs(exposureDelta) > 0.002;
      }

      // Movimiento de escena (rotación, pan XZ, altura pivote, zoom o despiece vertical)
      const isSceneMoving =
        controlsStateRef.current.isDragging ||
        isRotatingRef.current ||
        Math.abs(controlsStateRef.current.targetRotationX - controlsStateRef.current.rotationX) > 0.0005 ||
        Math.abs(controlsStateRef.current.targetRotationY - controlsStateRef.current.rotationY) > 0.0005 ||
        Math.abs(controlsStateRef.current.targetZoom - controlsStateRef.current.zoom) > 0.005 ||
        Math.abs(controlsStateRef.current.targetPanX - controlsStateRef.current.panX) > 0.005 ||
        Math.abs(controlsStateRef.current.targetPanZ - controlsStateRef.current.panZ) > 0.005 ||
        Math.abs(controlsStateRef.current.targetLookAtY - controlsStateRef.current.currentLookAtY) > 0.005 ||
        Math.abs(controlsStateRef.current.targetExplosion - controlsStateRef.current.currentExplosion) > 0.001;

      // El mapa de sombras solo depende del sol y de la geometría, no de la cámara:
      // se recalcula al mover niveles (despiece) o al cambiar la trayectoria solar.
      const isExploding =
        Math.abs(controlsStateRef.current.targetExplosion - controlsStateRef.current.currentExplosion) > 0.001;
      if (renderer && renderer.shadowMap.enabled) {
        if (isExploding || isLightingTransitioning) {
          renderer.shadowMap.needsUpdate = true;
        }
      }

      // Amortiguación exponencial independiente del framerate (suave a 60Hz y 120Hz)
      const dtSec = Math.min(0.05, Math.max(0.001, deltaTime / 1000));
      controlsStateRef.current.rotationX = THREE.MathUtils.damp(
        controlsStateRef.current.rotationX,
        controlsStateRef.current.targetRotationX,
        7.5,
        dtSec
      );
      controlsStateRef.current.rotationY = THREE.MathUtils.damp(
        controlsStateRef.current.rotationY,
        controlsStateRef.current.targetRotationY,
        7.5,
        dtSec
      );
      controlsStateRef.current.zoom = THREE.MathUtils.damp(
        controlsStateRef.current.zoom,
        controlsStateRef.current.targetZoom,
        8.0,
        dtSec
      );
      controlsStateRef.current.panX = THREE.MathUtils.damp(
        controlsStateRef.current.panX,
        controlsStateRef.current.targetPanX,
        8.5,
        dtSec
      );
      controlsStateRef.current.panZ = THREE.MathUtils.damp(
        controlsStateRef.current.panZ,
        controlsStateRef.current.targetPanZ,
        8.5,
        dtSec
      );
      controlsStateRef.current.currentLookAtY = THREE.MathUtils.damp(
        controlsStateRef.current.currentLookAtY,
        controlsStateRef.current.targetLookAtY,
        7.0,
        dtSec
      );
      controlsStateRef.current.currentExplosion = THREE.MathUtils.damp(
        controlsStateRef.current.currentExplosion,
        controlsStateRef.current.targetExplosion,
        6.5,
        dtSec
      );

      const exp = controlsStateRef.current.currentExplosion;

      const groups = levelGroupsRef.current;
      if (groups && groups.pb) {
        groups.sotano.position.y = -6.5 * exp;
        groups.pb.position.y = 0;
        groups.p2.position.y = 4.8 * exp;
        groups.p3.position.y = 9.6 * exp;
        groups.mirador.position.y = 14.4 * exp;
        groups.pergola.position.y = 19.8 * exp;
      }

      if (altamiraContextGroupRef.current) {
        altamiraContextGroupRef.current.position.y = -6.5 * exp;
      }

      if (connectionLinesGroupRef.current) {
        connectionLinesGroupRef.current.visible = exp > 0.05;
      }

      const rX = controlsStateRef.current.rotationX;
      const rY = controlsStateRef.current.rotationY;
      const zoom = controlsStateRef.current.zoom;
      const panX = controlsStateRef.current.panX;
      const panZ = controlsStateRef.current.panZ;
      const lookAtY = controlsStateRef.current.currentLookAtY + exp * 6;

      camera.position.x = panX + Math.sin(rY) * Math.cos(rX) * zoom;
      camera.position.y = Math.sin(rX) * zoom + lookAtY;
      camera.position.z = panZ + Math.cos(rY) * Math.cos(rX) * zoom;
      camera.lookAt(panX, lookAtY, panZ);
      if (compassRef.current) compassRef.current.style.transform = `rotate(${((rY * 180) / Math.PI).toFixed(1)}deg)`;

      // Cálculo dinámico del plano lejano ('far') para prevenir cualquier recorte (clipping) del Ávila
      if (getAvilaFurthestDistanceRef.current && isSceneMoving) {
        const maxDist = getAvilaFurthestDistanceRef.current(camera.position);
        const dynamicFar = maxDist * 1.5;
        if (Math.abs(camera.far - dynamicFar) > 0.5) {
          camera.far = dynamicFar;
          camera.updateProjectionMatrix();
        }
      }

      // Throttled 60 FPS Raycasting in RAF loop (eliminates CPU stalls on 1000Hz gaming/Mac mice)
      if (mouseCoordsRef.current.dirty && !controlsStateRef.current.isDragging) {
        mouseCoordsRef.current.dirty = false;
        const hitUnitId = getRaycastHit(mouseCoordsRef.current.clientX, mouseCoordsRef.current.clientY);
        const hoverChanged = hitUnitId !== hoveredUnitIdRef.current;

        if (hoverChanged) {
          // Estado React solo cuando cambia la unidad bajo el puntero, no en cada movimiento
          hoveredUnitIdRef.current = hitUnitId;
          setHoveredUnitId(hitUnitId);
          if (mountRef.current) {
            mountRef.current.style.cursor = hitUnitId ? 'pointer' : 'grab';
          }
        }

        if (hitUnitId && mountRef.current) {
          const rect = mountRef.current.getBoundingClientRect();
          const x = mouseCoordsRef.current.clientX - rect.left;
          const y = mouseCoordsRef.current.clientY - rect.top;
          if (hoverChanged) {
            const foundUnit = UNITS_DATA.find((u) => u.id === hitUnitId);
            setHoverTooltip(foundUnit ? { unit: foundUnit, x, y } : null);
          } else if (tooltipRef.current) {
            // Seguir el puntero moviendo el nodo directamente, sin re-render de React
            tooltipRef.current.style.left = `${Math.min(x + 14, rect.width - 200)}px`;
            tooltipRef.current.style.top = `${Math.max(y - 50, 15)}px`;
          }
        } else if (hoverChanged) {
          setHoverTooltip(null);
        }
      }

      const isActive =
        isSceneMoving || isLightingTransitioning || isExposureTransitioning || needsRenderRef.current;
      if (isActive) {
        settleFrames = SETTLE_FRAMES;
        needsRenderRef.current = false;
      }

      const isAnimatedMode = solarModeRef.current !== 'morning';
      const shouldRender =
        settleFrames > 0 || (isAnimatedMode && currentTime - lastRenderTime >= IDLE_ANIMATED_INTERVAL_MS);

      if (!shouldRender) {
        renderedPrevFrame = false;
        return;
      }

      try {
        if (renderer && scene && camera) {
          // En reposo, con la cadena de calidad lista: oclusión ambiental; en movimiento, directo
          if (hq && !isActive && !isDegraded) hq.render();
          else renderer.render(scene, camera);
        }
      } catch (renderError) {
        console.warn('Render frame skipped:', renderError);
      }
      if (settleFrames > 0) settleFrames--;
      lastRenderTime = currentTime;
      // Los frames de reposo a ~15 fps no son una muestra válida para el monitor de FPS
      renderedPrevFrame = isActive || settleFrames > 0;
    };

    animate();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        persistWorkspaceNow(false);
        onCloseRef.current();
        return;
      }
      if (viewModeRef.current !== 'assembled' && viewModeRef.current !== 'exploded') return;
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

      const key = e.key.toLowerCase();
      const panStep = e.shiftKey ? 55 : 22;
      let handled = true;

      if (key === 'w' || e.key === 'ArrowUp') {
        applyScreenPan(0, panStep);
      } else if (key === 's' || e.key === 'ArrowDown') {
        applyScreenPan(0, -panStep);
      } else if (key === 'a' || e.key === 'ArrowLeft') {
        applyScreenPan(panStep, 0);
      } else if (key === 'd' || e.key === 'ArrowRight') {
        applyScreenPan(-panStep, 0);
      } else if (key === 'q') {
        setIsRotating(false);
        controlsStateRef.current.targetRotationY -= 0.14;
      } else if (key === 'e') {
        setIsRotating(false);
        controlsStateRef.current.targetRotationY += 0.14;
      } else if (key === 'r') {
        controlsStateRef.current.targetLookAtY = Math.min(32, controlsStateRef.current.targetLookAtY + 2.2);
      } else if (key === 'f') {
        controlsStateRef.current.targetLookAtY = Math.max(0, controlsStateRef.current.targetLookAtY - 2.2);
      } else if (e.key === '+' || e.key === '=') {
        controlsStateRef.current.targetZoom = Math.max(MIN_ZOOM, controlsStateRef.current.targetZoom - 8);
      } else if (e.key === '-' || e.key === '_') {
        controlsStateRef.current.targetZoom = Math.min(MAX_ZOOM, controlsStateRef.current.targetZoom + 8);
      } else {
        handled = false;
      }

      if (handled) {
        e.preventDefault();
        requestRender();
        scheduleWorkspaceSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      isDisposed = true;
      if (warmupFrameId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(warmupFrameId);
      }
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (progressivePipelineRef.current) {
        progressivePipelineRef.current.dispose();
        progressivePipelineRef.current = null;
      }
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
      container.removeEventListener('contextmenu', onContextMenu);
      container.removeEventListener('mousedown', onMouseDown);
      container.removeEventListener('dblclick', onDoubleClick);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      container.removeEventListener('wheel', onWheel);
      container.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);

      if (pmremGenRef.current) {
        try {
          envMapCache.forEach((tex) => tex.dispose());
          envMapCache.clear();
          pmremGenRef.current.dispose();
        } catch {
          // ignore
        }
      }

      if (renderer) {
        if (renderer.domElement) {
          renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
          renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        }
        if (scene) {
          if (scene.environment) {
            scene.environment.dispose();
          }
          // material.dispose() no libera sus texturas: hay que recorrerlas una a una
          // (map, bumpMap, roughnessMap, uniforms de shaders...). Las texturas en caché
          // de módulo se vuelven a subir a la GPU solas si el modal se abre de nuevo.
          const disposedTextures = new Set<THREE.Texture>();
          const disposeTexturesIn = (source: Record<string, unknown>) => {
            Object.values(source).forEach((value) => {
              const tex = (value as { value?: unknown })?.value ?? value;
              if ((tex as THREE.Texture)?.isTexture && !disposedTextures.has(tex as THREE.Texture)) {
                disposedTextures.add(tex as THREE.Texture);
                (tex as THREE.Texture).dispose();
              }
            });
          };
          scene.traverse((obj) => {
            if ((obj as THREE.Mesh).geometry) {
              (obj as THREE.Mesh).geometry.dispose();
            }
            if ((obj as THREE.Mesh).material) {
              const mat = (obj as THREE.Mesh).material;
              const mats = Array.isArray(mat) ? mat : [mat];
              mats.forEach((m) => {
                if (!m) return;
                disposeTexturesIn(m as unknown as Record<string, unknown>);
                const uniforms = (m as THREE.ShaderMaterial).uniforms;
                if (uniforms) disposeTexturesIn(uniforms as unknown as Record<string, unknown>);
                m.dispose();
              });
            }
          });
        }
        hqTornDown = true;
        hq?.dispose();
        hq = null;
        try {
          renderer.dispose();
        } catch {
          // teardown disposal
        }
        if (renderer.domElement && container.contains(renderer.domElement)) {
          container.removeChild(renderer.domElement);
        }
      }
      updateContextSolarModeRef.current = null;
      setAvilaDebugModeRef.current = null;
      getAvilaFurthestDistanceRef.current = null;
    };
  }, [isOpen, retryKey]);

  // Conmutador del modo depuración unlit rojo (MeshBasicMaterial) para el Ávila
  const handleToggleAvilaDebug = () => {
    setIsAvilaDebug((prev) => {
      const next = !prev;
      isAvilaDebugRef.current = next;
      if (setAvilaDebugModeRef.current) {
        setAvilaDebugModeRef.current(next);
      }
      if (rendererRef.current) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
      requestRender();
      return next;
    });
  };

  // Camera Presets (calibrados a la huella real de 52.54m × 31.7m × 46.19m sobre el terreno en pendiente)
  const setCameraPreset = (preset: 'iso' | 'north' | 'south' | 'east' | 'west' | 'top') => {
    setCameraView(preset);
    setIsRotating(false);
    controlsStateRef.current.targetPanX = 0;
    controlsStateRef.current.targetPanZ = 0;
    controlsStateRef.current.targetLookAtY = 14.0;

    if (preset === 'iso') {
      controlsStateRef.current.targetRotationX = 0.2;
      controlsStateRef.current.targetRotationY = -0.34;
      controlsStateRef.current.targetZoom = 108;
      controlsStateRef.current.targetLookAtY = 14.5;
    } else if (preset === 'north') {
      // Vista dedicada "ÁVILA": Encuadre frontal-isométrico con la monumental cordillera de El Ávila coronando Residencias Caroní
      // Cámara baja al sur, mirando levemente hacia arriba: la fila real del Ávila (~1.400 m sobre el sitio,
      // a ~4 km) corona el edificio con margen de cielo.
      controlsStateRef.current.targetRotationX = -0.06;
      controlsStateRef.current.targetRotationY = -0.14;
      controlsStateRef.current.targetZoom = 165;
      controlsStateRef.current.targetLookAtY = 30.0;
    } else if (preset === 'south') {
      controlsStateRef.current.targetRotationX = 0.1;
      controlsStateRef.current.targetRotationY = 0;
      controlsStateRef.current.targetZoom = 102;
      controlsStateRef.current.targetLookAtY = 13.5;
    } else if (preset === 'east') {
      controlsStateRef.current.targetRotationX = 0.14;
      controlsStateRef.current.targetRotationY = Math.PI * 0.42;
      controlsStateRef.current.targetZoom = 108;
    } else if (preset === 'west') {
      controlsStateRef.current.targetRotationX = 0.14;
      controlsStateRef.current.targetRotationY = -Math.PI * 0.42;
      controlsStateRef.current.targetZoom = 108;
    } else if (preset === 'top') {
      // Inspección cenital de Planta 3D más cercana para leer distribución y terrazas
      controlsStateRef.current.targetRotationX = 1.52;
      controlsStateRef.current.targetRotationY = 0;
      controlsStateRef.current.targetZoom = 76;
      controlsStateRef.current.targetLookAtY =
        activeFloorFilterRef.current === 'ALL' ? 12.0 : FLOOR_FOCUS_Y[activeFloorFilterRef.current];
    }
    requestRender();
    scheduleWorkspaceSave();
  };

  const handleSelectFloorFilter = (floorId: 'ALL' | 'PB' | 'P2' | 'P3' | 'MIRADOR') => {
    setActiveFloorFilter(floorId);
    controlsStateRef.current.targetLookAtY = FLOOR_FOCUS_Y[floorId];
    requestRender();
    scheduleWorkspaceSave();
  };

  const handleShiftPivotHeight = (deltaY: number) => {
    controlsStateRef.current.targetLookAtY = Math.max(
      0,
      Math.min(32, controlsStateRef.current.targetLookAtY + deltaY)
    );
    requestRender();
    scheduleWorkspaceSave();
  };


  const handleZoomChange = (delta: number) => {
    controlsStateRef.current.targetZoom = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, controlsStateRef.current.targetZoom + delta)
    );
    requestRender();
    scheduleWorkspaceSave();
  };

  const handleResetView = () => {
    setCameraPreset('iso');
    setViewMode('assembled');
    setActiveFloorFilter('ALL');
    setInteractionTool('orbit');
    try {
      window.localStorage.removeItem(STUDIO_WORKSPACE_STORAGE_KEY);
      setLastSavedLabel(null);
    } catch {
      // ignore
    }
  };

  // Voice Navigation Controller initialization & command dispatching
  useEffect(() => {
    if (!isOpen) {
      if (voiceControllerRef.current) {
        voiceControllerRef.current.stopListening();
      }
      return;
    }

    const controller = new VoiceNavigationController();
    voiceControllerRef.current = controller;
    setIsVoiceSupported(controller.getSupported());

    controller.setCallbacks({
      onListeningChange: (listening) => {
        setIsVoiceListening(listening);
      },
      onFeedback: (fb) => {
        setVoiceFeedback(fb);
      },
      onCommand: (cmd) => {
        setLastVoiceCommand(cmd);

        if (cmd.type === 'SET_VIEW_MODE') {
          setViewMode(cmd.mode);
        } else if (cmd.type === 'SET_SOLAR_MODE') {
          setSolarTimeMode(cmd.mode);
        } else if (cmd.type === 'SET_CAMERA_VIEW') {
          setCameraPreset(cmd.view);
        } else if (cmd.type === 'TOGGLE_ROTATION') {
          setIsRotating((prev) => (cmd.state !== undefined ? cmd.state : !prev));
        } else if (cmd.type === 'ZOOM') {
          if (cmd.direction === 'in') {
            handleZoomChange(-15);
          } else if (cmd.direction === 'out') {
            handleZoomChange(15);
          } else {
            handleResetView();
          }
        } else if (cmd.type === 'RESET_VIEW') {
          handleResetView();
        } else if (cmd.type === 'OPEN_ADVISOR') {
          setIsChatOpen(true);
        } else if (cmd.type === 'SELECT_UNIT') {
          const found = UNITS_DATA.find((u) => u.id === cmd.unitId);
          if (found) {
            onSelectUnit(found);
          }
        }
      },
    });

    return () => {
      controller.destroy();
    };
  }, [isOpen, onSelectUnit]);

  // Strict mutual exclusion: stop 3D Voice HUD when AI Chatbot opens to avoid hardware collision
  useEffect(() => {
    if (isChatOpen && voiceControllerRef.current) {
      voiceControllerRef.current.stopListening();
    }
  }, [isChatOpen]);

  const handleToggleVoiceControl = () => {
    if (voiceControllerRef.current) {
      voiceControllerRef.current.toggleListening();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0908]/85 backdrop-blur-xl p-2 sm:p-4 md:p-6 cursor-default"
        >
          {/* Modal Container: Studio Arquitectónico de Alta Gama */}
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Maqueta 3D interactiva de Residencias Caroní"
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full bg-[#14120E] text-[#FAF8F5] border border-[#C9A86A]/30 shadow-[0_30px_90px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden transition-all duration-300 ${
              isFullscreen
                ? 'h-screen max-h-none w-screen max-w-none m-0 border-none rounded-none'
                : 'w-full h-full max-w-[1800px] rounded-3xl'
            }`}
          >
            {/* Top Institutional Header */}
            <div className="flex flex-wrap items-center justify-between px-3 sm:px-5 py-2.5 sm:py-3 bg-[#1B1813] border-b border-[#C9A86A]/20 gap-2 shrink-0 shadow-md">
              {/* Brand Title */}
              <div className="flex items-center space-x-2 sm:space-x-3 min-w-0">
                <CaroniIsotype size={24} color="#C9A86A" className="shrink-0" />
                <div className="min-w-0">
                  <div className="font-display text-sm sm:text-base md:text-lg text-[#FAF8F5] leading-none truncate">
                    Estudio Volumétrico 3D & Estratos
                  </div>
                  <div className="font-meta text-[10px] sm:text-[10px] text-[#C9A86A] tracking-[0.2em] mt-0.5 truncate font-semibold">
                    MAQUETA DIGITAL A TINTA · AÑIL ARQUITECTURA
                  </div>
                </div>
              </div>

              {/* 4 Architectural View Modes Tabs */}
              <div className="flex items-center border border-white/10 bg-black/50 p-1 rounded-full overflow-x-auto no-scrollbar max-w-full order-3 sm:order-2 shrink-0 shadow-inner gap-1">
                {[
                  { id: 'assembled', label: '01 · MONOLÍTICO' },
                  { id: 'exploded', label: '02 · DESPIECE VERTICAL' },
                  { id: 'floorplan', label: '03 · PLANTA 2D' },
                  {
                    id: 'maps3d',
                    label: '04 · TERRENO 3D (MAPS)',
                    title: 'Capa topográfica real Google Maps Photorealistic 3D Tiles · Altamira (10.5077296, -66.8548157, 69) & El Ávila',
                    isMaps: true,
                  },
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => setViewMode(mode.id as any)}
                    title={'title' in mode ? mode.title : undefined}
                    className={`font-meta text-[10px] sm:text-[10px] px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full whitespace-nowrap transition-all cursor-pointer min-h-[28px] flex items-center justify-center gap-1.5 ${
                      viewMode === mode.id
                        ? 'bg-[#C9A86A] text-[#0A0908] font-bold shadow-md'
                        : 'text-[#C9C4B5] hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {'isMaps' in mode && mode.isMaps && (
                      <Globe className="w-3 h-3 shrink-0" />
                    )}
                    <span>{mode.label}</span>
                  </button>
                ))}
              </div>

              {/* Header Right Actions: Voice Control + 3-State Solar Simulation + Hotspots + Fullscreen + Close */}
              <div className="flex items-center space-x-1.5 order-2 sm:order-3">
                {/* Voice Navigation HUD Controller */}
                <VoiceControlHUD
                  isListening={isVoiceListening}
                  isSupported={isVoiceSupported}
                  feedback={voiceFeedback}
                  lastCommand={lastVoiceCommand}
                  onToggleListening={handleToggleVoiceControl}
                  contextMode="building"
                />

                {/* 3-State Global Illumination & Solar Time Simulation Toggle */}
                <div className="flex items-center border border-[#C9A86A]/30 bg-black/60 p-0.5 rounded-full shadow-inner">
                  <button
                    onClick={() => setSolarTimeMode('morning')}
                    className={`font-meta text-[10px] sm:text-[10px] px-2 sm:px-2.5 py-1 rounded-full transition-colors flex items-center space-x-1 cursor-pointer min-h-[26px] ${
                      solarTimeMode === 'morning'
                        ? 'bg-[#C9A86A] text-[#0A0908] font-bold shadow-xs'
                        : 'text-[#C9C4B5] hover:text-white hover:bg-white/10'
                    }`}
                    title="10:00 AM · Sol Matutino de Caracas (Cielo despejado y luz cenital)"
                  >
                    <Sun className={`w-3 h-3 ${solarTimeMode === 'morning' ? 'text-[#0A0908]' : 'text-[#C9A86A]'}`} />
                    <span className="hidden lg:inline">DÍA</span>
                  </button>

                  <button
                    onClick={() => setSolarTimeMode('golden')}
                    className={`font-meta text-[10px] sm:text-[10px] px-2 sm:px-2.5 py-1 rounded-full transition-colors flex items-center space-x-1 cursor-pointer min-h-[26px] ${
                      solarTimeMode === 'golden'
                        ? 'bg-[#E59238] text-[#0A0908] font-bold shadow-xs'
                        : 'text-[#C9C4B5] hover:text-white hover:bg-white/10'
                    }`}
                    title="5:45 PM · Hora Dorada — Atardecer en Caracas sobre El Ávila con reflejos cobrizos y sombras rasantes"
                  >
                    <Sparkles className={`w-3 h-3 ${solarTimeMode === 'golden' ? 'text-[#0A0908]' : 'text-[#E59238]'}`} />
                    <span className="hidden sm:inline">HORA DORADA</span>
                  </button>

                  <button
                    onClick={() => setSolarTimeMode('night')}
                    className={`font-meta text-[10px] sm:text-[10px] px-2 sm:px-2.5 py-1 rounded-full transition-colors flex items-center space-x-1 cursor-pointer min-h-[26px] ${
                      solarTimeMode === 'night'
                        ? 'bg-[#C9A86A] text-[#0A0908] font-bold shadow-xs'
                        : 'text-[#C9C4B5] hover:text-white hover:bg-white/10'
                    }`}
                    title="8:30 PM · Modo Noche (Iluminación arquitectónica cálida y reflejos nocturnos)"
                  >
                    <Moon className={`w-3 h-3 ${solarTimeMode === 'night' ? 'text-[#0A0908]' : 'text-[#C9A86A]'}`} />
                    <span className="hidden lg:inline">NOCHE</span>
                  </button>
                </div>

                {/* Botón de Depuración Ávila (MeshBasicMaterial rojo unlit) — solo en desarrollo */}
                {import.meta.env.DEV && (
                  <button
                    onClick={handleToggleAvilaDebug}
                    className={`font-meta text-[10px] sm:text-[10px] px-2.5 sm:px-3 py-1 sm:py-1.5 border transition-all flex items-center space-x-1.5 cursor-pointer shadow-xs rounded-full min-h-[28px] ${
                      isAvilaDebug
                        ? 'border-red-500 bg-red-600 text-white font-bold ring-2 ring-red-400/60 shadow-lg shadow-red-500/20'
                        : 'border-red-500/40 bg-red-950/20 text-red-200 hover:bg-red-900/40 hover:text-white'
                    }`}
                    title="Depuración Ávila 3D: Conmuta a material unlit rojo (MeshBasicMaterial) para verificar visibilidad y coordenadas del Ávila"
                  >
                    <span className={`w-2 h-2 rounded-full ${isAvilaDebug ? 'bg-white animate-pulse' : 'bg-red-500'}`} />
                    <span className="font-semibold">DEBUG ÁVILA</span>
                    <span className="font-mono text-[10px] opacity-90 font-bold">
                      [{isAvilaDebug ? 'ROJO' : 'OFF'}]
                    </span>
                  </button>
                )}

                <button
                  onClick={() => setIsFullscreen(!isFullscreen)}
                  className="font-meta text-[10px] sm:text-[10px] px-2.5 sm:px-3 py-1 sm:py-1.5 border border-[#C9A86A]/30 bg-black/50 hover:bg-[#C9A86A]/20 text-[#FAF8F5] transition-colors flex items-center space-x-1 cursor-pointer shadow-xs rounded-full min-h-[28px]"
                  title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla Completa'}
                >
                  {isFullscreen ? (
                    <>
                      <Minimize2 className="w-3 h-3 text-[#C9A86A]" />
                      <span className="hidden sm:inline">REDUCIR</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3 h-3 text-[#C9A86A]" />
                      <span className="hidden sm:inline">ENFOQUE</span>
                    </>
                  )}
                </button>

                <button
                  onClick={onClose}
                  className="btn-apple btn-apple-glass-dark font-meta text-[10px] px-3.5 sm:px-4 py-2 sm:py-1.5 gap-1.5 shrink-0 min-h-[44px] sm:min-h-[28px]"
                  title="Cerrar Maqueta 3D"
                  aria-label="Cerrar Maqueta 3D"
                >
                  <span className="font-semibold">CERRAR</span>
                  <span className="font-bold">✕</span>
                </button>
              </div>
            </div>

            {/* Modal Body: 3D Viewport + Technical Sidebar */}
            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 relative min-h-0 overflow-y-auto lg:overflow-hidden">
              {/* Main 3D Canvas Viewport - Now Full Width */}
              <div className="col-span-1 lg:col-span-12 relative h-full min-h-[340px] bg-transparent shrink-0 overflow-hidden">
                
                {/* 2D Floor Plan Overlay View */}
                <AnimatePresence>
                  

                  {viewMode === 'floorplan' && (
                    <motion.div
                      key="2d-view"
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 z-20 bg-[#FAF9F6] flex flex-col pt-16 sm:pt-20 pb-4 px-4 sm:px-12 lg:px-20 overflow-y-auto"
                    >
                      <div className="flex justify-center mb-6 z-30 pointer-events-auto relative mt-4">
                        <div className="flex items-center border border-[#1B1813] bg-white p-1 rounded-full shadow-sm">
                          {selectedUnit.typology !== 'Residencia' ? (
                            <>
                              <button 
                                onClick={() => setPlanType('Social')}
                                className={`font-meta text-[10px] sm:text-[10px] px-3.5 sm:px-4.5 py-1.5 rounded-full whitespace-nowrap transition-colors cursor-pointer min-h-[30px] flex items-center justify-center ${
                                  planType === 'Social' 
                                    ? 'bg-[#1B1813] text-[#EFEBE0] font-semibold shadow-2xs' 
                                    : 'text-[#1B1813] hover:text-[#8C7452] hover:bg-[#FAF9F6]'
                                }`}
                              >
                                {selectedUnit.typology === 'Jardín' ? 'PISO 1 · PLANTA BAJA (SOCIAL)' : 'PISO 1 · PLANTA BAJA PH (SOCIAL)'}
                              </button>
                              <button 
                                onClick={() => setPlanType('Privada')}
                                className={`font-meta text-[10px] sm:text-[10px] px-3.5 sm:px-4.5 py-1.5 rounded-full whitespace-nowrap transition-colors cursor-pointer min-h-[30px] flex items-center justify-center ${
                                  planType === 'Privada' 
                                    ? 'bg-[#1B1813] text-[#EFEBE0] font-semibold shadow-2xs' 
                                    : 'text-[#1B1813] hover:text-[#8C7452] hover:bg-[#FAF9F6]'
                                }`}
                              >
                                {selectedUnit.typology === 'Jardín' ? 'PISO 2 · PLANTA ALTA (PRIVADA)' : 'PISO 2 · PLANTA ALTA PH (PRIVADA)'}
                              </button>
                            </>
                          ) : (
                            <span className="font-meta text-[10px] sm:text-[10px] px-3.5 sm:px-4.5 py-1.5 rounded-full whitespace-nowrap bg-[#1B1813] text-[#EFEBE0] font-semibold min-h-[30px] flex items-center justify-center">
                              PLANTA COMPLETA (UNA PLANTA)
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="max-w-4xl mx-auto w-full flex-1 flex flex-col justify-center my-auto">
                        <FloorPlanSchema 
                          typology={selectedUnit.typology as any} 
                          orientation={selectedUnit.orientation as any}
                          planType={planType} 
                        />
                      </div>
                    </motion.div>
                  )}

                  {viewMode === 'maps3d' && (
                    <motion.div
                      key="maps-3d-view"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 z-25 bg-[#0F0E0C]"
                    >
                      <SilentErrorBoundary>
                        <Suspense
                          fallback={
                            <div className="w-full h-full flex flex-col items-center justify-center bg-[#14120E] text-[#FAF8F5] gap-3">
                              <div className="w-9 h-9 rounded-full border-2 border-[#C9A86A]/25 border-t-[#C9A86A] animate-spin" />
                              <span className="font-meta text-[10px] tracking-[0.2em] uppercase text-[#EFEBE0]">
                                Inicializando Google Maps Photorealistic 3D
                              </span>
                            </div>
                          }
                        >
                          <GoogleMaps3DSiteView
                            geodeticConfig={maps3dGeodeticConfig}
                            onSwitchToStudio3D={() => setViewMode('assembled')}
                            onSwitchToFloorPlan={() => setViewMode('floorplan')}
                          />
                        </Suspense>
                      </SilentErrorBoundary>
                    </motion.div>
                  )}

                </AnimatePresence>

                {/* 3D ENGINE */}
                <div className={`absolute inset-0 transition-opacity duration-500 ${(viewMode === 'assembled' || viewMode === 'exploded') ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`}>
                  {hasWebGLError ? (
                    <div className="w-full h-full p-4 sm:p-6 flex flex-col justify-between overflow-y-auto bg-transparent">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C9C4B5] pb-2">
                        <div className="flex items-center space-x-2">
                          <span className="w-2 h-2 rounded-full bg-[#8C7452]" />
                          <span className="font-meta text-[10px] text-[#1B1813] font-semibold">
                            ESTUDIO ESTRATIGRÁFICO VECTORIAL
                          </span>
                        </div>
                        <button
                          onClick={() => {
                            setHasWebGLError(false);
                            setRetryKey((k) => k + 1);
                          }}
                          className="btn-apple btn-apple-ink font-meta text-[10px] px-3 py-1"
                        >
                          REINTENTAR RENDER 3D ↺
                        </button>
                      </div>
                      
                      <div className="my-auto py-2 flex items-center justify-center">
                        <ArchitecturalElevation
                          className="max-h-[300px] sm:max-h-[380px] w-full"
                          highlightLevel={activeFloorFilter === 'ALL' ? undefined : activeFloorFilter}
                          selectedUnitId={selectedUnit.id}
                          onSelectUnitId={(uId) => {
                            const found = UNITS_DATA.find((u) => u.id === uId);
                            if (found) onSelectUnit(found);
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <>
                      <div
                        ref={mountRef}
                        className="w-full h-full cursor-architectural-orbit relative overflow-hidden"
                      />
                      {/* Crédito obligatorio de los datos del contexto (licencia ODbL de OpenStreetMap) */}
                      <p className="absolute left-3 bottom-2 z-10 pointer-events-none select-none font-mono text-[10px] text-[#EFEBE0]/85 [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]">
                        Topografía: Google · Contexto: © OpenStreetMap contributors
                      </p>
                      {!isSceneReady && (
                        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#141311]/92 backdrop-blur-sm pointer-events-none transition-opacity duration-300 px-6 text-center">
                          <div className="w-9 h-9 rounded-full border-2 border-[#C9A86A]/25 border-t-[#C9A86A] animate-spin mb-3" />
                          <span className="font-meta text-[10px] tracking-[0.2em] uppercase text-[#EFEBE0]">
                            {progressiveStage.stageLabel}
                          </span>
                          <span className="font-mono text-[10px] text-[#C9A86A]/85 mt-1">
                            {progressiveStage.technicalDetail}
                          </span>
                          <div className="w-48 h-1 bg-[#2A261F] rounded-full overflow-hidden mt-3">
                            <div
                              className="h-full bg-[#C9A86A] transition-all duration-300"
                              style={{ width: `${progressiveStage.progressPercent}%` }}
                            />
                          </div>
                          <span className="font-mono text-[9px] text-[#C9C4B5]/70 mt-1.5">
                            DRACO WASM · {progressiveStage.gpuCompressionFormat} · {progressiveStage.progressPercent}%
                          </span>
                        </div>
                      )}
                      {isSceneReady && progressiveStage.progressPercent < 100 && (
                        <div className="absolute top-3 right-3 z-20 pointer-events-none bg-[#14120E]/85 backdrop-blur-md border border-[#C9A86A]/35 rounded-lg px-3 py-1.5 flex items-center gap-2.5 shadow-lg">
                          <div className="w-2.5 h-2.5 rounded-full border border-[#C9A86A]/40 border-t-[#C9A86A] animate-spin" />
                          <div className="flex flex-col">
                            <span className="font-meta text-[9px] tracking-[0.14em] uppercase text-[#EFEBE0]">
                              {progressiveStage.stageLabel} ({progressiveStage.progressPercent}%)
                            </span>
                            <span className="font-mono text-[9px] text-[#C9A86A]">
                              {progressiveStage.technicalDetail}
                            </span>
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Hover HUD Tooltip */}
                  {hoverTooltip && (
                    <div
                      ref={tooltipRef}
                      style={{
                        left: `${Math.min(hoverTooltip.x + 14, (mountRef.current?.clientWidth || 600) - 200)}px`,
                        top: `${Math.max(hoverTooltip.y - 50, 15)}px`,
                      }}
                      className="absolute z-30 pointer-events-none bg-[#14120E]/90 backdrop-blur-md text-[#FAF8F5] border border-[#C9A86A]/40 rounded-xl px-3.5 py-2.5 shadow-[0_12px_32px_rgba(0,0,0,0.8)] animate-in fade-in zoom-in-95 duration-150"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-display text-xs text-[#FAF8F5] font-semibold">{hoverTooltip.unit.name}</span>
                        <span className="font-mono text-[10px] text-[#C9A86A] font-bold">{hoverTooltip.unit.level}</span>
                      </div>
                      <div className="font-mono text-[10px] text-[#C9C4B5] font-medium mt-0.5">
                        {hoverTooltip.unit.totalArea.toLocaleString('es-VE', { minimumFractionDigits: 2 })} m² · {hoverTooltip.unit.rooms} hab
                      </div>
                    </div>
                  )}

                  {/* Estratos: navegación principal entre unidades (mismo lenguaje que Terreno 3D) */}
                  <nav
                    aria-label="Estratos del edificio"
                    className={`absolute left-3 top-3 sm:left-5 sm:top-1/2 sm:-translate-y-1/2 z-30 pointer-events-auto transition-[opacity,translate] duration-300 ${
                      viewMode === 'assembled' || viewMode === 'exploded'
                        ? 'opacity-100 translate-x-0'
                        : 'opacity-0 -translate-x-6 pointer-events-none'
                    }`}
                  >
                    <div className="w-[136px] sm:w-[176px] rounded-2xl bg-[#14120E]/80 backdrop-blur-md border border-white/10 p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]">
                      <h3 className="px-2.5 pt-1.5 pb-2 text-[15px] text-[#FAF8F5] leading-none">Estratos</h3>
                      <ul className="flex flex-col gap-0.5">
                        {(
                          [
                            { id: 'ALL', label: 'Todo el edificio', detail: null },
                            { id: 'PB', label: 'PB dúplex', detail: '2 plantas' },
                            { id: 'P2', label: 'P2 tipo', detail: '1 planta' },
                            { id: 'P3', label: 'P3 tipo', detail: '1 planta' },
                            { id: 'MIRADOR', label: 'PH dúplex', detail: '2 plantas' },
                          ] as const
                        ).map((f) => {
                          const isActive = activeFloorFilter === f.id;
                          return (
                            <li key={f.id}>
                              <button
                                onClick={() => handleSelectFloorFilter(f.id)}
                                aria-pressed={isActive}
                                className={`w-full h-9 px-2.5 rounded-xl flex items-center justify-between gap-2 text-left text-[13px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                                  isActive
                                    ? 'bg-[#FAF8F5] text-[#14120E] font-semibold'
                                    : 'text-[#EFEBE0] hover:bg-white/10 hover:text-white'
                                }`}
                              >
                                <span>{f.label}</span>
                                {f.detail && (
                                  <span className={`hidden sm:inline font-mono text-[10px] ${isActive ? 'text-[#14120E]/60' : 'text-[#C9C4B5]/70'}`}>
                                    {f.detail}
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </nav>

                  {/* Riel de cámara: brújula, acercar/alejar, encuadre y modos de navegación */}
                  <div
                    className={`absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-30 pointer-events-auto flex flex-col items-center gap-2.5 transition-[opacity,translate] duration-300 ${
                      viewMode === 'assembled' || viewMode === 'exploded'
                        ? 'opacity-100 translate-x-0'
                        : 'opacity-0 translate-x-6 pointer-events-none'
                    }`}
                  >
                    <button
                      onClick={() => {
                        controlsStateRef.current.targetRotationY = 0;
                        setIsRotating(false);
                        requestRender();
                        scheduleWorkspaceSave();
                      }}
                      aria-label="Orientar al norte, hacia El Ávila"
                      title="Orientar al norte (El Ávila)"
                      className="relative w-11 h-11 grid place-items-center rounded-full bg-[#14120E]/80 backdrop-blur-md border border-white/10 shadow-[0_8px_22px_rgba(0,0,0,0.45)] cursor-pointer hover:border-[#C9A86A]/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
                    >
                      <svg ref={compassRef} viewBox="0 0 40 40" className="w-9 h-9" aria-hidden="true">
                        <path d="M20 6 L24 20 L20 18 L16 20 Z" fill="#C9A86A" />
                        <path d="M20 34 L24 20 L20 22 L16 20 Z" fill="#6B665B" />
                        <text x="20" y="5.5" textAnchor="middle" fontSize="6" fontWeight="700" fill="#FAF8F5" fontFamily="Inter, sans-serif">
                          N
                        </text>
                      </svg>
                    </button>

                    <div className="flex flex-col rounded-full bg-[#14120E]/80 backdrop-blur-md border border-white/10 p-1 shadow-[0_8px_22px_rgba(0,0,0,0.45)]">
                      {[
                        { label: 'Acercar', icon: Plus, onClick: () => handleZoomChange(-10) },
                        { label: 'Alejar', icon: Minus, onClick: () => handleZoomChange(10) },
                        { label: 'Volver al encuadre inicial', icon: Focus, onClick: () => setCameraPreset('iso') },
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
                          label: isRotating ? 'Detener giro de 360°' : 'Girar 360° alrededor del edificio',
                          icon: RotateCw,
                          active: isRotating,
                          spin: isRotating,
                          onClick: () => setIsRotating(!isRotating),
                        },
                        {
                          label: interactionTool === 'pan' ? 'Volver a girar alrededor del edificio' : 'Desplazar sobre el edificio',
                          icon: Hand,
                          active: interactionTool === 'pan',
                          spin: false,
                          onClick: () => setInteractionTool(interactionTool === 'pan' ? 'orbit' : 'pan'),
                        },
                        { label: 'Subir un piso (tecla R)', icon: ArrowUp, active: false, spin: false, onClick: () => handleShiftPivotHeight(3.2) },
                        { label: 'Bajar un piso (tecla F)', icon: ArrowDown, active: false, spin: false, onClick: () => handleShiftPivotHeight(-3.2) },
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

                    {import.meta.env.DEV && (
                      <div className="flex flex-col rounded-full bg-[#14120E]/80 backdrop-blur-md border border-dashed border-red-500/50 p-1">
                        <button
                          onClick={handleToggleAvilaDebug}
                          aria-label="Resaltar la malla del Ávila (solo desarrollo)"
                          aria-pressed={isAvilaDebug}
                          title="Resaltar la malla del Ávila (solo desarrollo)"
                          className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-colors ${
                            isAvilaDebug ? 'bg-red-600 text-white' : 'text-red-400 hover:bg-white/10'
                          }`}
                        >
                          <Mountain className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Barra de encuadres: deja libres el crédito de datos (abajo) y el botón del Asesor (derecha) */}
                  <div
                    className={`absolute left-3 right-[150px] sm:left-5 sm:right-[176px] bottom-8 z-30 pointer-events-none flex transition-[opacity,translate] duration-300 ${
                      viewMode === 'assembled' || viewMode === 'exploded'
                        ? 'opacity-100 translate-y-0'
                        : 'opacity-0 translate-y-4'
                    }`}
                  >
                    <nav
                      aria-label="Encuadres de la maqueta"
                      className={`maps3d-scenes flex items-center gap-2 min-w-0 overflow-x-auto no-scrollbar ${
                        viewMode === 'assembled' || viewMode === 'exploded' ? 'pointer-events-auto' : 'pointer-events-none'
                      }`}
                    >
                      {(
                        [
                          { id: 'iso', label: 'Isométrica' },
                          { id: 'south', label: 'Frontal' },
                          { id: 'north', label: 'El Ávila' },
                          { id: 'west', label: 'Oeste' },
                          { id: 'east', label: 'Este' },
                          { id: 'top', label: 'Planta' },
                        ] as const
                      ).map((cam) => {
                        const isActive = cameraView === cam.id && !isRotating;
                        return (
                          <button
                            key={cam.id}
                            onClick={() => setCameraPreset(cam.id)}
                            aria-pressed={isActive}
                            className={`shrink-0 h-10 px-4 rounded-full text-[13px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                              isActive
                                ? 'bg-[#FAF8F5] text-[#14120E] font-semibold'
                                : 'bg-[#14120E]/75 backdrop-blur-md border border-white/15 text-[#EFEBE0] hover:text-white hover:border-white/35'
                            }`}
                          >
                            {cam.label}
                          </button>
                        );
                      })}

                      <span className="shrink-0 w-px h-6 bg-white/15 mx-1" aria-hidden="true" />

                      <button
                        onClick={() => persistWorkspaceNow(true)}
                        title="Guardar esta cámara, estrato e iluminación para continuar aquí al volver"
                        className={`shrink-0 h-10 pl-3.5 pr-4 rounded-full text-[13px] flex items-center gap-2 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                          saveToastVisible
                            ? 'bg-emerald-600 text-white font-semibold'
                            : 'bg-[#14120E]/75 backdrop-blur-md border border-[#C9A86A]/50 text-[#EFEBE0] hover:text-white hover:border-[#C9A86A]'
                        }`}
                      >
                        {saveToastVisible ? (
                          <>
                            <Check className="w-4 h-4" aria-hidden="true" />
                            <span>Guardado{lastSavedLabel ? ` · ${lastSavedLabel}` : ''}</span>
                          </>
                        ) : (
                          <>
                            <BookmarkCheck className="w-4 h-4 text-[#C9A86A]" aria-hidden="true" />
                            <span>Guardar aquí</span>
                          </>
                        )}
                      </button>
                    </nav>
                  </div>

                  {/* Floating AI Advisor Button */}
                  <div className={`absolute bottom-4 right-4 z-40 pointer-events-auto transition-opacity duration-300 ${(viewMode !== 'assembled' && viewMode !== 'exploded') || isChatOpen ? "opacity-0 pointer-events-none" : "opacity-100"}`}>
                    <button
                      onClick={() => setIsChatOpen(true)}
                      className="bg-white/85 backdrop-blur-2xl hover:bg-white text-[#1B1813] shadow-[0_12px_36px_rgba(27,24,19,0.15)] border border-white/80 rounded-full px-3.5 sm:px-4 py-2 flex items-center gap-2.5 sm:gap-3 transition-all cursor-pointer group hover:scale-102 active:scale-98"
                      title="Abrir Chatbot / Agente IA con el contexto de este piso"
                    >
                      <div className="w-7 h-7 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.06)] border border-black/[0.04] flex items-center justify-center shrink-0">
                        <MessageSquare className="w-3.5 h-3.5 text-[#8C7452]" />
                      </div>
                      <div className="flex flex-col text-left leading-tight pr-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-semibold text-xs text-[#1B1813]">Asesor</span>
                          <span className="relative flex h-1.5 w-1.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                          </span>
                        </div>
                        <span className="font-meta text-[10px] text-[#8C8678] tracking-wider uppercase truncate max-w-[130px]">{selectedUnit.level}</span>
                      </div>
                    </button>
                  </div>
                </div>

              </div>
            </div>

            {/* AI Chatbot Overlay - Root Level in Modal */}
            <AIChatbot 
              isOpen={isChatOpen} 
              onClose={() => setIsChatOpen(false)} 
              selectedUnit={selectedUnit} 
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
