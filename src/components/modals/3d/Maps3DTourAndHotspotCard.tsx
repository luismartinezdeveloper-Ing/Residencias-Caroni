import React from 'react';
import { useIntl } from 'react-intl';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import {
  CINEMATIC_TOUR_STOPS,
  type ArchitecturalHotspot,
  type CinematicTourStop,
} from './maps3dSiteData';
import {
  LIQUID_GLASS_BTN_ACTIVE_BRONZE,
  LIQUID_GLASS_BTN_ACTIVE_INK,
  LIQUID_GLASS_BTN_SUBTLE_SURFACE,
  LIQUID_GLASS_DOCK_SURFACE,
} from './liquidGlassTokens';

interface Maps3DTourAndHotspotCardProps {
  activeTourStop: CinematicTourStop | null;
  tourStepIndex: number;
  activeHotspot: ArchitecturalHotspot | null;
  onStopTour: () => void;
  onSelectTourStep: (stepIndex: number) => void;
  onCloseHotspot: () => void;
  onSwitchToStudio3D: () => void;
  onSwitchToFloorPlan: () => void;
  allowStudioSwitch?: boolean;
}

export const Maps3DTourAndHotspotCard: React.FC<Maps3DTourAndHotspotCardProps> = ({
  activeTourStop,
  tourStepIndex,
  activeHotspot,
  onStopTour,
  onSelectTourStep,
  onCloseHotspot,
  onSwitchToStudio3D,
  onSwitchToFloorPlan,
  allowStudioSwitch = !import.meta.env.PROD,
}) => {
  const intl = useIntl();
  const isEn = intl.locale === 'en';

  if (!activeTourStop && !activeHotspot) return null;

  return (
    <div
      className={`absolute z-30 pointer-events-auto left-3 right-[68px] bottom-[calc(env(safe-area-inset-bottom)+7.5rem)] max-h-[45dvh] overflow-y-auto sm:max-h-none sm:left-auto sm:bottom-auto sm:top-[70px] sm:right-[76px] sm:w-[320px] rounded-2xl sm:rounded-3xl p-4 ${LIQUID_GLASS_DOCK_SURFACE}`}
    >
      {activeTourStop ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] tabular-nums text-[#75603F] font-semibold">
              {tourStepIndex + 1} / {CINEMATIC_TOUR_STOPS.length}
            </span>
            <button
              type="button"
              onClick={onStopTour}
              aria-label={intl.formatMessage({ id: 'maps3d.tour.close' })}
              className="w-8 h-8 -mr-1.5 -mt-1 grid place-items-center rounded-full text-[#5A554A] hover:text-[#1B1813] hover:bg-white/80 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <h4 className="font-display text-xl text-[#1B1813] leading-tight text-balance">
            {isEn ? activeTourStop.titleEn : activeTourStop.title}
          </h4>
          <div className="text-xs text-[#75603F] font-medium mt-0.5">
            {isEn ? activeTourStop.subtitleEn : activeTourStop.subtitle}
          </div>
          <p className="text-[13px] text-[#5A554A] leading-relaxed mt-2.5">
            {isEn ? activeTourStop.descriptionEn : activeTourStop.description}
          </p>
          <div className="flex items-center justify-between gap-2 mt-4">
            <button
              type="button"
              onClick={() => onSelectTourStep(tourStepIndex - 1)}
              aria-label={intl.formatMessage({ id: 'maps3d.tour.prev' })}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_SUBTLE_SURFACE}`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-1.5">
              {CINEMATIC_TOUR_STOPS.map((stop, idx) => {
                const stopTitle = isEn ? stop.titleEn : stop.title;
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
                      idx === tourStepIndex
                        ? 'w-6 bg-[#8C7452]'
                        : 'w-1.5 bg-[#1B1813]/20 hover:bg-[#1B1813]/45'
                    }`}
                  />
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => onSelectTourStep(tourStepIndex + 1)}
              aria-label={intl.formatMessage({ id: 'maps3d.tour.next' })}
              className={`w-9 h-9 grid place-items-center rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_ACTIVE_BRONZE}`}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      ) : activeHotspot ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#75603F] font-semibold">
              {isEn ? activeHotspot.subtitleEn : activeHotspot.subtitle}
            </span>
            <button
              type="button"
              onClick={onCloseHotspot}
              aria-label={intl.formatMessage({ id: 'maps3d.tour.closeHotspot' })}
              className="w-8 h-8 -mr-1.5 -mt-1 grid place-items-center rounded-full text-[#5A554A] hover:text-[#1B1813] hover:bg-white/80 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <h4 className="font-display text-xl text-[#1B1813] leading-tight text-balance">
            {isEn ? activeHotspot.labelEn : activeHotspot.label}
          </h4>
          <p className="text-[13px] text-[#5A554A] leading-relaxed mt-2">
            {isEn ? activeHotspot.descriptionEn : activeHotspot.description}
          </p>
          {allowStudioSwitch && (
            <div className="flex flex-wrap gap-2 mt-4">
              <button
                type="button"
                onClick={onSwitchToStudio3D}
                className={`font-meta text-[10px] h-9 px-4 rounded-full cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_ACTIVE_INK}`}
              >
                {intl.formatMessage({ id: 'maps3d.tour.viewStudio' })}
              </button>
              <button
                type="button"
                onClick={onSwitchToFloorPlan}
                className={`font-meta text-[10px] h-9 px-4 rounded-full font-medium cursor-pointer transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${LIQUID_GLASS_BTN_SUBTLE_SURFACE}`}
              >
                {intl.formatMessage({ id: 'maps3d.tour.viewFloorplan' })}
              </button>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
