import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import {
  Box,
  Building2,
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
  LIQUID_GLASS_BTN_INACTIVE,
  LIQUID_GLASS_BTN_SUBTLE_SURFACE,
  LIQUID_GLASS_DIVIDER_H,
  LIQUID_GLASS_DOCK_SURFACE,
  DARK_GLASS_BTN_ACTIVE,
  DARK_GLASS_BTN_INACTIVE,
  DARK_GLASS_DOCK,
} from './liquidGlassTokens';

interface Studio3DViewportOverlaysProps {
  mountRef: React.RefObject<HTMLDivElement | null>;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  compassRef: React.RefObject<SVGSVGElement | null>;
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
  shortId: string;
  icon: LucideIcon;
}> = [
  { id: 'morning', titleId: 'studio3d.solar.morning.title', shortId: 'studio3d.solar.morning.short', icon: Sun },
  { id: 'golden', titleId: 'studio3d.solar.golden.title', shortId: 'studio3d.solar.golden.short', icon: Sunset },
  { id: 'night', titleId: 'studio3d.solar.night.title', shortId: 'studio3d.solar.night.short', icon: Moon },
];


export const Studio3DViewportOverlays: React.FC<Studio3DViewportOverlaysProps> = ({
  mountRef,
  tooltipRef,
  compassRef,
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
  const is3DVisible = viewMode === 'assembled';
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

          <p className="hidden sm:block absolute left-3 bottom-2 z-10 pointer-events-none select-none font-mono text-[10px] text-[#EFEBE0]/80 [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]">
            {intl.formatMessage({ id: 'studio3d.attribution' })}
          </p>

          {!isSceneReady && (
            <FacadeLoadingBackdrop
              title={loaderLabel}
              subtitle={loaderDetail}
              progressPercent={progressiveStage.progressPercent}
              footerLabel={`${intl.formatMessage({ id: 'studio3d.loader.brandFooter' })} · ${progressiveStage.progressPercent}%`}
              className="z-20"
            />
          )}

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

      {/*
        Ficha única de la residencia: identidad, cifras, selector de las 8 residencias y acciones.
        Escritorio: columna superior izquierda. Móvil: panel deslizable sobre la barra inferior.
        (El antiguo panel "Estratos" repetía los niveles del selector; aislar/ver edificio vive en la ficha.)
      */}
      <div
        className={`absolute z-40 sm:z-30 pointer-events-none inset-x-3 bottom-[68px] sm:inset-x-auto sm:bottom-auto sm:left-5 sm:top-[68px] max-h-[58%] sm:max-h-[calc(100%-9rem)] overflow-y-auto no-scrollbar transition-[opacity,translate] duration-300 ${
          is3DVisible ? 'opacity-100 translate-y-0 sm:translate-x-0' : 'opacity-0 translate-y-6 sm:translate-y-0 sm:-translate-x-6'
        }`}
      >
        <div className={is3DVisible ? 'pointer-events-auto' : 'pointer-events-none'}>
          <StudioUnitInspectorCard
            selectedUnit={selectedUnit}
            activeFloorFilter={activeFloorFilter}
            onSelectUnitAndFocus={onSelectUnitAndFocus}
            onToggleIsolateLevel={onToggleIsolateLevel}
            onRequestVisit={onRequestVisit}
          />
        </div>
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
            // Desplazar y cambiar altura siguen disponibles con arrastre derecho y teclado (guía rápida):
            // el riel muestra sólo lo que un comprador necesita.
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

        {/* Asesor en el riel solo en móvil: abajo no cabe junto a la barra y la ficha */}
        <button
          type="button"
          onClick={onOpenChat}
          aria-label={intl.formatMessage({ id: 'studio3d.advisor.title' })}
          title={intl.formatMessage({ id: 'studio3d.advisor.title' })}
          className={`sm:hidden w-10 h-10 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_ACTIVE_BRONZE} ${
            isChatOpen ? 'opacity-0 pointer-events-none' : ''
          }`}
        >
          <MessageSquare className="w-4 h-4" aria-hidden="true" />
        </button>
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

      {/*
        Barra inferior siempre visible y con texto: lo más vistoso del estudio (encuadres y luz)
        ya no se esconde tras un ícono. Escritorio: centrada en el área libre a la derecha de la
        ficha. Móvil: ancho completo con desplazamiento horizontal.
      */}
      <div
        className={`absolute inset-x-3 bottom-3 sm:bottom-6 sm:left-5 sm:right-[150px] lg:left-[320px] z-30 pointer-events-none flex justify-center transition-[opacity,translate] duration-300 ${
          is3DVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        }`}
      >
        <nav
          aria-label={intl.formatMessage({ id: 'studio3d.presets.aria' })}
          className={`maps3d-scenes rounded-full p-1 max-w-full flex items-center gap-1 overflow-x-auto no-scrollbar ${DARK_GLASS_DOCK} ${
            is3DVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <button
            type="button"
            onClick={onToggleTour}
            aria-pressed={isTourActive}
            className={`shrink-0 h-9 pl-3 pr-3.5 rounded-full flex items-center gap-1.5 text-[12px] cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6D3AE] ${
              isTourActive ? DARK_GLASS_BTN_ACTIVE : `${DARK_GLASS_BTN_INACTIVE} text-[#E6D3AE]`
            }`}
          >
            {isTourActive ? (
              <Square className="w-3 h-3 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">
              {intl.formatMessage({ id: isTourActive ? 'studio3d.tour.stop' : 'studio3d.tour.start' })}
            </span>
          </button>

          <span className="shrink-0 w-px h-5 bg-white/15 mx-0.5" aria-hidden="true" />
          <span className="shrink-0 pl-1.5 pr-0.5 font-meta text-[9.5px] text-[#FAF9F6]/45" aria-hidden="true">
            {intl.formatMessage({ id: 'studio3d.dock.view' })}
          </span>

          {CAMERA_PRESETS.map((cam) => {
            const isActive = cameraView === cam.id && !isRotating && !isTourActive;
            return (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSelectCameraPreset(cam.id)}
                aria-pressed={isActive}
                className={`shrink-0 h-9 px-3 rounded-full text-[12px] whitespace-nowrap cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6D3AE] ${
                  isActive ? DARK_GLASS_BTN_ACTIVE : DARK_GLASS_BTN_INACTIVE
                }`}
              >
                {intl.formatMessage({ id: cam.labelId })}
              </button>
            );
          })}

          <span className="shrink-0 w-px h-5 bg-white/15 mx-0.5" aria-hidden="true" />
          <span className="shrink-0 pl-1.5 pr-0.5 font-meta text-[9.5px] text-[#FAF9F6]/45" aria-hidden="true">
            {intl.formatMessage({ id: 'studio3d.dock.light' })}
          </span>

          {SOLAR_MODES.map((mode) => {
            const SolarIcon = mode.icon;
            const isActive = solarTimeMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onSelectSolarMode(mode.id)}
                aria-pressed={isActive}
                title={intl.formatMessage({ id: mode.titleId })}
                className={`shrink-0 h-9 pl-2.5 pr-3 rounded-full flex items-center gap-1.5 text-[12px] whitespace-nowrap cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6D3AE] ${
                  isActive ? DARK_GLASS_BTN_ACTIVE : DARK_GLASS_BTN_INACTIVE
                }`}
              >
                <SolarIcon className="w-3.5 h-3.5" aria-hidden="true" />
                {intl.formatMessage({ id: mode.shortId })}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Asesor flotante (sin punto decorativo pulsante) */}
      <div
        className={`hidden sm:block absolute bottom-6 right-4 z-40 pointer-events-auto transition-opacity duration-300 ${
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
  );
};

