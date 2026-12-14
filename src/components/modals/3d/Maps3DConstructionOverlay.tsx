import React from 'react';
import { useIntl } from 'react-intl';
import {
  CONSTRUCTION_LEVELS,
  type ConstructionStageId,
} from './maps3dConstruction';

interface Maps3DConstructionOverlayProps {
  stage: ConstructionStageId;
  visibleLevelsCount: number;
  currentElevationM: number;
  progressPercent: number;
  waitingForModel: boolean;
  showCompletedNotice: boolean;
  onSkip: () => void;
}

/**
 * Franja arquitectónica minimalista superpuesta sobre el Entorno 3D durante la simulación
 * de construcción por niveles. Respeta contraste AA sobre mapa satelital y desaparece
 * limpiamente al concluir la obra.
 */
export const Maps3DConstructionOverlay: React.FC<Maps3DConstructionOverlayProps> = ({
  stage,
  visibleLevelsCount,
  currentElevationM,
  progressPercent,
  waitingForModel,
  showCompletedNotice,
  onSkip,
}) => {
  const intl = useIntl();
  const isEn = intl.locale === 'en';

  const isRunning = stage === 'site_prep' || stage === 'structure' || stage === 'finishing';
  if (!isRunning && !showCompletedNotice) {
    return null;
  }

  const activeLevel =
    visibleLevelsCount > 0
      ? CONSTRUCTION_LEVELS[Math.min(CONSTRUCTION_LEVELS.length - 1, visibleLevelsCount - 1)]
      : null;

  const phaseTitle = showCompletedNotice
    ? intl.formatMessage({ id: 'maps3d.construction.completedTitle' })
    : stage === 'site_prep'
      ? intl.formatMessage({ id: 'maps3d.construction.phase1' })
      : stage === 'structure'
        ? waitingForModel
          ? intl.formatMessage({ id: 'maps3d.construction.phase2Hold' })
          : intl.formatMessage({ id: 'maps3d.construction.phase2' })
        : intl.formatMessage({ id: 'maps3d.construction.phase3' });

  const phaseIndexLabel = showCompletedNotice
    ? intl.formatMessage({ id: 'maps3d.construction.completedSubtitle' })
    : stage === 'site_prep'
      ? '01 / 03'
      : stage === 'structure'
        ? activeLevel
          ? `02 / 03 · ${isEn ? activeLevel.labelEn : activeLevel.labelEs}`
          : '02 / 03'
        : '03 / 03';

  const clampedScale = Math.max(0.02, Math.min(1, progressPercent / 100));

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-none absolute inset-x-0 z-30 flex justify-center pl-3 pr-16 sm:px-6 transition-[bottom] duration-300 ${
        showCompletedNotice
          ? 'bottom-[calc(env(safe-area-inset-bottom)+7.25rem)] sm:bottom-[120px]'
          : 'bottom-[max(2.75rem,calc(env(safe-area-inset-bottom)+1.5rem))] sm:bottom-12'
      }`}
    >
      <div className="pointer-events-auto w-full max-w-md rounded-xl bg-[#0F0E0C]/82 backdrop-blur-md border border-[#C9A86A]/32 px-3.5 sm:px-4 py-3 shadow-[0_18px_48px_rgba(0,0,0,0.68)] transition-opacity duration-500">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="font-display text-base sm:text-[17px] leading-snug text-[#FAF8F5] truncate">
              {phaseTitle}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#D8D3C5]">
              <span>{phaseIndexLabel}</span>
              <span aria-hidden="true" className="text-[#C9A86A]/70">
                ·
              </span>
              <span className="font-mono tabular-nums text-[#E6D6B3]">
                +{currentElevationM.toFixed(1)} m
              </span>
              {!showCompletedNotice && (
                <>
                  <span aria-hidden="true" className="text-[#C9A86A]/70">
                    ·
                  </span>
                  <span className="font-mono tabular-nums text-[#C9C4B5]">
                    {Math.round(progressPercent)}%
                  </span>
                </>
              )}
            </div>
          </div>

          {isRunning && (
            <button
              type="button"
              onClick={onSkip}
              className="shrink-0 min-h-[40px] px-3.5 py-2 rounded-lg border border-white/18 text-xs font-medium text-[#FAF8F5] hover:bg-white/10 hover:border-[#C9A86A]/60 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
            >
              {intl.formatMessage({ id: 'maps3d.construction.skip' })}
            </button>
          )}
        </div>

        {/* Barra de avance fina en oro arquitectónico (solo transform scaleX para 60 FPS en compositor) */}
        <div
          aria-hidden="true"
          className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full bg-white/12"
        >
          <div
            className="h-full w-full origin-left bg-[#C9A86A] transition-transform duration-150 ease-out"
            style={{ transform: `scaleX(${showCompletedNotice ? 1 : clampedScale})` }}
          />
        </div>
      </div>
    </div>
  );
};
