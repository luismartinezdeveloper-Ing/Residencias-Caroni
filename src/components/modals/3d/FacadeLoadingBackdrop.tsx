import React from 'react';
import { OptimizedPicture } from '../../ui/OptimizedPicture';

const FRONT_FACADE_WITH_TITLE_SRC =
  '/planos/Professional_architectural_orthographic_front_elevation_2K_20261027142540.jpg';
const FRONT_FACADE_AMBIENT_SRC = '/imagen/exterior/RC-exterior.frontal-hd.jpeg';

interface FacadeLoadingBackdropProps {
  title: string;
  subtitle?: string;
  progressPercent?: number;
  footerLabel?: string;
  hidden?: boolean;
  fadeOutOnReady?: boolean;
  className?: string;
}

/**
 * Pantalla de carga arquitectónica con la fachada frontal oficial de Residencias Caroní
 * (lámina con inscripción «RESIDENCIAS CARONÍ») sobre un velo ambiental del render frontal.
 */
export const FacadeLoadingBackdrop: React.FC<FacadeLoadingBackdropProps> = ({
  title,
  subtitle,
  progressPercent,
  footerLabel,
  hidden = false,
  fadeOutOnReady = false,
  className = '',
}) => {
  const hasNumericProgress =
    typeof progressPercent === 'number' && Number.isFinite(progressPercent);
  const clampedProgress = hasNumericProgress
    ? Math.max(0, Math.min(100, Math.round(progressPercent)))
    : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-hidden={hidden}
      className={`absolute inset-0 flex flex-col items-center justify-center overflow-hidden bg-[#0F0E0C] px-5 py-6 text-center select-none pointer-events-none ${
        fadeOutOnReady
          ? `transition-opacity duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              hidden ? 'opacity-0' : 'opacity-100'
            }`
          : ''
      } ${className}`}
    >
      {/* Fondo ambiental sutil del render frontal exterior */}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <OptimizedPicture
          src={FRONT_FACADE_AMBIENT_SRC}
          alt=""
          priority
          disableWrapper
          className="h-full w-full object-cover object-center opacity-25 scale-105 blur-[2px]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0F0E0C]/80 via-[#0F0E0C]/60 to-[#0F0E0C]/92" />
      </div>

      {/* Lámina protagonista de la fachada frontal con «RESIDENCIAS CARONÍ» íntegro */}
      <div className="relative z-10 flex flex-col items-center max-w-md w-full">
        <div className="w-[min(248px,36vh)] sm:w-[min(320px,42vh)] aspect-square rounded-2xl overflow-hidden border border-[#C9A86A]/40 bg-[#EFECE3] shadow-[0_24px_60px_rgba(0,0,0,0.78)]">
          <OptimizedPicture
            src={FRONT_FACADE_WITH_TITLE_SRC}
            alt="Fachada frontal de Residencias Caroní, Altamira"
            priority
            disableWrapper
            className="h-full w-full object-contain object-center"
          />
        </div>

        <p className="mt-4 font-display text-xl sm:text-2xl leading-tight text-[#FAF8F5] text-balance [text-shadow:0_2px_14px_rgba(0,0,0,0.75)]">
          {title}
        </p>

        {subtitle && (
          <p className="mt-1 max-w-sm text-[12.5px] sm:text-[13px] leading-relaxed text-[#D8D3C5]">
            {subtitle}
          </p>
        )}

        <div
          className="relative mt-3.5 h-[3px] w-48 sm:w-56 overflow-hidden rounded-full bg-[#2A261F]"
          aria-hidden="true"
        >
          {hasNumericProgress ? (
            <div
              className="h-full rounded-full bg-[#C9A86A] transition-[width] duration-300 ease-out"
              style={{ width: `${clampedProgress}%` }}
            />
          ) : (
            <span className="terrain-load-bar absolute inset-y-0 left-0 w-1/3 rounded-full bg-[#C9A86A]" />
          )}
        </div>

        {footerLabel && (
          <span className="mt-2 font-mono text-[10px] tabular-nums tracking-[0.12em] text-[#C9C4B5]/80">
            {footerLabel}
          </span>
        )}
      </div>
    </div>
  );
};
