import React from 'react';
import { useIntl } from 'react-intl';
import { Box, Globe, Layers, LayoutGrid, Maximize2, Minimize2, X, type LucideIcon } from 'lucide-react';
import { CaroniIsotype } from '../../ui/CaroniIsotype';
import { VoiceControlHUD } from '../../ui/VoiceControlHUD';
import type {
  VoiceFeedback,
  VoiceNavigationCommand,
} from '../../../utils/voiceNavigationController';
import type { StudioPrimaryViewMode, StudioViewMode } from './studioWorkspace';

interface Studio3DHeaderProps {
  viewMode: StudioViewMode;
  onSelectViewMode: (mode: StudioPrimaryViewMode) => void;
  isVoiceListening: boolean;
  isVoiceSupported: boolean;
  voiceFeedback: VoiceFeedback | null;
  lastVoiceCommand: VoiceNavigationCommand | null;
  onToggleVoiceControl: () => void;
  isAvilaDebug: boolean;
  onToggleAvilaDebug: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onClose: () => void;
  onlyMaps3D?: boolean;
}

const VIEW_TABS: ReadonlyArray<{
  id: StudioPrimaryViewMode;
  labelId: string;
  titleId?: string;
  icon: LucideIcon;
}> = [
  { id: 'assembled', labelId: 'studio3d.tab.assembled', icon: Box },
  { id: 'exploded', labelId: 'studio3d.tab.exploded', icon: Layers },
  { id: 'floorplan', labelId: 'studio3d.tab.floorplan', icon: LayoutGrid },
  {
    id: 'maps3d',
    labelId: 'studio3d.tab.maps3d',
    titleId: 'studio3d.tab.maps3d.title',
    icon: Globe,
  },
];

const HERO_GLASS_DOCK =
  'bg-[#0D0B09]/80 backdrop-blur-xl border border-[#C9A86A]/40 shadow-[0_10px_28px_rgba(0,0,0,0.55)]';
const HERO_GLASS_BTN_ACTIVE =
  'bg-[#C9A86A] text-[#070706] border border-[#E5C98E] font-bold shadow-[0_4px_16px_rgba(201,168,106,0.45)]';
const HERO_GLASS_BTN_INACTIVE =
  'text-[#FAF9F6] hover:text-white hover:bg-white/16 border border-transparent hover:border-white/25';
const HERO_GLASS_ICON_BTN =
  'w-10 h-10 sm:w-9 sm:h-9 grid place-items-center rounded-full bg-[#0D0B09]/80 hover:bg-[#1B1813] backdrop-blur-xl border border-[#C9A86A]/40 hover:border-[#E5C98E] text-[#FAF9F6] hover:text-white shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-all duration-200 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]';

export const Studio3DHeader: React.FC<Studio3DHeaderProps> = ({
  viewMode,
  onSelectViewMode,
  isVoiceListening,
  isVoiceSupported,
  voiceFeedback,
  lastVoiceCommand,
  onToggleVoiceControl,
  isAvilaDebug,
  onToggleAvilaDebug,
  isFullscreen,
  onToggleFullscreen,
  onClose,
  onlyMaps3D = import.meta.env.PROD,
}) => {
  const intl = useIntl();
  const visibleTabs = onlyMaps3D ? VIEW_TABS.filter((tab) => tab.id === 'maps3d') : VIEW_TABS;
  const showAvilaDebug = !onlyMaps3D && (viewMode === 'assembled' || viewMode === 'exploded');
  const isFloorplan = !onlyMaps3D && viewMode === 'floorplan';

  return (
    <div
      className={`absolute top-0 inset-x-0 z-40 flex items-center justify-between px-3 sm:px-5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:py-2.5 gap-2 shrink-0 transition-colors duration-300 ${
        isFloorplan
          ? 'bg-[#070706]/80 backdrop-blur-xl border-b border-white/15'
          : 'bg-gradient-to-b from-[#070706]/65 via-[#070706]/28 to-transparent backdrop-blur-md border-b border-white/10'
      }`}
    >
      <div className="flex items-center space-x-2 min-w-0 shrink">
        <CaroniIsotype size={24} color="#C9A86A" className="shrink-0 drop-shadow-sm" />
        <div className="min-w-0 hidden min-[480px]:block">
          <div className="font-display text-base sm:text-lg text-[#FAF9F6] leading-none truncate [text-shadow:0_1px_12px_rgba(0,0,0,0.65)]">
            {intl.formatMessage({ id: 'studio3d.header.title' })}
          </div>
        </div>
      </div>

      <div
        className={`${onlyMaps3D ? 'hidden sm:flex' : 'flex'} items-center justify-center p-1 rounded-full shrink-0 gap-1 ${HERO_GLASS_DOCK}`}
      >
        {visibleTabs.map((mode) => {
          const Icon = mode.icon;
          const label = intl.formatMessage({ id: mode.labelId });
          const tooltip = mode.titleId ? intl.formatMessage({ id: mode.titleId }) : label;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => onSelectViewMode(mode.id)}
              title={tooltip}
              aria-label={label}
              aria-pressed={viewMode === mode.id}
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full shrink-0 transition-all duration-200 cursor-pointer grid place-items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A] ${
                viewMode === mode.id ? HERO_GLASS_BTN_ACTIVE : HERO_GLASS_BTN_INACTIVE
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">{label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center space-x-1.5 shrink-0">
        <VoiceControlHUD
          isListening={isVoiceListening}
          isSupported={isVoiceSupported}
          feedback={voiceFeedback}
          lastCommand={lastVoiceCommand}
          onToggleListening={onToggleVoiceControl}
          contextMode="building"
        />

        {import.meta.env.DEV && showAvilaDebug && (
          <button
            type="button"
            onClick={onToggleAvilaDebug}
            className={`font-meta text-[10px] px-2.5 sm:px-3 py-1 sm:py-1.5 border transition-all flex items-center space-x-1.5 cursor-pointer shadow-xs rounded-full min-h-[28px] backdrop-blur-xl ${
              isAvilaDebug
                ? 'border-red-500 bg-red-600 text-white font-bold ring-2 ring-red-400/60 shadow-lg shadow-red-500/20'
                : 'border-red-500/40 bg-black/35 text-red-200 hover:bg-red-900/45 hover:text-white'
            }`}
            title="Depuración Ávila 3D: Conmuta a material unlit rojo (MeshBasicMaterial) para verificar visibilidad y coordenadas del Ávila"
          >
            <span
              className={`w-2 h-2 rounded-full ${isAvilaDebug ? 'bg-white' : 'bg-red-500'}`}
            />
            <span className="font-semibold">DEBUG ÁVILA</span>
            <span className="font-mono text-[10px] opacity-90 font-bold">
              [{isAvilaDebug ? 'ROJO' : 'OFF'}]
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleFullscreen}
          aria-label={intl.formatMessage({
            id: isFullscreen ? 'studio3d.fullscreen.exitTitle' : 'studio3d.fullscreen.enterTitle',
          })}
          className={
            isFullscreen
              ? 'hidden sm:grid w-9 h-9 place-items-center rounded-full bg-[#C9A86A] text-[#070706] border border-[#C9A86A] shadow-[0_4px_16px_rgba(201,168,106,0.28)] cursor-pointer shrink-0 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]'
              : `hidden sm:grid ${HERO_GLASS_ICON_BTN}`
          }
          title={intl.formatMessage({
            id: isFullscreen ? 'studio3d.fullscreen.exitTitle' : 'studio3d.fullscreen.enterTitle',
          })}
        >
          {isFullscreen ? (
            <Minimize2 className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Maximize2 className="w-4 h-4 text-[#C9A86A]" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          className={HERO_GLASS_ICON_BTN}
          title={intl.formatMessage({ id: 'studio3d.closeTitle' })}
          aria-label={intl.formatMessage({ id: 'studio3d.closeTitle' })}
        >
          <X className="w-4 h-4 text-[#C9A86A]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

