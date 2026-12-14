import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  Box,
  Building2,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Focus,
  Hand,
  HelpCircle,
  LayoutGrid,
  MessageSquare,
  Minus,
  Moon,
  Mountain,
  Play,
  Plus,
  RotateCw,
  Sparkles,
  Square,
  Sun,
  Sunrise,
  Sunset,
  X,
  type LucideIcon,
} from 'lucide-react';
import { UnitData } from '../../../types/brand';
import { UNITS_DATA } from '../../../data/brandData';
import { ArchitecturalElevation } from '../../ui/drawings/ArchitecturalElevation';
import { FloorPlanSchema } from '../../ui/drawings/FloorPlanSchema';
import type { SolarTimeMode } from './ArchitecturalScene';
import type { ProgressiveLoadStageInfo } from './Progressive3DAssetPipeline';
import { FacadeLoadingBackdrop } from './FacadeLoadingBackdrop';
import {
  STUDIO_GUIDED_TOUR_STOPS,
  type StudioCameraView,
  type StudioFloorFilter,
  type StudioViewMode,
} from './studioWorkspace';
import { StudioUnitInspectorCard } from './StudioUnitInspectorCard';
import {
  LIQUID_GLASS_BTN_ACTIVE_BRONZE,
  LIQUID_GLASS_BTN_ACTIVE_INK,
  LIQUID_GLASS_BTN_INACTIVE,
  LIQUID_GLASS_BTN_SUBTLE_SURFACE,
  LIQUID_GLASS_DIVIDER_H,
  LIQUID_GLASS_DOCK_SURFACE,
} from './liquidGlassTokens';

interface Studio2DFloorPlanOverlayProps {
  selectedUnit: UnitData;
  onSelectUnit: (unit: UnitData) => void;
  planType: 'Social' | 'Privada';
  onChangePlanType: (plan: 'Social' | 'Privada') => void;
}

export const Studio2DFloorPlanOverlay: React.FC<Studio2DFloorPlanOverlayProps> = ({
  selectedUnit,
  onSelectUnit,
  planType,
  onChangePlanType,
}) => {
  const intl = useIntl();

  return (
    <motion.div
      key="2d-view"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="absolute inset-0 z-20 bg-[#FAF9F6] flex flex-col pt-[calc(env(safe-area-inset-top)+4.25rem)] sm:pt-[76px] pb-6 px-4 sm:px-10 lg:px-16 overflow-y-auto"
    >
      {/* Selector directo de las 8 residencias */}
      <div className="max-w-4xl mx-auto w-full mb-4 z-30 pointer-events-auto">
        <div className="text-center font-meta text-[10px] tracking-[0.18em] uppercase text-[#8C7452] mb-2">
          {intl.formatMessage({ id: 'studio3d.floorplan.selectUnitLabel' })}
        </div>
        <div
          role="group"
          aria-label={intl.formatMessage({ id: 'studio3d.floorplan.selectUnitLabel' })}
          className="flex flex-wrap items-center justify-center gap-1.5"
        >
          {UNITS_DATA.map((unit) => {
            const isActive = unit.id === selectedUnit.id;
            return (
              <button
                key={unit.id}
                type="button"
                onClick={() => {
                  onSelectUnit(unit);
                  onChangePlanType('Social');
                }}
                aria-pressed={isActive}
                className={`font-meta text-[10px] px-3 py-1.5 rounded-full whitespace-nowrap transition-colors cursor-pointer min-h-[30px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                  isActive
                    ? 'bg-[#1B1813] text-[#FAF8F5] border-[#1B1813] font-semibold shadow-2xs'
                    : 'bg-white text-[#1B1813] border-[#C9C4B5] hover:border-[#8C7452] hover:text-[#8C7452]'
                }`}
              >
                {unit.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selector de planta Social / Privada para unidades dúplex */}
      <div className="flex justify-center mb-5 z-30 pointer-events-auto relative">
        <div className="flex items-center border border-[#1B1813] bg-white p-1 rounded-full shadow-sm overflow-x-auto max-w-full">
          {selectedUnit.typology !== 'Residencia' ? (
            <>
              <button
                type="button"
                onClick={() => onChangePlanType('Social')}
                className={`font-meta text-[10px] px-3.5 sm:px-4.5 py-1.5 rounded-full whitespace-nowrap transition-colors cursor-pointer min-h-[30px] flex items-center justify-center ${
                  planType === 'Social'
                    ? 'bg-[#1B1813] text-[#EFEBE0] font-semibold shadow-2xs'
                    : 'text-[#1B1813] hover:text-[#8C7452] hover:bg-[#FAF9F6]'
                }`}
              >
                {intl.formatMessage({
                  id:
                    selectedUnit.typology === 'Jardín'
                      ? 'studio3d.floorplan.jardinSocial'
                      : 'studio3d.floorplan.phSocial',
                })}
              </button>
              <button
                type="button"
                onClick={() => onChangePlanType('Privada')}
                className={`font-meta text-[10px] px-3.5 sm:px-4.5 py-1.5 rounded-full whitespace-nowrap transition-colors cursor-pointer min-h-[30px] flex items-center justify-center ${
                  planType === 'Privada'
                    ? 'bg-[#1B1813] text-[#EFEBE0] font-semibold shadow-2xs'
                    : 'text-[#1B1813] hover:text-[#8C7452] hover:bg-[#FAF9F6]'
                }`}
              >
                {intl.formatMessage({
                  id:
                    selectedUnit.typology === 'Jardín'
                      ? 'studio3d.floorplan.jardinPrivate'
                      : 'studio3d.floorplan.phPrivate',
                })}
              </button>
            </>
          ) : (
            <span className="font-meta text-[10px] px-3.5 sm:px-4.5 py-1.5 rounded-full whitespace-nowrap bg-[#1B1813] text-[#EFEBE0] font-semibold min-h-[30px] flex items-center justify-center">
              {intl.formatMessage({ id: 'studio3d.floorplan.singleLevel' })}
            </span>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto w-full flex-1 flex flex-col justify-center my-auto">
        <FloorPlanSchema
          typology={selectedUnit.typology as 'Jardín' | 'Residencia' | 'Mirador'}
          orientation={selectedUnit.orientation as 'Norte' | 'Sur'}
          planType={planType}
        />
      </div>
    </motion.div>
  );
};

interface Studio3DViewportOverlaysProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  compassRef: React.RefObject<SVGSVGElement | null>;
  explodedCalloutRefs: React.RefObject<
    Record<'pb' | 'p2' | 'p3' | 'mirador', HTMLButtonElement | null>
  >;
  viewMode: StudioViewMode;
  hasWebGLError: boolean;
  onRetryWebGL: () => void;
  isSceneReady: boolean;
  progressiveStage: ProgressiveLoadStageInfo;
  hoverTooltip: { unit: UnitData; x: number; y: number } | null;
  activeFloorFilter: StudioFloorFilter;
  onSelectFloorFilter: (floorId: StudioFloorFilter) => void;
  selectedUnit: UnitData;
  onSelectUnit: (unit: UnitData) => void;
  onSelectUnitAndFocus: (unit: UnitData) => void;
  onToggleIsolateLevel: (unit: UnitData) => void;
  onSwitchToFloorPlan: () => void;
  onRequestVisit?: (unit: UnitData) => void;
  cameraView: StudioCameraView;
  onSelectCameraPreset: (preset: StudioCameraView) => void;
  solarTimeMode: SolarTimeMode;
  onSelectSolarMode: (mode: SolarTimeMode) => void;
  isRotating: boolean;
  onToggleRotating: () => void;
  isTourActive: boolean;
  tourStepIndex: number;
  onToggleTour: () => void;
  onSelectTourStep: (stepIndex: number) => void;
  onStopTour: () => void;
  interactionTool: 'orbit' | 'pan';
  onToggleInteractionTool: () => void;
  onShiftPivotHeight: (deltaY: number) => void;
  onZoomChange: (delta: number) => void;
  onAlignNorth: () => void;
  isAvilaDebug: boolean;
  onToggleAvilaDebug: () => void;
  saveToastVisible: boolean;
  lastSavedLabel: string | null;
  onPersistWorkspace: () => void;
  isChatOpen: boolean;
  onOpenChat: () => void;
  showGestureHint: boolean;
  isCoarsePointer: boolean;
  onDismissGestureHint: () => void;
}

const FLOOR_OPTIONS: ReadonlyArray<{
  id: StudioFloorFilter;
  labelId: string;
  detailId: string | null;
}> = [
  { id: 'ALL', labelId: 'studio3d.floors.all', detailId: null },
  { id: 'PB', labelId: 'studio3d.floors.pb', detailId: 'studio3d.floors.twoLevels' },
  { id: 'P2', labelId: 'studio3d.floors.p2', detailId: 'studio3d.floors.oneLevel' },
  { id: 'P3', labelId: 'studio3d.floors.p3', detailId: 'studio3d.floors.oneLevel' },
  { id: 'MIRADOR', labelId: 'studio3d.floors.mirador', detailId: 'studio3d.floors.twoLevels' },
];

const CAMERA_PRESETS: ReadonlyArray<{
  id: StudioCameraView;
  labelId: string;
  icon: LucideIcon;
}> = [
  { id: 'iso', labelId: 'studio3d.presets.iso', icon: Box },
  { id: 'south', labelId: 'studio3d.presets.south', icon: Building2 },
  { id: 'north', labelId: 'studio3d.presets.north', icon: Mountain },
  { id: 'west', labelId: 'studio3d.presets.west', icon: Sunset },
  { id: 'east', labelId: 'studio3d.presets.east', icon: Sunrise },
  { id: 'top', labelId: 'studio3d.presets.top', icon: LayoutGrid },
];

const SOLAR_MODES: ReadonlyArray<{
  id: SolarTimeMode;
  titleId: string;
  icon: LucideIcon;
}> = [
  { id: 'morning', titleId: 'studio3d.solar.morning.title', icon: Sun },
  { id: 'golden', titleId: 'studio3d.solar.golden.title', icon: Sparkles },
  { id: 'night', titleId: 'studio3d.solar.night.title', icon: Moon },
];

const HERO_GLASS_DOCK =
  'bg-[#0D0B09]/80 backdrop-blur-xl border border-[#C9A86A]/40 shadow-[0_12px_32px_rgba(0,0,0,0.6)]';
const HERO_GLASS_BTN_ACTIVE =
  'bg-[#C9A86A] text-[#070706] border border-[#E5C98E] font-bold shadow-[0_4px_16px_rgba(201,168,106,0.45)]';
const HERO_GLASS_BTN_INACTIVE =
  'text-[#FAF9F6] hover:text-white hover:bg-white/16 border border-transparent hover:border-white/25';

const EXPLODED_CALLOUT_ITEMS: ReadonlyArray<{
  levelKey: 'pb' | 'p2' | 'p3' | 'mirador';
  floorFilter: Exclude<StudioFloorFilter, 'ALL'>;
  labelId: string;
}> = [
  { levelKey: 'mirador', floorFilter: 'MIRADOR', labelId: 'studio3d.exploded.mirador' },
  { levelKey: 'p3', floorFilter: 'P3', labelId: 'studio3d.exploded.p3' },
  { levelKey: 'p2', floorFilter: 'P2', labelId: 'studio3d.exploded.p2' },
  { levelKey: 'pb', floorFilter: 'PB', labelId: 'studio3d.exploded.pb' },
];

export const Studio3DViewportOverlays: React.FC<Studio3DViewportOverlaysProps> = ({
  mountRef,
  tooltipRef,
  compassRef,
  explodedCalloutRefs,
  viewMode,
  hasWebGLError,
  onRetryWebGL,
  isSceneReady,
  progressiveStage,
  hoverTooltip,
  activeFloorFilter,
  onSelectFloorFilter,
  selectedUnit,
  onSelectUnit,
  onSelectUnitAndFocus,
  onToggleIsolateLevel,
  onSwitchToFloorPlan,
  onRequestVisit,
  cameraView,
  onSelectCameraPreset,
  solarTimeMode,
  onSelectSolarMode,
  isRotating,
  onToggleRotating,
  isTourActive,
  tourStepIndex,
  onToggleTour,
  onSelectTourStep,
  onStopTour,
  interactionTool,
  onToggleInteractionTool,
  onShiftPivotHeight,
  onZoomChange,
  onAlignNorth,
  isAvilaDebug,
  onToggleAvilaDebug,
  saveToastVisible,
  lastSavedLabel,
  onPersistWorkspace,
  isChatOpen,
  onOpenChat,
  showGestureHint,
  isCoarsePointer,
  onDismissGestureHint,
}) => {
  const intl = useIntl();
  const [isHelpOpen, setIsHelpOpen] = useState<boolean>(false);
  const [isBottomDockOpen, setIsBottomDockOpen] = useState<boolean>(false);
  const is3DVisible = viewMode === 'assembled' || viewMode === 'exploded';
  // Sin WebGL se muestra la elevación 2D de respaldo, que sí necesita los controles.
  const areControlsVisible = isSceneReady || hasWebGLError;
  const localeTag = intl.locale === 'en' ? 'en-US' : 'es-VE';

  const stageNum = Math.max(1, Math.min(5, progressiveStage.stageIndex));
  const loaderLabel = intl.formatMessage({ id: `studio3d.loader.stage${stageNum}.label` });
  const loaderDetail = intl.formatMessage({ id: `studio3d.loader.stage${stageNum}.detail` });
  const activeTourStop = isTourActive ? STUDIO_GUIDED_TOUR_STOPS[tourStepIndex] : null;

  return (
    <div
      className={`absolute inset-0 transition-opacity duration-500 ${
        is3DVisible ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
      }`}
    >
      {hasWebGLError ? (
        <div className="w-full h-full p-4 sm:p-6 flex flex-col justify-between overflow-y-auto bg-transparent">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C9C4B5] pb-2">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#8C7452]" />
              <span className="font-meta text-[10px] text-[#1B1813] font-semibold">
                {intl.formatMessage({ id: 'studio3d.fallback.title' })}
              </span>
            </div>
            <button
              type="button"
              onClick={onRetryWebGL}
              className="btn-apple btn-apple-ink font-meta text-[10px] px-3 py-1"
            >
              {intl.formatMessage({ id: 'studio3d.fallback.retry' })}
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

          {/* Etiquetas de estrato proyectadas en vista Por Niveles */}
          {EXPLODED_CALLOUT_ITEMS.map(({ levelKey, floorFilter, labelId }) => (
            <button
              key={levelKey}
              ref={(el) => {
                if (explodedCalloutRefs.current) {
                  explodedCalloutRefs.current[levelKey] = el;
                }
              }}
              type="button"
              onClick={() => onSelectFloorFilter(floorFilter)}
              style={{ opacity: 0, pointerEvents: 'none', top: 0, left: 0 }}
              className={`absolute z-20 rounded-full px-3.5 py-1.5 text-[11px] font-medium hover:bg-white transition-opacity duration-200 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_DOCK_SURFACE}`}
            >
              {intl.formatMessage({ id: labelId })}
            </button>
          ))}

          <p className="hidden sm:block absolute left-3 bottom-2 z-10 pointer-events-none select-none font-mono text-[10px] text-[#EFEBE0]/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]">
            {intl.formatMessage({ id: 'studio3d.attribution' })}
          </p>

          {/* Misma cortina que el Entorno 3D: cubre los controles y se desvanece al estar lista la escena */}
          <FacadeLoadingBackdrop
            title={loaderLabel}
            subtitle={loaderDetail}
            progressPercent={progressiveStage.progressPercent}
            footerLabel={`${intl.formatMessage({ id: 'studio3d.loader.brandFooter' })} · ${progressiveStage.progressPercent}%`}
            hidden={isSceneReady}
            fadeOutOnReady
            className="z-[35]"
          />

          {isSceneReady && progressiveStage.progressPercent < 100 && (
            <div className={`absolute top-[98px] sm:top-[68px] right-3 z-20 pointer-events-none rounded-2xl px-3.5 py-2 flex items-center gap-2.5 ${LIQUID_GLASS_DOCK_SURFACE}`}>
              <div className="w-2.5 h-2.5 rounded-full border border-[#8C7452]/35 border-t-[#8C7452] animate-spin" />
              <div className="flex flex-col">
                <span className="font-meta text-[9px] tracking-[0.14em] uppercase text-[#1B1813] font-semibold">
                  {loaderLabel} ({progressiveStage.progressPercent}%)
                </span>
                <span className="text-[11px] text-[#75603F]">
                  {loaderDetail}
                </span>
              </div>
            </div>
          )}
        </>
      )}

      {hoverTooltip && (
        <div
          ref={tooltipRef}
          style={{
            left: `${Math.min(hoverTooltip.x + 14, (mountRef.current?.clientWidth || 600) - 200)}px`,
            top: `${Math.max(hoverTooltip.y - 50, 15)}px`,
          }}
          className={`absolute z-30 pointer-events-none rounded-2xl px-3.5 py-2.5 animate-in fade-in zoom-in-95 duration-150 ${LIQUID_GLASS_DOCK_SURFACE}`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="font-display text-xs text-[#1B1813] font-semibold">
              {hoverTooltip.unit.name}
            </span>
            <span className="font-mono text-[10px] text-[#75603F] font-bold">
              {hoverTooltip.unit.level}
            </span>
          </div>
          <div className="font-mono text-[10px] tabular-nums text-[#5A554A] font-medium mt-0.5">
            {hoverTooltip.unit.totalArea.toLocaleString(localeTag, { minimumFractionDigits: 2 })} m² ·{' '}
            {intl.formatMessage(
              { id: 'studio3d.unitCard.rooms' },
              { count: hoverTooltip.unit.rooms }
            )}
          </div>
        </div>
      )}

      {/* Controles y paneles: aparecen con un fundido cuando la escena está lista, como en el Entorno 3D */}
      <div
        className={`transition-opacity duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          areControlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!areControlsVisible}
        inert={!areControlsVisible}
      >
      {/* Columna izquierda combinada: Ficha Activa + Selector 8 Residencias + Estratos (sin colisión vertical) */}
      <div
        className={`absolute left-3 top-[98px] sm:left-5 sm:top-[68px] z-30 pointer-events-none flex flex-col gap-2 max-h-[calc(100%-10.5rem)] sm:max-h-[calc(100%-8.5rem)] overflow-y-auto no-scrollbar transition-[opacity,translate] duration-300 ${
          is3DVisible ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-6'
        }`}
      >
        <div className={is3DVisible ? 'pointer-events-auto' : 'pointer-events-none'}>
          <StudioUnitInspectorCard
            selectedUnit={selectedUnit}
            activeFloorFilter={activeFloorFilter}
            onSelectUnitAndFocus={onSelectUnitAndFocus}
            onToggleIsolateLevel={onToggleIsolateLevel}
            onSwitchToFloorPlan={onSwitchToFloorPlan}
            onRequestVisit={onRequestVisit}
          />
        </div>

        <nav
          aria-label={intl.formatMessage({ id: 'studio3d.floors.aria' })}
          className={is3DVisible ? 'pointer-events-auto' : 'pointer-events-none'}
        >
          <div className={`w-[144px] sm:w-[176px] rounded-2xl sm:rounded-3xl p-1.5 ${LIQUID_GLASS_DOCK_SURFACE}`}>
            <h3 className="px-2.5 pt-1 pb-1.5 font-mono text-[10px] tracking-[0.16em] uppercase font-semibold text-[#75603F] leading-none">
              {intl.formatMessage({ id: 'studio3d.floors.title' })}
            </h3>
            <div className={`${LIQUID_GLASS_DIVIDER_H} mb-1`} aria-hidden="true" />
            <ul className="flex flex-col gap-0.5">
              {FLOOR_OPTIONS.map((f) => {
                const isActive = activeFloorFilter === f.id;
                return (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => onSelectFloorFilter(f.id)}
                      aria-pressed={isActive}
                      className={`w-full h-8 sm:h-9 px-2.5 rounded-full flex items-center justify-between gap-2 text-left text-[11px] sm:text-[11.5px] cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                        isActive ? LIQUID_GLASS_BTN_ACTIVE_INK : LIQUID_GLASS_BTN_INACTIVE
                      }`}
                    >
                      <span className="truncate">{intl.formatMessage({ id: f.labelId })}</span>
                      {f.detailId && (
                        <span
                          className={`hidden sm:inline font-mono text-[9.5px] shrink-0 ${
                            isActive ? 'text-[#FAF9F6]/70' : 'text-[#5A554A]/80'
                          }`}
                        >
                          {intl.formatMessage({ id: f.detailId })}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </div>

      {/* Tarjeta flotante de Recorrido Guiado Arquitectónico */}
      {isTourActive && activeTourStop && is3DVisible && (
        <aside
          aria-label={intl.formatMessage({ id: 'studio3d.tour.start' })}
          className={`hidden sm:block absolute z-30 pointer-events-auto top-[68px] right-[74px] w-[308px] rounded-2xl sm:rounded-3xl p-4 ${LIQUID_GLASS_DOCK_SURFACE}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] tabular-nums text-[#75603F] font-semibold">
              {tourStepIndex + 1} / {STUDIO_GUIDED_TOUR_STOPS.length}
            </span>
            <button
              type="button"
              onClick={onStopTour}
              aria-label={intl.formatMessage({ id: 'studio3d.tour.close' })}
              className="w-8 h-8 -mr-1.5 -mt-1 grid place-items-center rounded-full text-[#5A554A] hover:text-[#1B1813] hover:bg-white/75 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <h4 className="font-display text-lg text-[#1B1813] font-semibold leading-tight text-balance">
            {intl.formatMessage({ id: `studio3d.tour.stop.${activeTourStop.id}.title` })}
          </h4>
          <div className="text-xs text-[#75603F] font-medium mt-0.5">
            {intl.formatMessage({ id: `studio3d.tour.stop.${activeTourStop.id}.sub` })}
          </div>
          <p className="text-[12.5px] text-[#5A554A] leading-relaxed mt-2">
            {intl.formatMessage({ id: `studio3d.tour.stop.${activeTourStop.id}.desc` })}
          </p>
          <div className="flex items-center justify-between gap-2 mt-3.5">
            <button
              type="button"
              onClick={() => onSelectTourStep(tourStepIndex - 1)}
              aria-label={intl.formatMessage({ id: 'studio3d.tour.prev' })}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_SUBTLE_SURFACE}`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5">
              {STUDIO_GUIDED_TOUR_STOPS.map((stop, idx) => {
                const stopTitle = intl.formatMessage({ id: `studio3d.tour.stop.${stop.id}.title` });
                return (
                  <button
                    key={stop.id}
                    type="button"
                    onClick={() => onSelectTourStep(idx)}
                    aria-label={intl.formatMessage(
                      { id: 'studio3d.tour.goTo' },
                      { step: idx + 1, title: stopTitle }
                    )}
                    aria-current={idx === tourStepIndex ? 'step' : undefined}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                      idx === tourStepIndex ? 'w-6 bg-[#8C7452]' : 'w-1.5 bg-[#1B1813]/25 hover:bg-[#1B1813]/55'
                    }`}
                  />
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onSelectTourStep(tourStepIndex + 1)}
              aria-label={intl.formatMessage({ id: 'studio3d.tour.next' })}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B1813] ${LIQUID_GLASS_BTN_ACTIVE_BRONZE}`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </aside>
      )}

      {/* Popover compacto de guía rápida de controles */}
      {isHelpOpen && is3DVisible && (
        <div
          role="region"
          aria-label={intl.formatMessage({ id: 'studio3d.help.title' })}
          className={`absolute right-16 sm:right-[74px] bottom-24 z-30 pointer-events-auto w-[250px] sm:w-[276px] rounded-2xl sm:rounded-3xl p-3.5 ${LIQUID_GLASS_DOCK_SURFACE}`}
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="font-display text-sm text-[#1B1813] font-semibold">
              {intl.formatMessage({ id: 'studio3d.help.title' })}
            </span>
            <button
              type="button"
              onClick={() => setIsHelpOpen(false)}
              aria-label={intl.formatMessage({ id: 'studio3d.hint.close' })}
              className="w-7 h-7 grid place-items-center rounded-full text-[#5A554A] hover:text-[#1B1813] hover:bg-white/75 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className={LIQUID_GLASS_DIVIDER_H} aria-hidden="true" />
          <dl className="mt-2.5 space-y-1.5 text-[11.5px]">
            {[
              { k: 'studio3d.help.drag', d: 'studio3d.help.dragDesc' },
              { k: 'studio3d.help.scroll', d: 'studio3d.help.scrollDesc' },
              { k: 'studio3d.help.click', d: 'studio3d.help.clickDesc' },
              { k: 'studio3d.help.dblClick', d: 'studio3d.help.dblClickDesc' },
              { k: 'studio3d.help.keys', d: 'studio3d.help.keysDesc' },
            ].map(({ k, d }) => (
              <div key={k} className="flex items-baseline justify-between gap-2">
                <dt className="font-mono text-[10.5px] text-[#75603F] font-semibold shrink-0">
                  {intl.formatMessage({ id: k })}
                </dt>
                <dd className="text-[#5A554A] text-right">
                  {intl.formatMessage({ id: d })}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Riel derecho de cámara y navegación (Liquid Glass) */}
      <div
        className={`absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 z-30 pointer-events-auto flex flex-col items-center gap-2 transition-[opacity,translate] duration-300 ${
          is3DVisible ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-6 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onAlignNorth}
          aria-label={intl.formatMessage({ id: 'studio3d.controls.northAria' })}
          title={intl.formatMessage({ id: 'studio3d.controls.north' })}
          className={`relative w-10 h-10 sm:w-11 sm:h-11 grid place-items-center rounded-full cursor-pointer hover:bg-white/90 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_DOCK_SURFACE}`}
        >
          <svg ref={compassRef} viewBox="0 0 40 40" className="w-8 h-8 sm:w-9 sm:h-9" aria-hidden="true">
            <path d="M20 6 L24 20 L20 18 L16 20 Z" fill="#8C7452" />
            <path d="M20 34 L24 20 L20 22 L16 20 Z" fill="#A39D90" />
            <text
              x="20"
              y="5.5"
              textAnchor="middle"
              fontSize="6"
              fontWeight="700"
              fill="#1B1813"
              fontFamily="Inter, sans-serif"
            >
              N
            </text>
          </svg>
        </button>

        <div className={`flex flex-col rounded-full p-1 gap-0.5 ${LIQUID_GLASS_DOCK_SURFACE}`}>
          {[
            { label: intl.formatMessage({ id: 'studio3d.controls.zoomIn' }), icon: Plus, onClick: () => onZoomChange(-10) },
            { label: intl.formatMessage({ id: 'studio3d.controls.zoomOut' }), icon: Minus, onClick: () => onZoomChange(10) },
            {
              label: intl.formatMessage({ id: 'studio3d.controls.reset' }),
              icon: Focus,
              onClick: () => onSelectCameraPreset('iso'),
            },
          ].map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              aria-label={label}
              title={label}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_INACTIVE}`}
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>

        <div className={`flex flex-col rounded-full p-1 gap-0.5 ${LIQUID_GLASS_DOCK_SURFACE}`}>
          {[
            {
              label: intl.formatMessage({
                id: isRotating ? 'studio3d.controls.orbitStop' : 'studio3d.controls.orbitStart',
              }),
              icon: RotateCw,
              active: isRotating,
              spin: isRotating,
              onClick: onToggleRotating,
            },
            {
              label: intl.formatMessage({
                id:
                  interactionTool === 'pan'
                    ? 'studio3d.controls.orbitMode'
                    : 'studio3d.controls.panMode',
              }),
              icon: Hand,
              active: interactionTool === 'pan',
              spin: false,
              onClick: onToggleInteractionTool,
            },
            {
              label: intl.formatMessage({ id: 'studio3d.controls.upFloor' }),
              icon: ArrowUp,
              active: false,
              spin: false,
              onClick: () => onShiftPivotHeight(3.2),
            },
            {
              label: intl.formatMessage({ id: 'studio3d.controls.downFloor' }),
              icon: ArrowDown,
              active: false,
              spin: false,
              onClick: () => onShiftPivotHeight(-3.2),
            },
            {
              label: intl.formatMessage({ id: 'studio3d.controls.helpToggle' }),
              icon: HelpCircle,
              active: isHelpOpen,
              spin: false,
              onClick: () => setIsHelpOpen((prev) => !prev),
            },
          ].map(({ label, icon: Icon, active, spin, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              aria-label={label}
              aria-pressed={active}
              title={label}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                active ? LIQUID_GLASS_BTN_ACTIVE_BRONZE : LIQUID_GLASS_BTN_INACTIVE
              }`}
            >
              <Icon
                className={`w-4 h-4 ${
                  spin ? 'animate-spin [animation-duration:3s] motion-reduce:animate-none' : ''
                }`}
              />
            </button>
          ))}
        </div>

        {import.meta.env.DEV && (
          <div className="flex flex-col rounded-full bg-white/75 backdrop-blur-2xl border border-dashed border-red-500/50 p-1 shadow-md">
            <button
              type="button"
              onClick={onToggleAvilaDebug}
              aria-label="Resaltar la malla del Ávila (solo desarrollo)"
              aria-pressed={isAvilaDebug}
              title="Resaltar la malla del Ávila (solo desarrollo)"
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-colors ${
                isAvilaDebug ? 'bg-red-600 text-white' : 'text-red-600 hover:bg-white/80'
              }`}
            >
              <Mountain className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Pista descartable de primer uso */}
      {is3DVisible && showGestureHint && isSceneReady && !isTourActive && (
        <div
          role="status"
          className={`hidden sm:flex absolute left-1/2 -translate-x-1/2 bottom-[84px] z-30 pointer-events-auto items-center gap-2.5 rounded-full pl-4 pr-1 py-1 text-[12px] whitespace-nowrap ${LIQUID_GLASS_DOCK_SURFACE}`}
        >
          <Hand className="w-3.5 h-3.5 text-[#8C7452] shrink-0" aria-hidden="true" />
          <span className="text-[#1B1813] font-medium">
            {intl.formatMessage({
              id: isCoarsePointer ? 'studio3d.hint.touch' : 'studio3d.hint.desktop',
            })}
          </span>
          <button
            type="button"
            onClick={onDismissGestureHint}
            aria-label={intl.formatMessage({ id: 'studio3d.hint.close' })}
            className="w-7 h-7 grid place-items-center rounded-full text-[#5A554A] hover:text-[#1B1813] hover:bg-white/75 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Barra inferior desplegable solo iconos (alto contraste y ajuste completo en pantalla) */}
      <div
        className={`absolute left-3 right-[124px] sm:left-5 sm:right-[172px] bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-6 z-30 pointer-events-none flex items-end transition-[opacity,translate] duration-300 ${
          is3DVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        }`}
      >
        <div
          className={`p-1.5 sm:p-1 max-w-full flex items-center transition-all duration-300 ${
            isBottomDockOpen ? 'rounded-2xl sm:rounded-full items-start sm:items-center' : 'rounded-full'
          } ${HERO_GLASS_DOCK} ${
            is3DVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={() => setIsBottomDockOpen((prev) => !prev)}
            aria-expanded={isBottomDockOpen}
            aria-controls="studio3d-camera-dock-nav"
            aria-label={intl.formatMessage({ id: 'studio3d.presets.aria' })}
            title={intl.formatMessage({ id: 'studio3d.presets.aria' })}
            className={`shrink-0 w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
              isBottomDockOpen
                ? HERO_GLASS_BTN_ACTIVE
                : 'text-[#E5C98E] hover:text-white hover:bg-white/16 border border-transparent hover:border-white/25'
            }`}
          >
            {isBottomDockOpen ? (
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Camera className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <nav
            id="studio3d-camera-dock-nav"
            aria-label={intl.formatMessage({ id: 'studio3d.presets.aria' })}
            className={`flex items-center gap-1 min-w-0 transition-all duration-300 ${
              isBottomDockOpen
                ? 'flex-wrap sm:flex-nowrap max-w-full opacity-100 sm:overflow-x-auto no-scrollbar pl-1.5 pr-0.5'
                : 'max-w-0 max-h-0 opacity-0 overflow-hidden pointer-events-none p-0'
            }`}
          >
            <button
              type="button"
              onClick={onToggleTour}
              aria-pressed={isTourActive}
              aria-label={intl.formatMessage({
                id: isTourActive ? 'studio3d.tour.stop' : 'studio3d.tour.start',
              })}
              title={intl.formatMessage({
                id: isTourActive ? 'studio3d.tour.stop' : 'studio3d.tour.start',
              })}
              tabIndex={isBottomDockOpen ? 0 : -1}
              className={`shrink-0 w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                isTourActive
                  ? HERO_GLASS_BTN_ACTIVE
                  : 'text-[#C9A86A] hover:text-white hover:bg-white/12 border border-transparent hover:border-white/20'
              }`}
            >
              {isTourActive ? (
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              )}
            </button>

            <span className="hidden sm:inline-block shrink-0 w-[1px] h-5 bg-white/20 mx-0.5" aria-hidden="true" />

            {CAMERA_PRESETS.map((cam) => {
              const Icon = cam.icon;
              const isActive = cameraView === cam.id && !isRotating && !isTourActive;
              const label = intl.formatMessage({ id: cam.labelId });
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCameraPreset(cam.id)}
                  aria-pressed={isActive}
                  aria-label={label}
                  title={label}
                  tabIndex={isBottomDockOpen ? 0 : -1}
                  className={`shrink-0 w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                    isActive ? HERO_GLASS_BTN_ACTIVE : HERO_GLASS_BTN_INACTIVE
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </button>
              );
            })}

            <span className="hidden sm:inline-block shrink-0 w-[1px] h-5 bg-white/20 mx-0.5" aria-hidden="true" />

            {SOLAR_MODES.map((mode) => {
              const SolarIcon = mode.icon;
              const isActive = solarTimeMode === mode.id;
              const label = intl.formatMessage({ id: mode.titleId });
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onSelectSolarMode(mode.id)}
                  aria-pressed={isActive}
                  aria-label={label}
                  title={label}
                  tabIndex={isBottomDockOpen ? 0 : -1}
                  className={`shrink-0 w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                    isActive
                      ? HERO_GLASS_BTN_ACTIVE
                      : 'text-[#E5C98E] hover:text-white hover:bg-white/16 border border-transparent hover:border-white/25'
                  }`}
                >
                  <SolarIcon className="w-4 h-4" aria-hidden="true" />
                </button>
              );
            })}

            <span className="hidden sm:inline-block shrink-0 w-[1px] h-5 bg-white/20 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={onPersistWorkspace}
              aria-label={
                saveToastVisible
                  ? `${intl.formatMessage({ id: 'studio3d.save.saved' })}${lastSavedLabel ? ` · ${lastSavedLabel}` : ''}`
                  : intl.formatMessage({ id: 'studio3d.save.title' })
              }
              title={
                saveToastVisible
                  ? `${intl.formatMessage({ id: 'studio3d.save.saved' })}${lastSavedLabel ? ` · ${lastSavedLabel}` : ''}`
                  : intl.formatMessage({ id: 'studio3d.save.title' })
              }
              tabIndex={isBottomDockOpen ? 0 : -1}
              className={`shrink-0 w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                saveToastVisible
                  ? 'bg-emerald-600/90 text-white border border-emerald-400 shadow-[0_4px_16px_rgba(5,150,105,0.35)]'
                  : 'text-[#C9A86A] hover:text-white hover:bg-white/12 border border-transparent hover:border-white/20'
              }`}
            >
              {saveToastVisible ? (
                <Check className="w-4 h-4" aria-hidden="true" />
              ) : (
                <BookmarkCheck className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </nav>
        </div>
      </div>

      {/* Asesor flotante (sin punto decorativo pulsante) */}
      <div
        className={`absolute bottom-4 right-3 sm:right-4 z-40 pointer-events-auto transition-opacity duration-300 ${
          !is3DVisible || isChatOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={onOpenChat}
          className="bg-white/95 hover:bg-white text-[#1B1813] shadow-[0_12px_36px_rgba(27,24,19,0.2)] border border-white/80 rounded-full px-3 sm:px-4 py-2 flex items-center gap-2 sm:gap-3 transition-all cursor-pointer group hover:scale-102 active:scale-98"
          title={intl.formatMessage({ id: 'studio3d.advisor.title' })}
          aria-label={intl.formatMessage({ id: 'studio3d.advisor.title' })}
        >
          <div className="w-7 h-7 rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.06)] border border-black/[0.04] flex items-center justify-center shrink-0">
            <MessageSquare className="w-3.5 h-3.5 text-[#8C7452]" />
          </div>
          <div className="flex flex-col text-left leading-tight pr-0.5">
            <span className="font-display font-semibold text-xs text-[#1B1813]">
              {intl.formatMessage({ id: 'studio3d.advisor.label' })}
            </span>
            <span className="font-meta text-[10px] text-[#8C8678] tracking-wider uppercase truncate max-w-[110px]">
              {selectedUnit.level}
            </span>
          </div>
        </button>
      </div>
      </div>
    </div>
  );
};

