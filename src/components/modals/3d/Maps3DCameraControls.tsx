import React, { useState } from 'react';
import { useIntl } from 'react-intl';
import { MapMode } from '@vis.gl/react-google-maps/3d';
import {
  Building,
  Building2,
  Camera,
  ChevronLeft,
  Compass,
  Crown,
  DoorOpen,
  Eye,
  Focus,
  Globe,
  Hand,
  Layers,
  LayoutGrid,
  MapPin,
  Minus,
  Moon,
  Mountain,
  Play,
  Plus,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { MapsCameraPresetId } from '../../../hooks/useMaps3DGeodeticConfig';
import type { SolarTimeMode } from './ArchitecturalScene';
import { ARCHITECTURAL_HOTSPOTS, type ArchitecturalHotspot } from './maps3dSiteData';

interface Maps3DCameraControlsProps {
  liveHeading: number;
  isOrbiting: boolean;
  interactionMode: 'orbit' | 'pan';
  mapMode: MapMode;
  canCalibrate: boolean;
  isCalibrationOpen: boolean;
  showGestureHint: boolean;
  isCoarsePointer: boolean;
  isTourActive: boolean;
  activePreset: MapsCameraPresetId;
  activeHotspotId: string | null;
  solarTimeMode: SolarTimeMode;
  isConstructing?: boolean;
  onSelectSolarMode: (mode: SolarTimeMode) => void;
  onAlignNorth: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onCenterModel: () => void;
  onToggleOrbit360: () => void;
  onToggleInteractionMode: () => void;
  onToggleMapLabels: () => void;
  onReplayConstruction?: () => void;
  onToggleCalibration: () => void;
  onDismissGestureHint: () => void;
  onToggleTour: () => void;
  onFlyToPreset: (preset: MapsCameraPresetId) => void;
  onFlyToHotspot: (spot: ArchitecturalHotspot) => void;
}

const CAMERA_PRESETS: ReadonlyArray<{
  id: MapsCameraPresetId;
  labelId: string;
  icon: LucideIcon;
}> = [
  { id: 'avila', labelId: 'maps3d.preset.avila', icon: Mountain },
  { id: 'street', labelId: 'maps3d.preset.street', icon: Building2 },
  { id: 'penthouse', labelId: 'maps3d.preset.penthouse', icon: Crown },
  { id: 'aerial', labelId: 'maps3d.preset.aerial', icon: Globe },
  { id: 'ridge', labelId: 'maps3d.preset.ridge', icon: Compass },
  { id: 'top', labelId: 'maps3d.preset.top', icon: LayoutGrid },
];

const HOTSPOT_ICONS: Record<string, LucideIcon> = {
  acceso: DoorOpen,
  'terrazas-norte': Sun,
  'mirador-ph': Eye,
};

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

export const Maps3DCameraControls: React.FC<Maps3DCameraControlsProps> = ({
  liveHeading,
  isOrbiting,
  interactionMode,
  mapMode,
  canCalibrate,
  isCalibrationOpen,
  showGestureHint,
  isCoarsePointer,
  isTourActive,
  activePreset,
  activeHotspotId,
  solarTimeMode,
  isConstructing = false,
  onSelectSolarMode,
  onAlignNorth,
  onZoomIn,
  onZoomOut,
  onCenterModel,
  onToggleOrbit360,
  onToggleInteractionMode,
  onToggleMapLabels,
  onReplayConstruction,
  onToggleCalibration,
  onDismissGestureHint,
  onToggleTour,
  onFlyToPreset,
  onFlyToHotspot,
}) => {
  const intl = useIntl();
  const isEn = intl.locale === 'en';
  const northLabel = intl.formatMessage({ id: 'maps3d.controls.north' });
  const [isBottomDockOpen, setIsBottomDockOpen] = useState<boolean>(false);

  return (
    <>
      {/* Riel de cámara estilo cristal Hero transparente: brújula, acercar/alejar, centrar y modos de navegación */}
      <div className="absolute right-[max(0.625rem,env(safe-area-inset-right))] sm:right-5 top-1/2 -translate-y-1/2 z-30 pointer-events-auto flex flex-col items-center gap-1.5 sm:gap-2.5">
        <button
          type="button"
          onClick={onAlignNorth}
          aria-label={`${northLabel} (${liveHeading}°)`}
          title={northLabel}
          className={`relative w-11 h-11 grid place-items-center rounded-full cursor-pointer text-white/90 hover:text-white hover:border-[#C9A86A]/65 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${HERO_GLASS_DOCK}`}
        >
          <svg
            viewBox="0 0 40 40"
            className="w-9 h-9 transition-transform duration-300 ease-out"
            style={{ transform: `rotate(${-liveHeading}deg)` }}
            aria-hidden="true"
          >
            <path d="M20 6 L24 20 L20 18 L16 20 Z" fill="#C9A86A" />
            <path d="M20 34 L24 20 L20 22 L16 20 Z" fill="#7A7467" />
            <text
              x="20"
              y="5.5"
              textAnchor="middle"
              fontSize="6"
              fontWeight="700"
              fill="#FAF9F6"
              fontFamily="Inter, sans-serif"
            >
              N
            </text>
          </svg>
        </button>

        <div className={`flex flex-col rounded-full p-1 gap-0.5 ${HERO_GLASS_DOCK}`}>
          {[
            { label: intl.formatMessage({ id: 'maps3d.controls.zoomIn' }), icon: Plus, onClick: onZoomIn },
            { label: intl.formatMessage({ id: 'maps3d.controls.zoomOut' }), icon: Minus, onClick: onZoomOut },
            { label: intl.formatMessage({ id: 'maps3d.controls.center' }), icon: Focus, onClick: onCenterModel },
          ].map(({ label, icon: Icon, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              aria-label={label}
              title={label}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${HERO_GLASS_BTN_INACTIVE}`}
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>

        <div className={`flex flex-col rounded-full p-1 gap-0.5 ${HERO_GLASS_DOCK}`}>
          {[
            {
              label: intl.formatMessage({
                id: isOrbiting ? 'maps3d.controls.orbitStop' : 'maps3d.controls.orbitStart',
              }),
              icon: RotateCw,
              active: isOrbiting,
              spin: isOrbiting,
              onClick: onToggleOrbit360,
            },
            {
              label: intl.formatMessage({
                id:
                  interactionMode === 'pan'
                    ? 'maps3d.controls.panOrbit'
                    : 'maps3d.controls.panExplore',
              }),
              icon: Hand,
              active: interactionMode === 'pan',
              spin: false,
              onClick: onToggleInteractionMode,
            },
            {
              label: intl.formatMessage({
                id:
                  mapMode === MapMode.HYBRID
                    ? 'maps3d.controls.labelsHide'
                    : 'maps3d.controls.labelsShow',
              }),
              icon: Layers,
              active: mapMode === MapMode.HYBRID,
              spin: false,
              onClick: onToggleMapLabels,
            },
            ...(onReplayConstruction
              ? [
                  {
                    label: intl.formatMessage({ id: 'maps3d.controls.replayConstruction' }),
                    icon: Building,
                    active: isConstructing,
                    spin: false,
                    onClick: onReplayConstruction,
                  },
                ]
              : []),
          ].map(({ label, icon: Icon, active, spin, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              aria-label={label}
              aria-pressed={active}
              title={label}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                active ? HERO_GLASS_BTN_ACTIVE : HERO_GLASS_BTN_INACTIVE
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

        {canCalibrate && (
          <div className="flex flex-col rounded-full bg-black/30 backdrop-blur-xl border border-dashed border-[#C9A86A]/60 p-1 gap-0.5 shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
            <button
              type="button"
              onClick={onToggleCalibration}
              aria-label="Ajustar posición de la maqueta en obra (solo calibración)"
              aria-pressed={isCalibrationOpen}
              title="Ajustar en obra (solo calibración)"
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                isCalibrationOpen
                  ? HERO_GLASS_BTN_ACTIVE
                  : 'text-[#C9A86A] hover:text-white hover:bg-white/12'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Pista de primer uso */}
      {showGestureHint && interactionMode === 'orbit' && !isTourActive && (
        <div
          role="status"
          className={`maps3d-hint absolute left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+6.5rem)] sm:bottom-[120px] z-30 pointer-events-auto flex items-center gap-2 rounded-full pl-3.5 pr-1 py-1 text-xs sm:text-[13px] max-w-[calc(100vw-2rem)] ${HERO_GLASS_DOCK}`}
        >
          <Hand className="w-4 h-4 text-[#C9A86A] shrink-0" aria-hidden="true" />
          <span className="text-[#FAF9F6] font-medium truncate">
            {intl.formatMessage({
              id: isCoarsePointer ? 'maps3d.hint.touch' : 'maps3d.hint.desktop',
            })}
          </span>
          <button
            type="button"
            onClick={onDismissGestureHint}
            aria-label={intl.formatMessage({ id: 'maps3d.hint.close' })}
            className="w-8 h-8 grid place-items-center rounded-full text-white/75 hover:text-white hover:bg-white/12 cursor-pointer transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Barra inferior desplegable solo iconos (alto contraste y ajuste completo en pantalla) */}
      <div className="absolute inset-x-0 bottom-0 z-30 pointer-events-none flex items-end px-3 pb-[max(2.75rem,calc(env(safe-area-inset-bottom)+1.5rem))] sm:px-6 sm:pb-12">
        <div
          className={`p-1.5 sm:p-1 max-w-[calc(100vw-5.25rem)] sm:max-w-[calc(100vw-3rem)] flex items-center pointer-events-auto transition-all duration-300 ${
            isBottomDockOpen ? 'rounded-2xl sm:rounded-full items-start sm:items-center' : 'rounded-full'
          } ${HERO_GLASS_DOCK}`}
        >
          <button
            type="button"
            onClick={() => setIsBottomDockOpen((prev) => !prev)}
            aria-expanded={isBottomDockOpen}
            aria-controls="maps3d-camera-dock-nav"
            aria-label={intl.formatMessage({ id: 'maps3d.controls.navAria' })}
            title={intl.formatMessage({ id: 'maps3d.controls.navAria' })}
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
            id="maps3d-camera-dock-nav"
            aria-label={intl.formatMessage({ id: 'maps3d.controls.navAria' })}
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
                id: isTourActive ? 'maps3d.tour.stop' : 'maps3d.tour.start',
              })}
              title={intl.formatMessage({
                id: isTourActive ? 'maps3d.tour.stop' : 'maps3d.tour.start',
              })}
              tabIndex={isBottomDockOpen ? 0 : -1}
              className={`shrink-0 w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                isTourActive
                  ? HERO_GLASS_BTN_ACTIVE
                  : 'text-[#E5C98E] hover:text-white hover:bg-white/16 border border-transparent hover:border-white/25'
              }`}
            >
              {isTourActive ? (
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              )}
            </button>

            <span className="hidden sm:inline-block shrink-0 w-[1px] h-5 bg-white/20 mx-0.5" aria-hidden="true" />

            {CAMERA_PRESETS.map((preset) => {
              const Icon = preset.icon;
              const isActive =
                activePreset === preset.id && !isOrbiting && !activeHotspotId && !isTourActive;
              const label = intl.formatMessage({ id: preset.labelId });
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onFlyToPreset(preset.id)}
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

            {ARCHITECTURAL_HOTSPOTS.map((spot) => {
              const HotspotIcon = HOTSPOT_ICONS[spot.id] ?? MapPin;
              const isActive = activeHotspotId === spot.id;
              const label = isEn ? spot.shortLabelEn : spot.shortLabel;
              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => onFlyToHotspot(spot)}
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
                  <HotspotIcon className="w-4 h-4" aria-hidden="true" />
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
          </nav>
        </div>
      </div>
    </>
  );
};
