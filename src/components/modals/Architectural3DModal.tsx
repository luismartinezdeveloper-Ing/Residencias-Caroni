import React, { useCallback, useEffect, useMemo, useRef, useState, Suspense, lazy } from 'react';
import { useIntl } from 'react-intl';
import { motion, AnimatePresence } from 'motion/react';
import { UnitData } from '../../types/brand';
import { UNITS_DATA } from '../../data/brandData';
import { SilentErrorBoundary } from '../ui/SilentErrorBoundary';
import { useModalA11y } from '../../hooks/useModalA11y';
import {
  useMaps3DGeodeticConfig,
  type StudioSphericalState,
} from '../../hooks/useMaps3DGeodeticConfig';
import {
  VoiceNavigationController,
  VoiceNavigationCommand,
  VoiceFeedback,
} from '../../utils/voiceNavigationController';
import { trackConversionEvent } from '../../services/analyticsService';
import { useStudio3DEngine } from '../../hooks/useStudio3DEngine';
import { Studio3DHeader } from './3d/Studio3DHeader';
import { Studio2DFloorPlanOverlay, Studio3DViewportOverlays } from './3d/Studio3DOverlays';
import { FacadeLoadingBackdrop } from './3d/FacadeLoadingBackdrop';
import {
  loadSavedStudioWorkspace,
  SavedStudioWorkspace,
  StudioPrimaryViewMode,
  StudioViewMode,
  VALID_VIEW_MODES,
} from './3d/studioWorkspace';

const GoogleMaps3DSiteView = lazy(() =>
  import('./3d/GoogleMaps3DSiteView').then((m) => ({ default: m.GoogleMaps3DSiteView }))
);

const AIChatbot = lazy(() =>
  import('./AIChatbot').then((m) => ({ default: m.AIChatbot }))
);

const STUDIO_HINT_KEY = 'caroni_studio3d_hint_dismissed_v1';

interface Architectural3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedUnit: UnitData;
  onSelectUnit: (unit: UnitData) => void;
  initialViewMode?: StudioPrimaryViewMode;
  onRequestVisit?: (unit: UnitData) => void;
  onlyMaps3D?: boolean;
}

export const Architectural3DModal: React.FC<Architectural3DModalProps> = ({
  isOpen,
  onClose,
  selectedUnit,
  onSelectUnit,
  initialViewMode = 'assembled',
  onRequestVisit,
  onlyMaps3D = import.meta.env.PROD,
}) => {
  const intl = useIntl();
  // Foco atrapado, devolución del foco y scroll bloqueado (en prod solo Entorno 3D gestiona Escape aquí)
  const dialogRef = useModalA11y<HTMLDivElement>(isOpen, onClose, { escape: onlyMaps3D });

  const initialSavedRef = useRef<SavedStudioWorkspace | null>(loadSavedStudioWorkspace());
  const sanitizedInitial: StudioPrimaryViewMode = onlyMaps3D
    ? 'maps3d'
    : typeof initialViewMode === 'string' &&
        VALID_VIEW_MODES.includes(initialViewMode as StudioPrimaryViewMode)
      ? initialViewMode
      : 'assembled';

  const [viewMode, setViewMode] = useState<StudioViewMode>(() => {
    if (onlyMaps3D) return 'maps3d';
    if (sanitizedInitial !== 'assembled') return sanitizedInitial;
    return initialSavedRef.current?.viewMode ?? sanitizedInitial;
  });
  const effectiveViewMode: StudioViewMode = onlyMaps3D ? 'maps3d' : viewMode;

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [planType, setPlanType] = useState<'Social' | 'Privada'>('Social');
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);
  const [hasOpenedChat, setHasOpenedChat] = useState<boolean>(false);

  const [studioCameraSnapshot, setStudioCameraSnapshot] = useState<StudioSphericalState | undefined>(
    undefined
  );

  // Voice Navigation State
  const voiceControllerRef = useRef<VoiceNavigationController | null>(null);
  const [isVoiceListening, setIsVoiceListening] = useState<boolean>(false);
  const [isVoiceSupported, setIsVoiceSupported] = useState<boolean>(false);
  const [voiceFeedback, setVoiceFeedback] = useState<VoiceFeedback | null>(null);
  const [lastVoiceCommand, setLastVoiceCommand] = useState<VoiceNavigationCommand | null>(null);

  const isCoarsePointer = useMemo(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches,
    []
  );
  const [showGestureHint, setShowGestureHint] = useState<boolean>(false);

  const dismissGestureHint = useCallback(() => {
    setShowGestureHint(false);
    try {
      window.localStorage.setItem(STUDIO_HINT_KEY, '1');
    } catch {
      // Ignorar entornos sin almacenamiento disponible
    }
  }, []);

  const engine = useStudio3DEngine({
    isOpen: isOpen && !onlyMaps3D,
    onClose,
    selectedUnit,
    onSelectUnit,
    viewMode: effectiveViewMode,
    setViewMode,
    initialSaved: initialSavedRef.current,
    onUserInteract: dismissGestureHint,
  });

  useEffect(() => {
    if (!isOpen || onlyMaps3D || !engine.isSceneReady) return;
    let dismissed = false;
    try {
      dismissed = window.localStorage.getItem(STUDIO_HINT_KEY) === '1';
    } catch {
      dismissed = false;
    }
    if (dismissed) return;
    setShowGestureHint(true);
    const timer = window.setTimeout(() => {
      dismissGestureHint();
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [isOpen, onlyMaps3D, engine.isSceneReady, dismissGestureHint]);

  const onSelectUnitRef = useRef(onSelectUnit);
  const selectedUnitIdRef = useRef(selectedUnit.id);
  useEffect(() => {
    onSelectUnitRef.current = onSelectUnit;
    selectedUnitIdRef.current = selectedUnit.id;
  }, [onSelectUnit, selectedUnit.id]);

  // Restaurar espacio de trabajo guardado al abrir el modal
  const { restoreControlsFromSaved, getStudioCameraSnapshot } = engine;
  useEffect(() => {
    if (!isOpen) return;
    const saved = loadSavedStudioWorkspace();
    if (onlyMaps3D) {
      setViewMode('maps3d');
    } else if (sanitizedInitial !== 'assembled') {
      setViewMode(sanitizedInitial);
    } else if (saved?.viewMode) {
      setViewMode(saved.viewMode);
    }
    if (saved) {
      restoreControlsFromSaved(saved);
      if (saved.selectedUnitId && saved.selectedUnitId !== selectedUnitIdRef.current) {
        const restoredUnit = UNITS_DATA.find((u) => u.id === saved.selectedUnitId);
        if (restoredUnit) onSelectUnitRef.current(restoredUnit);
      }
    }
  }, [isOpen, onlyMaps3D, sanitizedInitial, restoreControlsFromSaved]);

  // Capturar ángulo actual al entrar en Maps 3D y registrar analítica
  useEffect(() => {
    if (effectiveViewMode === 'maps3d' && !onlyMaps3D) {
      setStudioCameraSnapshot(getStudioCameraSnapshot());
    }
    if (isOpen) {
      trackConversionEvent('model_3d_view_mode', {
        mode: effectiveViewMode,
        unitId: selectedUnit.id,
      });
    }
  }, [effectiveViewMode, onlyMaps3D, isOpen, selectedUnit.id, getStudioCameraSnapshot]);

  const maps3dGeodeticConfig = useMaps3DGeodeticConfig({
    cameraView: engine.cameraView,
    studioRotation: studioCameraSnapshot,
    selectedUnitOrientation: selectedUnit.orientation,
  });

  const lastTrackedUnitIdRef = useRef<string>(selectedUnit.id);
  useEffect(() => {
    if (isOpen && selectedUnit?.id && lastTrackedUnitIdRef.current !== selectedUnit.id) {
      lastTrackedUnitIdRef.current = selectedUnit.id;
      trackConversionEvent('unit_selected', {
        unitId: selectedUnit.id,
        level: selectedUnit.level,
      });
    }
  }, [isOpen, selectedUnit]);

  const voiceActionsRef = useRef({
    setCameraPreset: engine.setCameraPreset,
    handleZoomChange: engine.handleZoomChange,
    handleResetView: engine.handleResetView,
    setSolarTimeMode: engine.setSolarTimeMode,
    setIsRotating: engine.setIsRotating,
    selectUnitAndFocus: engine.selectUnitAndFocus,
  });
  useEffect(() => {
    voiceActionsRef.current = {
      setCameraPreset: engine.setCameraPreset,
      handleZoomChange: engine.handleZoomChange,
      handleResetView: engine.handleResetView,
      setSolarTimeMode: engine.setSolarTimeMode,
      setIsRotating: engine.setIsRotating,
      selectUnitAndFocus: engine.selectUnitAndFocus,
    };
  }, [
    engine.setCameraPreset,
    engine.handleZoomChange,
    engine.handleResetView,
    engine.setSolarTimeMode,
    engine.setIsRotating,
    engine.selectUnitAndFocus,
  ]);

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
        const actions = voiceActionsRef.current;

        if (cmd.type === 'SET_VIEW_MODE') {
          if (!onlyMaps3D) {
            setViewMode(cmd.mode);
          }
        } else if (cmd.type === 'SET_SOLAR_MODE') {
          actions.setSolarTimeMode(cmd.mode);
        } else if (cmd.type === 'SET_CAMERA_VIEW') {
          actions.setCameraPreset(cmd.view);
        } else if (cmd.type === 'TOGGLE_ROTATION') {
          actions.setIsRotating((prev) => (cmd.state !== undefined ? cmd.state : !prev));
        } else if (cmd.type === 'ZOOM') {
          if (cmd.direction === 'in') {
            actions.handleZoomChange(-15);
          } else if (cmd.direction === 'out') {
            actions.handleZoomChange(15);
          } else {
            actions.handleResetView();
          }
        } else if (cmd.type === 'RESET_VIEW') {
          actions.handleResetView();
        } else if (cmd.type === 'OPEN_ADVISOR') {
          setHasOpenedChat(true);
          setIsChatOpen(true);
        } else if (cmd.type === 'SELECT_UNIT') {
          const found = UNITS_DATA.find((u) => u.id === cmd.unitId);
          if (found) {
            actions.selectUnitAndFocus(found);
          }
        }
      },
    });

    return () => {
      controller.destroy();
    };
  }, [isOpen, onlyMaps3D]);

  // Strict mutual exclusion: stop 3D Voice HUD when AI Chatbot opens
  useEffect(() => {
    if (isChatOpen && voiceControllerRef.current) {
      voiceControllerRef.current.stopListening();
    }
  }, [isChatOpen]);

  const handleToggleVoiceControl = () => {
    voiceControllerRef.current?.toggleListening();
  };

  const handleOpenChat = () => {
    setHasOpenedChat(true);
    setIsChatOpen(true);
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0A0908]/85 backdrop-blur-xl p-0 sm:p-4 md:p-6 cursor-default"
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={intl.formatMessage({ id: 'studio3d.dialogLabel' })}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full bg-[#14120E] text-[#FAF8F5] shadow-[0_30px_90px_rgba(0,0,0,0.8)] flex flex-col overflow-hidden transition-all duration-300 ${
              isFullscreen
                ? 'h-[100dvh] max-h-none w-screen max-w-none m-0 border-none rounded-none'
                : 'w-full h-[100dvh] sm:h-full max-w-[1800px] border-0 sm:border sm:border-[#C9A86A]/30 rounded-none sm:rounded-3xl'
            }`}
          >
            <Studio3DHeader
              viewMode={effectiveViewMode}
              onSelectViewMode={(mode) => {
                if (!onlyMaps3D) setViewMode(mode);
              }}
              isVoiceListening={isVoiceListening}
              isVoiceSupported={isVoiceSupported}
              voiceFeedback={voiceFeedback}
              lastVoiceCommand={lastVoiceCommand}
              onToggleVoiceControl={handleToggleVoiceControl}
              isAvilaDebug={engine.isAvilaDebug}
              onToggleAvilaDebug={engine.handleToggleAvilaDebug}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
              onClose={onClose}
              onlyMaps3D={onlyMaps3D}
            />

            <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 relative min-h-0 overflow-y-auto lg:overflow-hidden">
              <div className="col-span-1 lg:col-span-12 relative h-full min-h-[340px] bg-transparent shrink-0 overflow-hidden">
                <AnimatePresence>
                  {!onlyMaps3D && effectiveViewMode === 'floorplan' && (
                    <Studio2DFloorPlanOverlay
                      selectedUnit={selectedUnit}
                      onSelectUnit={onSelectUnit}
                      planType={planType}
                      onChangePlanType={setPlanType}
                    />
                  )}

                  {effectiveViewMode === 'maps3d' && (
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
                            <FacadeLoadingBackdrop
                              title={intl.formatMessage({ id: 'studio3d.mapsLoading' })}
                              footerLabel="RESIDENCIAS CARONÍ · ALTAMIRA"
                            />
                          }
                        >
                          <GoogleMaps3DSiteView
                            geodeticConfig={maps3dGeodeticConfig}
                            solarTimeMode={engine.solarTimeMode}
                            onSelectSolarMode={engine.setSolarTimeMode}
                            onSwitchToStudio3D={() => {
                              if (!onlyMaps3D) setViewMode('assembled');
                            }}
                            onSwitchToFloorPlan={() => {
                              if (!onlyMaps3D) setViewMode('floorplan');
                            }}
                            allowStudioSwitch={!onlyMaps3D}
                            onClose={onClose}
                          />
                        </Suspense>
                      </SilentErrorBoundary>
                    </motion.div>
                  )}
                </AnimatePresence>

                {!onlyMaps3D && (
                  <Studio3DViewportOverlays
                    mountRef={engine.mountRef}
                    tooltipRef={engine.tooltipRef}
                    compassRef={engine.compassRef}
                    explodedCalloutRefs={engine.explodedCalloutRefs}
                    viewMode={effectiveViewMode}
                    hasWebGLError={engine.hasWebGLError}
                    onRetryWebGL={engine.handleRetryWebGL}
                    isSceneReady={engine.isSceneReady}
                    progressiveStage={engine.progressiveStage}
                    hoverTooltip={engine.hoverTooltip}
                    activeFloorFilter={engine.activeFloorFilter}
                    onSelectFloorFilter={engine.handleSelectFloorFilter}
                    selectedUnit={selectedUnit}
                    onSelectUnit={onSelectUnit}
                    onSelectUnitAndFocus={engine.selectUnitAndFocus}
                    onToggleIsolateLevel={engine.toggleIsolateSelectedLevel}
                    onSwitchToFloorPlan={() => setViewMode('floorplan')}
                    onRequestVisit={onRequestVisit}
                    cameraView={engine.cameraView}
                    onSelectCameraPreset={engine.setCameraPreset}
                    solarTimeMode={engine.solarTimeMode}
                    onSelectSolarMode={engine.setSolarTimeMode}
                    isRotating={engine.isRotating}
                    onToggleRotating={() => engine.setIsRotating((prev) => !prev)}
                    isTourActive={engine.isTourActive}
                    tourStepIndex={engine.tourStepIndex}
                    onToggleTour={engine.toggleTour}
                    onSelectTourStep={(idx) => engine.goToTourStep(idx, true)}
                    onStopTour={engine.stopTour}
                    interactionTool={engine.interactionTool}
                    onToggleInteractionTool={() =>
                      engine.setInteractionTool((prev) => (prev === 'pan' ? 'orbit' : 'pan'))
                    }
                    onShiftPivotHeight={engine.handleShiftPivotHeight}
                    onZoomChange={engine.handleZoomChange}
                    onAlignNorth={engine.handleAlignNorth}
                    isAvilaDebug={engine.isAvilaDebug}
                    onToggleAvilaDebug={engine.handleToggleAvilaDebug}
                    saveToastVisible={engine.saveToastVisible}
                    lastSavedLabel={engine.lastSavedLabel}
                    onPersistWorkspace={() => engine.persistWorkspaceNow(true)}
                    isChatOpen={isChatOpen}
                    onOpenChat={handleOpenChat}
                    showGestureHint={showGestureHint}
                    isCoarsePointer={isCoarsePointer}
                    onDismissGestureHint={dismissGestureHint}
                  />
                )}
              </div>
            </div>

            {hasOpenedChat && (
              <SilentErrorBoundary>
                <Suspense fallback={null}>
                  <AIChatbot
                    isOpen={isChatOpen}
                    onClose={() => setIsChatOpen(false)}
                    selectedUnit={selectedUnit}
                  />
                </Suspense>
              </SilentErrorBoundary>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
