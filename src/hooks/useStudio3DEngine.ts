import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from '../components/modals/3d/three';
import { UnitData } from '../types/brand';
import { UNITS_DATA } from '../data/brandData';
import type { StudioSphericalState } from './useMaps3DGeodeticConfig';
import {
  createArchitecturalEnvironmentMap,
  UnitMeshRegistry,
  SolarTimeMode,
} from '../components/modals/3d/ArchitecturalScene';
import { createAltamiraModelContext } from '../components/modals/3d/AltamiraModelContext';
import { applyStudioSky } from '../components/modals/3d/studioSky';
import { loadArchitecturalBuilding } from '../components/modals/3d/ArchitecturalModelLoader';
import type { HqRenderer } from '../components/modals/3d/hqRender';
import {
  createProgressive3DAssetPipeline,
  yieldToMainThread,
  ProgressiveLoadStageInfo,
  Progressive3DPipelineInstance,
} from '../components/modals/3d/Progressive3DAssetPipeline';
import {
  applyStudioComposition,
  applyStudioPresetToControls,
  applyUnitFocusToControls,
  createInitialStudioControlsState,
  DEFAULT_ZOOM,
  EXPOSURE_BY_SOLAR_MODE,
  FLOOR_FOCUS_Y,
  formatSavedTimeLabel,
  getUnitFloorFilter,
  MAX_PAN,
  MAX_ZOOM,
  MIN_ZOOM,
  SavedStudioWorkspace,
  STUDIO_GUIDED_TOUR_STOPS,
  STUDIO_WORKSPACE_STORAGE_KEY,
  StudioCameraView,
  StudioControlsState,
  StudioFloorFilter,
  StudioViewMode,
} from '../components/modals/3d/studioWorkspace';

function getLevelKeyForUnitId(unitId: string): 'pb' | 'p2' | 'p3' | 'mirador' {
  if (unitId.startsWith('jardin')) return 'pb';
  if (unitId.includes('-02-')) return 'p2';
  if (unitId.includes('-03-')) return 'p3';
  return 'mirador';
}

const _calloutScratch = new THREE.Vector3();
const _invLevelMatScratch = new THREE.Matrix4();
const _meshLocalMatScratch = new THREE.Matrix4();
const _meshBoxScratch = new THREE.Box3();
const _unitBoxScratch = new THREE.Box3();
const _boxCenterScratch = new THREE.Vector3();
const _boxSizeScratch = new THREE.Vector3();

function reportStudioException(error: unknown, boundary: string, tags?: Record<string, string>) {
  if (!import.meta.env.VITE_SENTRY_DSN) return;
  void import('../services/errorMonitoring').then(({ captureHandledException }) => {
    captureHandledException(error, { boundary, tags });
  });
}

function reportStudioTelemetry(
  message: string,
  level: 'info' | 'warning' | 'error',
  extra?: Record<string, unknown>
) {
  if (!import.meta.env.VITE_SENTRY_DSN) return;
  void import('../services/errorMonitoring').then(({ captureTelemetryMessage }) => {
    captureTelemetryMessage(message, level, extra);
  });
}

interface UseStudio3DEngineParams {
  isOpen: boolean;
  onClose: () => void;
  selectedUnit: UnitData;
  onSelectUnit: (unit: UnitData) => void;
  viewMode: StudioViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<StudioViewMode>>;
  initialSaved: SavedStudioWorkspace | null;
  onUserInteract?: () => void;
}

export function useStudio3DEngine({
  isOpen,
  onClose,
  selectedUnit,
  onSelectUnit,
  viewMode,
  setViewMode,
  initialSaved,
  onUserInteract,
}: UseStudio3DEngineParams) {
  const mountRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const compassRef = useRef<SVGSVGElement | null>(null);
  const explodedCalloutRefs = useRef<
    Record<'pb' | 'p2' | 'p3' | 'mirador', HTMLButtonElement | null>
  >({
    pb: null,
    p2: null,
    p3: null,
    mirador: null,
  });

  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [isTourActive, setIsTourActive] = useState<boolean>(false);
  const [tourStepIndex, setTourStepIndex] = useState<number>(0);
  const [activeFloorFilter, setActiveFloorFilter] = useState<StudioFloorFilter>(
    () => initialSaved?.activeFloorFilter ?? 'ALL'
  );
  const [cameraView, setCameraView] = useState<StudioCameraView>(
    () => initialSaved?.cameraView ?? 'iso'
  );
  const [solarTimeMode, setSolarTimeMode] = useState<SolarTimeMode>(
    () => initialSaved?.solarTimeMode ?? 'morning'
  );
  const [interactionTool, setInteractionTool] = useState<'orbit' | 'pan'>('orbit');
  const [saveToastVisible, setSaveToastVisible] = useState<boolean>(false);
  const [lastSavedLabel, setLastSavedLabel] = useState<string | null>(() =>
    formatSavedTimeLabel(initialSaved?.savedAt)
  );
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
    stageLabel: 'Preparando maqueta arquitectónica',
    technicalDetail: 'Calibrando óptica y entorno de Altamira…',
    gpuCompressionFormat: 'KTX2',
    vramReductionPercent: 0,
    isBuildingInteractive: false,
  });
  const [retryKey, setRetryKey] = useState<number>(0);
  const [isAvilaDebug, setIsAvilaDebug] = useState<boolean>(false);

  const interactionToolRef = useRef<'orbit' | 'pan'>('orbit');
  useEffect(() => {
    interactionToolRef.current = interactionTool;
  }, [interactionTool]);

  const isAvilaDebugRef = useRef<boolean>(false);
  useEffect(() => {
    isAvilaDebugRef.current = isAvilaDebug;
  }, [isAvilaDebug]);

  const saveTimerRef = useRef<number | null>(null);
  const saveToastTimerRef = useRef<number | null>(null);

  const onCloseRef = useRef(onClose);
  const onSelectUnitRef = useRef(onSelectUnit);
  const onUserInteractRef = useRef(onUserInteract);
  useEffect(() => {
    onCloseRef.current = onClose;
    onSelectUnitRef.current = onSelectUnit;
    onUserInteractRef.current = onUserInteract;
  }, [onClose, onSelectUnit, onUserInteract]);

  const needsRenderRef = useRef<boolean>(true);
  const requestRender = useCallback(() => {
    needsRenderRef.current = true;
  }, []);

  const viewModeRef = useRef(viewMode);
  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  const hoveredUnitIdRef = useRef<string | null>(null);
  const isRotatingRef = useRef<boolean>(false);
  useEffect(() => {
    isRotatingRef.current = isRotating;
  }, [isRotating]);

  const isTourActiveRef = useRef<boolean>(false);
  const tourTimerRef = useRef<number | null>(null);
  useEffect(() => {
    isTourActiveRef.current = isTourActive;
  }, [isTourActive]);

  const solarModeRef = useRef<SolarTimeMode>('morning');
  useEffect(() => {
    solarModeRef.current = solarTimeMode;
  }, [solarTimeMode]);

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

  // Three.js scene & pipeline refs
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const pmremGenRef = useRef<THREE.PMREMGenerator | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const updateLightingModeRef = useRef<((mode: SolarTimeMode, immediate?: boolean) => void) | null>(null);
  const transitionStepRef = useRef<((mode: SolarTimeMode, deltaFactor?: number) => boolean) | null>(null);
  const updateEnvMapRef = useRef<((mode: SolarTimeMode) => void) | null>(null);
  const updateContextSolarModeRef = useRef<
    ((mode: SolarTimeMode, deltaFactor?: number, cameraPosition?: THREE.Vector3) => void) | null
  >(null);
  const setAvilaDebugModeRef = useRef<((enabled: boolean) => void) | null>(null);
  const getAvilaFurthestDistanceRef = useRef<((cameraPosition: THREE.Vector3) => number) | null>(null);
  const progressivePipelineRef = useRef<Progressive3DPipelineInstance | null>(null);

  const unitMeshesRef = useRef<UnitMeshRegistry>({});
  const levelGroupsRef = useRef<{ [key: string]: THREE.Group }>({});
  const connectionLinesGroupRef = useRef<THREE.Group | null>(null);
  const buildingRootRef = useRef<THREE.Group | null>(null);
  const altamiraContextGroupRef = useRef<THREE.Group | null>(null);
  const selectedFrameRef = useRef<THREE.LineSegments | null>(null);
  const hoverFrameRef = useRef<THREE.LineSegments | null>(null);

  const controlsStateRef = useRef<StudioControlsState>(
    createInitialStudioControlsState(initialSaved)
  );

  const mouseCoordsRef = useRef<{ clientX: number; clientY: number; dirty: boolean }>({
    clientX: 0,
    clientY: 0,
    dirty: false,
  });

  const getStudioCameraSnapshot = useCallback((): StudioSphericalState => {
    return {
      rotationX: controlsStateRef.current.rotationX,
      rotationY: controlsStateRef.current.rotationY,
      zoom: controlsStateRef.current.zoom,
    };
  }, []);

  const restoreControlsFromSaved = useCallback(
    (saved: SavedStudioWorkspace) => {
      const ctrl = controlsStateRef.current;
      ctrl.rotationX = saved.camera.rotationX;
      ctrl.targetRotationX = saved.camera.rotationX;
      ctrl.rotationY = saved.camera.rotationY;
      ctrl.targetRotationY = saved.camera.rotationY;
      ctrl.zoom = saved.camera.zoom;
      ctrl.targetZoom = saved.camera.zoom;
      ctrl.panX = saved.camera.panX;
      ctrl.targetPanX = saved.camera.panX;
      ctrl.panZ = saved.camera.panZ;
      ctrl.targetPanZ = saved.camera.panZ;
      ctrl.currentLookAtY = saved.camera.lookAtY;
      ctrl.targetLookAtY = saved.camera.lookAtY;
      setCameraView(saved.cameraView);
      setSolarTimeMode(saved.solarTimeMode);
      setActiveFloorFilter(saved.activeFloorFilter);
      setLastSavedLabel(formatSavedTimeLabel(saved.savedAt));
      requestRender();
    },
    [requestRender]
  );

  const persistWorkspaceNow = useCallback((showFeedback = false) => {
    if (typeof window === 'undefined') return;
    const ctrl = controlsStateRef.current;
    const modeToSave: SavedStudioWorkspace['viewMode'] = viewModeRef.current;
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
      setLastSavedLabel(formatSavedTimeLabel(nowIso));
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

  // Guardar automáticamente al cambiar pestaña, vista, iluminación, estrato o al cerrar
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

  // Sync explosion target and auto-frame level separation when viewMode changes
  useEffect(() => {
    const ctrl = controlsStateRef.current;
    ctrl.targetExplosion = viewMode === 'exploded' ? 1.0 : 0.0;
    if (viewMode === 'exploded' && !isTourActiveRef.current) {
      ctrl.targetZoom = Math.max(ctrl.targetZoom, 132);
      ctrl.targetLookAtY = 17.5;
      requestRender();
    } else if (viewMode === 'assembled') {
      requestRender();
    }
    if ((viewMode === 'floorplan' || viewMode === 'maps3d') && isTourActiveRef.current) {
      isTourActiveRef.current = false;
      setIsTourActive(false);
      if (tourTimerRef.current) {
        window.clearTimeout(tourTimerRef.current);
        tourTimerRef.current = null;
      }
    }
  }, [viewMode, requestRender]);

  // Sync Lighting Mode & Environment Reflections (Morning / Golden Hour / Night)
  useEffect(() => {
    if (updateLightingModeRef.current) {
      updateLightingModeRef.current(solarTimeMode);
    }
    if (updateEnvMapRef.current) {
      updateEnvMapRef.current(solarTimeMode);
    }
    if (sceneRef.current) {
      applyStudioSky(sceneRef.current, solarTimeMode);
    }
    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
    requestRender();
  }, [solarTimeMode, requestRender]);

  // Filter Floor Visibility and Non-Destructive GLB / Procedural Unit Highlighting
  useEffect(() => {
    const groups = levelGroupsRef.current;
    if (!groups) return;

    if (groups.sotano) groups.sotano.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'PB';
    if (groups.pb) groups.pb.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'PB';
    if (groups.p2) groups.p2.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'P2';
    if (groups.p3) groups.p3.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'P3';
    if (groups.mirador) groups.mirador.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'MIRADOR';
    if (groups.pergola) groups.pergola.visible = activeFloorFilter === 'ALL' || activeFloorFilter === 'MIRADOR';

    const updateFrameHighlight = (
      frame: THREE.LineSegments | null,
      targetUnitId: string | null,
      pad = 0.22
    ) => {
      if (!frame) return;
      if (!targetUnitId || !unitMeshesRef.current?.[targetUnitId]?.length) {
        frame.visible = false;
        return;
      }
      const levelKey = getLevelKeyForUnitId(targetUnitId);
      const targetGroup = groups[levelKey];
      if (!targetGroup || !targetGroup.visible) {
        frame.visible = false;
        return;
      }

      targetGroup.updateWorldMatrix(true, true);
      _invLevelMatScratch.copy(targetGroup.matrixWorld).invert();
      _unitBoxScratch.makeEmpty();

      for (const mesh of unitMeshesRef.current[targetUnitId]) {
        if (!mesh.geometry) continue;
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        if (!mesh.geometry.boundingBox) continue;
        mesh.updateWorldMatrix(true, false);
        _meshLocalMatScratch.multiplyMatrices(_invLevelMatScratch, mesh.matrixWorld);
        _meshBoxScratch.copy(mesh.geometry.boundingBox).applyMatrix4(_meshLocalMatScratch);
        _unitBoxScratch.union(_meshBoxScratch);
      }

      if (_unitBoxScratch.isEmpty()) {
        frame.visible = false;
        return;
      }

      _unitBoxScratch.expandByScalar(pad);
      _unitBoxScratch.getCenter(_boxCenterScratch);
      _unitBoxScratch.getSize(_boxSizeScratch);

      if (frame.parent !== targetGroup) {
        targetGroup.add(frame);
      }
      frame.position.copy(_boxCenterScratch);
      frame.scale.set(
        Math.max(0.5, _boxSizeScratch.x),
        Math.max(0.5, _boxSizeScratch.y),
        Math.max(0.5, _boxSizeScratch.z)
      );
      frame.visible = true;
    };

    // Los recuadros de líneas alrededor de la residencia seleccionada / bajo el cursor se retiraron:
    // cortaban la arquitectura como una caja de alambre. La identificación queda en la ficha y el
    // tooltip. (updateFrameHighlight se conserva por si se recupera un resaltado más sutil.)
    void updateFrameHighlight;
    if (selectedFrameRef.current) selectedFrameRef.current.visible = false;
    if (hoverFrameRef.current) hoverFrameRef.current.visible = false;

    if (unitMeshesRef.current) {
      (Object.entries(unitMeshesRef.current) as [string, THREE.Mesh[]][]).forEach(([unitId, meshes]) => {
        const isSelected = unitId === selectedUnit.id;
        const isHovered = unitId === hoveredUnitId;

        meshes.forEach((mesh) => {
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
            mat.emissive.setHex(0xc9a86a);
            mat.emissiveIntensity = solarTimeMode === 'night' ? 0.75 : 0.45;
          } else if (isHovered) {
            if (mesh.userData.origColor !== undefined) {
              mat.color.setHex(mesh.userData.origColor);
            }
            mat.emissive.setHex(0x8c7452);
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

    if (rendererRef.current) {
      rendererRef.current.shadowMap.needsUpdate = true;
    }
    requestRender();
  }, [selectedUnit, hoveredUnitId, activeFloorFilter, solarTimeMode, isSceneReady, requestRender]);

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
    applyStudioSky(scene, solarModeRef.current);
    sceneRef.current = scene;

    // 2. CAMERA
    camera = new THREE.PerspectiveCamera(38, width / height, 0.5, 5000);
    applyStudioComposition(camera, width);
    camera.position.set(0, 20, DEFAULT_ZOOM);
    cameraRef.current = camera;

    // 3. RENDERER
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
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: isDesktopDevice ? 'high-performance' : 'default',
        precision: isSoftwareGl ? 'mediump' : 'highp',
        stencil: false,
        depth: true,
        failIfMajorPerformanceCaveat: false,
      });
      renderer.debug.checkShaderErrors = false;
      renderer.setSize(width, height);
      renderer.setPixelRatio(optimalPixelRatio);
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = !isSoftwareGl;
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = EXPOSURE_BY_SOLAR_MODE.morning;
      renderer.transmissionResolutionScale = 0.5;
      rendererRef.current = renderer;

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
      reportStudioException(e, 'Architectural3DModal.WebGLRenderer', { fallback: 'vector' });
      setHasWebGLError(true);
      setIsSceneReady(true);
      return;
    }

    let hq: HqRenderer | null = null;
    let hqTornDown = false;
    const wantsHq =
      (!isSoftwareGl && isDesktopDevice) || new URLSearchParams(window.location.search).has('hq');
    if (wantsHq && scene && camera) {
      const hqRenderer = renderer;
      const hqScene = scene;
      const hqCamera = camera;
      import('../components/modals/3d/hqRender')
        .then(({ createHqRenderer }) => {
          if (hqTornDown) return;
          hq = createHqRenderer(hqRenderer, hqScene, hqCamera, width, height);
          if (import.meta.env.DEV) console.info('[Estudio 3D] render de calidad en reposo (GTAO) activo');
          needsRenderRef.current = true;
        })
        .catch((err) => console.warn('Render de calidad no disponible:', err));
    }

    // 4. ENVIRONMENT MAP & IBL GENERATOR
    const pmremGen = new THREE.PMREMGenerator(renderer);
    pmremGen.compileEquirectangularShader();
    pmremGenRef.current = pmremGen;

    const envMapCache = new Map<SolarTimeMode, THREE.Texture>();
    const getOrCreateEnvMap = (mode: SolarTimeMode): THREE.Texture | null => {
      const existing = envMapCache.get(mode);
      if (existing) return existing;
      try {
        const envTex = createArchitecturalEnvironmentMap(mode);
        // Mismo tamaño que los HDRI (1024×512): el mapa PMREM resultante tiene igual resolución y
        // al pasar del cielo procedural al HDRI no se recompilan todos los shaders de la escena.
        const src = envTex.image as HTMLCanvasElement;
        const scaled = document.createElement('canvas');
        scaled.width = 1024;
        scaled.height = 512;
        scaled.getContext('2d')?.drawImage(src, 0, 0, scaled.width, scaled.height);
        const scaledTex = new THREE.CanvasTexture(scaled);
        scaledTex.mapping = envTex.mapping;
        scaledTex.colorSpace = envTex.colorSpace;
        const renderTarget = pmremGen.fromEquirectangular(scaledTex);
        envMapCache.set(mode, renderTarget.texture);
        envTex.dispose();
        scaledTex.dispose();
        return renderTarget.texture;
      } catch (err) {
        console.warn('Failed to generate env map for mode:', mode, err);
        return null;
      }
    };

    // Cielos HDRI reales (Poly Haven, CC0) para los reflejos de vidrio, perfiles y agua. Mientras
    // se descargan (o si fallan) se usa el mapa procedural; la noche se queda con el procedural.
    const HDRI_BY_MODE: Partial<Record<SolarTimeMode, string>> = {
      morning: '/env/sky_morning_1k.hdr',
      golden: '/env/sky_golden_1k.hdr',
    };
    const HDRI_INTENSITY: Record<SolarTimeMode, number> = { morning: 0.85, golden: 0.75, night: 0.55 };
    const hdriCache = new Map<SolarTimeMode, THREE.Texture>();
    const hdriPending = new Set<SolarTimeMode>();
    const loadHdri = (mode: SolarTimeMode) => {
      const url = HDRI_BY_MODE[mode];
      if (!url || hdriCache.has(mode) || hdriPending.has(mode)) return;
      hdriPending.add(mode);
      import('three/examples/jsm/loaders/HDRLoader.js')
        .then(({ HDRLoader }) => new HDRLoader().loadAsync(url))
        .then((hdr) => {
          if (isEnvDisposed || !scene) return;
          const rt = pmremGen.fromEquirectangular(hdr);
          hdr.dispose();
          hdriCache.set(mode, rt.texture);
          if (solarModeRef.current === mode) {
            scene.environment = rt.texture;
            scene.environmentIntensity = HDRI_INTENSITY[mode];
            needsRenderRef.current = true;
          }
        })
        .catch((err) => console.warn('HDRI no disponible, se mantiene el cielo procedural:', err))
        .finally(() => hdriPending.delete(mode));
    };
    let isEnvDisposed = false;

    const updateEnvMap = (mode: SolarTimeMode) => {
      if (!scene) return;
      const hdri = hdriCache.get(mode);
      if (hdri) {
        scene.environment = hdri;
        scene.environmentIntensity = HDRI_INTENSITY[mode];
        return;
      }
      const cached = getOrCreateEnvMap(mode);
      if (cached) {
        scene.environment = cached;
        scene.environmentIntensity = mode === 'morning' ? 0.95 : mode === 'golden' ? 0.7 : 0.55;
      }
      loadHdri(mode);
    };
    updateEnvMapRef.current = updateEnvMap;
    updateEnvMap(solarModeRef.current);

    let contextRecoveryTimer: number | null = null;

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      reportStudioTelemetry('WebGL context lost in Architectural3DModal', 'warning', {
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

    // 5. PROGRESSIVE DRACO + KTX2 ASSET PIPELINE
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
      stageLabel: 'Preparando maqueta arquitectónica',
      technicalDetail: 'Calibrando óptica y entorno de Altamira…',
      gpuCompressionFormat: assetPipeline.gpuCompressionFormat,
      vramReductionPercent: isMobileDevice ? 68 : 42,
      isBuildingInteractive: false,
    });

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    const allSelectableMeshes: THREE.Mesh[] = [];

    let isDisposed = false;
    // Mientras los shaders se compilan en paralelo (KHR_parallel_shader_compile) no se dibuja:
    // el primer cuadro ya no congela la página ~18 s compilando ~80 programas de golpe.
    let isCompilingShaders = false;
    let isProgressiveLoadComplete = false;
    let warmupFrameId: number | null = null;

    const runProgressiveLoad = async () => {
      await yieldToMainThread();
      if (isDisposed || !scene || !camera || !renderer) return;

      setProgressiveStage((prev) => ({
        ...prev,
        stageIndex: 2,
        progressPercent: 28,
        stageLabel: 'Cargando volumetría y acabados',
        technicalDetail: 'Integrando niveles, terrazas y materialidad…',
      }));

      const {
        buildingRoot,
        unitMeshesMap,
        levelGroups,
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
            technicalDetail: `Integrando geometría de la maqueta: ${Math.round(ratio * 100)}%`,
          }));
        },
      });

      if (isDisposed || !scene || !camera || !renderer) return;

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
      updateLightingModeRef.current = updateLightingMode;
      transitionStepRef.current = transitionStep;

      // Marcos arquitectónicos no destructivos para selección y hover sobre mallas GLB compartidas
      const unitUnitCube = new THREE.BoxGeometry(1, 1, 1);
      const sharedEdgesGeo = new THREE.EdgesGeometry(unitUnitCube);
      unitUnitCube.dispose();

      const selectedFrame = new THREE.LineSegments(
        sharedEdgesGeo,
        new THREE.LineBasicMaterial({
          color: 0xc9a86a,
          transparent: true,
          opacity: 0.92,
          depthTest: true,
        })
      );
      selectedFrame.name = 'SelectedResidenceFrame';
      selectedFrame.visible = false;
      selectedFrame.renderOrder = 25;
      selectedFrameRef.current = selectedFrame;

      const hoverFrame = new THREE.LineSegments(
        sharedEdgesGeo,
        new THREE.LineBasicMaterial({
          color: 0xfaf8f5,
          transparent: true,
          opacity: 0.48,
          depthTest: true,
        })
      );
      hoverFrame.name = 'HoverResidenceFrame';
      hoverFrame.visible = false;
      hoverFrame.renderOrder = 24;
      hoverFrameRef.current = hoverFrame;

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

      isCompilingShaders = true;
      try {
        await renderer.compileAsync(scene, camera);
      } catch (err) {
        console.warn('[Estudio 3D] compilación anticipada de shaders no disponible:', err);
      } finally {
        isCompilingShaders = false;
      }
      if (isDisposed || !scene || !camera || !renderer) return;

      needsRenderRef.current = true;
      setIsSceneReady(true);

      await yieldToMainThread();
      if (isDisposed || !scene || !camera || !renderer) return;

      setProgressiveStage((prev) => ({
        ...prev,
        stageIndex: 3,
        progressPercent: 76,
        stageLabel: 'Integrando entorno de El Ávila',
        technicalDetail: 'Posicionando topografía y contexto urbano…',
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

      if (!isRealGLBModel && fallbackMaterials) {
        setProgressiveStage((prev) => ({
          ...prev,
          stageIndex: 4,
          progressPercent: 86,
          stageLabel: 'Refinando acabados e iluminación',
          technicalDetail: 'Ajustando reflejos y texturas minerales…',
          isBuildingInteractive: true,
        }));

        await assetPipeline.transcodeMaterialsToKTX2(
          fallbackMaterials,
          (completed, total) => {
            if (isDisposed) return;
            const pct = Math.min(96, 82 + Math.round((completed / Math.max(1, total)) * 14));
            setProgressiveStage((prev) => ({
              ...prev,
              progressPercent: pct,
              technicalDetail: `Refinando materiales arquitectónicos: ${completed}/${total}`,
            }));
          }
        );
      }

      if (isDisposed || !scene || !camera || !renderer) return;
      needsRenderRef.current = true;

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
            stageLabel: 'Maqueta arquitectónica lista',
            technicalDetail: 'Ocho residencias listas para explorar',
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

    const applyScreenPan = (deltaX: number, deltaY: number) => {
      const ctrl = controlsStateRef.current;
      const panScale = Math.max(0.035, ctrl.zoom * 0.00145);
      const yaw = ctrl.rotationY;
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

    let clickStartX = 0;
    let clickStartY = 0;

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const cancelActiveTourFromScene = () => {
      if (isTourActiveRef.current) {
        isTourActiveRef.current = false;
        setIsTourActive(false);
        if (tourTimerRef.current) {
          window.clearTimeout(tourTimerRef.current);
          tourTimerRef.current = null;
        }
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button') || (e.target as HTMLElement)?.closest('.hotspot-badge')) return;
      onUserInteractRef.current?.();
      cancelActiveTourFromScene();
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
            setIsRotating(false);
            applyUnitFocusToControls(controlsStateRef.current, found);
            if (activeFloorFilterRef.current !== 'ALL') {
              setActiveFloorFilter(getUnitFloorFilter(found));
            }
            requestRender();
            scheduleWorkspaceSave();
          }
        }
      } else {
        scheduleWorkspaceSave();
      }
    };

    const onDoubleClick = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button') || (e.target as HTMLElement)?.closest('.hotspot-badge')) return;
      const hit = getRaycastResult(e.clientX, e.clientY);
      if (!hit) return;
      cancelActiveTourFromScene();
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
      onUserInteractRef.current?.();
      cancelActiveTourFromScene();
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

    const getTouchDistance = (t1: Touch, t2: Touch) => {
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      return Math.sqrt(dx * dx + dy * dy);
    };

    const onTouchStart = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest('button') || (e.target as HTMLElement)?.closest('.hotspot-badge')) return;
      onUserInteractRef.current?.();
      cancelActiveTourFromScene();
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
      applyStudioComposition(camera, w);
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

    // ANIMATION LOOP
    let lastTime = performance.now();
    let lowFpsFrames = 0;
    let highFpsFrames = 0;
    let isDegraded = false;

    const SETTLE_FRAMES = 24;
    const IDLE_ANIMATED_INTERVAL_MS = 66;
    let settleFrames = SETTLE_FRAMES;
    let lastRenderTime = 0;
    let renderedPrevFrame = false;

    const animate = () => {
      animationFrameRef.current = requestAnimationFrame(animate);

      if (viewModeRef.current === 'floorplan' || viewModeRef.current === 'maps3d') {
        renderedPrevFrame = false;
        return;
      }
      if (isCompilingShaders) return;

      const currentTime = performance.now();
      const deltaTime = currentTime - lastTime;
      lastTime = currentTime;
      const measureFps = renderedPrevFrame && isProgressiveLoadComplete && deltaTime <= 250;

      if (!measureFps) {
        // sin muestra válida
      } else if (!isDegraded) {
        if (deltaTime > 85) {
          lowFpsFrames++;
        } else {
          lowFpsFrames = Math.max(0, lowFpsFrames - 1);
        }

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

      const isExploding =
        Math.abs(controlsStateRef.current.targetExplosion - controlsStateRef.current.currentExplosion) > 0.001;
      if (renderer && renderer.shadowMap.enabled) {
        if (isExploding || isLightingTransitioning) {
          renderer.shadowMap.needsUpdate = true;
        }
      }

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

      // Proyección GPU-light de etiquetas de estrato en modo Por Niveles (sin re-renders ni allocations)
      const calloutKeys: ReadonlyArray<'pb' | 'p2' | 'p3' | 'mirador'> = ['pb', 'p2', 'p3', 'mirador'];
      const showCallouts =
        viewModeRef.current === 'exploded' &&
        activeFloorFilterRef.current === 'ALL' &&
        exp > 0.25 &&
        Boolean(mountRef.current);
      if (showCallouts && mountRef.current) {
        const rectW = mountRef.current.clientWidth || 800;
        const rectH = mountRef.current.clientHeight || 500;
        const baseYByLevel: Record<'pb' | 'p2' | 'p3' | 'mirador', number> = {
          pb: 4.5,
          p2: 10.2,
          p3: 14.5,
          mirador: 20.5,
        };
        for (let idx = 0; idx < calloutKeys.length; idx++) {
          const levelKey = calloutKeys[idx];
          const el = explodedCalloutRefs.current[levelKey];
          const grp = groups?.[levelKey];
          if (!el || !grp || !grp.visible) {
            if (el) {
              el.style.opacity = '0';
              el.style.pointerEvents = 'none';
            }
            continue;
          }
          _calloutScratch.set(22, baseYByLevel[levelKey] + grp.position.y, 0);
          _calloutScratch.project(camera);
          if (_calloutScratch.z > 1 || _calloutScratch.z < -1) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            continue;
          }
          const rawX = (_calloutScratch.x * 0.5 + 0.5) * rectW;
          const rawY = (-_calloutScratch.y * 0.5 + 0.5) * rectH;
          const clampedX = Math.max(14, Math.min(rectW - 156, rawX));
          const clampedY = Math.max(46, Math.min(rectH - 104, rawY));
          el.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0)`;
          el.style.opacity = String(Math.min(1, Math.max(0, (exp - 0.25) / 0.45)));
          el.style.pointerEvents = 'auto';
        }
      } else {
        for (let idx = 0; idx < calloutKeys.length; idx++) {
          const el = explodedCalloutRefs.current[calloutKeys[idx]];
          if (el && el.style.opacity !== '0') {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          }
        }
      }

      if (getAvilaFurthestDistanceRef.current && isSceneMoving) {
        const maxDist = getAvilaFurthestDistanceRef.current(camera.position);
        const dynamicFar = maxDist * 1.5;
        if (Math.abs(camera.far - dynamicFar) > 0.5) {
          camera.far = dynamicFar;
          camera.updateProjectionMatrix();
        }
      }

      if (mouseCoordsRef.current.dirty && !controlsStateRef.current.isDragging) {
        mouseCoordsRef.current.dirty = false;
        const hitUnitId = getRaycastHit(mouseCoordsRef.current.clientX, mouseCoordsRef.current.clientY);
        const hoverChanged = hitUnitId !== hoveredUnitIdRef.current;

        if (hoverChanged) {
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
          if (hq && !isActive && !isDegraded) hq.render();
          else renderer.render(scene, camera);
        }
      } catch (renderError) {
        console.warn('Render frame skipped:', renderError);
      }
      if (settleFrames > 0) settleFrames--;
      lastRenderTime = currentTime;
      renderedPrevFrame = isActive || settleFrames > 0;
    };

    animate();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') {
        cancelActiveTourFromScene();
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
        cancelActiveTourFromScene();
        e.preventDefault();
        requestRender();
        scheduleWorkspaceSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      isDisposed = true;
      isEnvDisposed = true;
      cancelActiveTourFromScene();
      selectedFrameRef.current = null;
      hoverFrameRef.current = null;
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
          hdriCache.forEach((tex) => tex.dispose());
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
  }, [isOpen, retryKey, persistWorkspaceNow, scheduleWorkspaceSave, requestRender]);

  const stopTour = useCallback(() => {
    isTourActiveRef.current = false;
    setIsTourActive(false);
    if (tourTimerRef.current) {
      window.clearTimeout(tourTimerRef.current);
      tourTimerRef.current = null;
    }
  }, []);

  const goToTourStep = useCallback(
    (stepIdx: number, autoAdvance = true) => {
      const len = STUDIO_GUIDED_TOUR_STOPS.length;
      const safeIdx = ((stepIdx % len) + len) % len;
      const stop = STUDIO_GUIDED_TOUR_STOPS[safeIdx];

      if (tourTimerRef.current) {
        window.clearTimeout(tourTimerRef.current);
        tourTimerRef.current = null;
      }

      isTourActiveRef.current = true;
      setIsTourActive(true);
      setTourStepIndex(safeIdx);
      setIsRotating(false);
      setActiveFloorFilter('ALL');
      if (viewModeRef.current === 'floorplan' || viewModeRef.current === 'maps3d') {
        setViewMode('assembled');
      }

      const ctrl = controlsStateRef.current;
      ctrl.targetRotationX = stop.rotationX;
      ctrl.targetRotationY = stop.rotationY;
      ctrl.targetZoom = stop.zoom;
      ctrl.targetPanX = 0;
      ctrl.targetPanZ = 0;
      ctrl.targetLookAtY = stop.lookAtY;

      setSolarTimeMode(stop.solarMode);

      if (stop.unitId) {
        const targetUnit = UNITS_DATA.find((u) => u.id === stop.unitId);
        if (targetUnit) onSelectUnitRef.current(targetUnit);
      }

      requestRender();

      if (autoAdvance && typeof window !== 'undefined') {
        tourTimerRef.current = window.setTimeout(() => {
          goToTourStep(safeIdx + 1, true);
        }, stop.durationMs);
      }
    },
    [requestRender, setViewMode]
  );

  const toggleTour = useCallback(() => {
    if (isTourActiveRef.current) {
      stopTour();
    } else {
      goToTourStep(0, true);
    }
  }, [stopTour, goToTourStep]);

  const selectUnitAndFocus = useCallback(
    (unit: UnitData) => {
      stopTour();
      setIsRotating(false);
      onSelectUnitRef.current(unit);
      applyUnitFocusToControls(controlsStateRef.current, unit);
      if (activeFloorFilterRef.current !== 'ALL') {
        setActiveFloorFilter(getUnitFloorFilter(unit));
      }
      requestRender();
      scheduleWorkspaceSave();
    },
    [stopTour, requestRender, scheduleWorkspaceSave]
  );

  const toggleIsolateSelectedLevel = useCallback(
    (unit: UnitData) => {
      stopTour();
      const unitLevel = getUnitFloorFilter(unit);
      const nextFilter: StudioFloorFilter =
        activeFloorFilterRef.current === unitLevel ? 'ALL' : unitLevel;
      setActiveFloorFilter(nextFilter);
      controlsStateRef.current.targetLookAtY = FLOOR_FOCUS_Y[nextFilter];
      requestRender();
      scheduleWorkspaceSave();
    },
    [stopTour, requestRender, scheduleWorkspaceSave]
  );

  const handleToggleAvilaDebug = useCallback(() => {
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
  }, [requestRender]);

  const setCameraPreset = useCallback(
    (preset: StudioCameraView) => {
      stopTour();
      setCameraView(preset);
      setIsRotating(false);
      applyStudioPresetToControls(
        controlsStateRef.current,
        preset,
        activeFloorFilterRef.current
      );
      requestRender();
      scheduleWorkspaceSave();
    },
    [stopTour, requestRender, scheduleWorkspaceSave]
  );

  const handleSelectFloorFilter = useCallback(
    (floorId: StudioFloorFilter) => {
      stopTour();
      setActiveFloorFilter(floorId);
      controlsStateRef.current.targetLookAtY = FLOOR_FOCUS_Y[floorId];
      requestRender();
      scheduleWorkspaceSave();
    },
    [stopTour, requestRender, scheduleWorkspaceSave]
  );

  const handleShiftPivotHeight = useCallback(
    (deltaY: number) => {
      stopTour();
      controlsStateRef.current.targetLookAtY = Math.max(
        0,
        Math.min(32, controlsStateRef.current.targetLookAtY + deltaY)
      );
      requestRender();
      scheduleWorkspaceSave();
    },
    [stopTour, requestRender, scheduleWorkspaceSave]
  );

  const handleZoomChange = useCallback(
    (delta: number) => {
      stopTour();
      controlsStateRef.current.targetZoom = Math.max(
        MIN_ZOOM,
        Math.min(MAX_ZOOM, controlsStateRef.current.targetZoom + delta)
      );
      requestRender();
      scheduleWorkspaceSave();
    },
    [stopTour, requestRender, scheduleWorkspaceSave]
  );

  const handleAlignNorth = useCallback(() => {
    stopTour();
    controlsStateRef.current.targetRotationY = 0;
    setIsRotating(false);
    requestRender();
    scheduleWorkspaceSave();
  }, [stopTour, requestRender, scheduleWorkspaceSave]);

  const handleResetView = useCallback(() => {
    stopTour();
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
  }, [stopTour, setCameraPreset, setViewMode]);

  const handleRetryWebGL = useCallback(() => {
    setHasWebGLError(false);
    setRetryKey((k) => k + 1);
  }, []);

  return {
    mountRef,
    tooltipRef,
    compassRef,
    explodedCalloutRefs,
    isRotating,
    setIsRotating,
    isTourActive,
    tourStepIndex,
    startTour: () => goToTourStep(0, true),
    stopTour,
    toggleTour,
    goToTourStep,
    selectUnitAndFocus,
    toggleIsolateSelectedLevel,
    activeFloorFilter,
    cameraView,
    solarTimeMode,
    setSolarTimeMode,
    interactionTool,
    setInteractionTool,
    saveToastVisible,
    lastSavedLabel,
    hoverTooltip,
    hasWebGLError,
    isSceneReady,
    progressiveStage,
    isAvilaDebug,
    getStudioCameraSnapshot,
    restoreControlsFromSaved,
    persistWorkspaceNow,
    handleToggleAvilaDebug,
    setCameraPreset,
    handleSelectFloorFilter,
    handleShiftPivotHeight,
    handleZoomChange,
    handleAlignNorth,
    handleResetView,
    handleRetryWebGL,
  };
}
