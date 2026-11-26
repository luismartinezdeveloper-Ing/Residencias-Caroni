import React, { useMemo } from 'react';
import { useIntl } from 'react-intl';
import type { SiteTopographyProfile } from './maps3dSiteData';
import { LIQUID_GLASS_DOCK_SURFACE } from './liquidGlassTokens';

interface Maps3DTopographyCardProps {
  topography: SiteTopographyProfile | null;
  verticalScale: number;
  isLoadingTopography: boolean;
}

export const Maps3DTopographyCard: React.FC<Maps3DTopographyCardProps> = ({
  topography,
  verticalScale,
  isLoadingTopography,
}) => {
  const intl = useIntl();
  const isEn = intl.locale === 'en';

  const elevationSvgPaths = useMemo(() => {
    if (!topography || topography.samples.length < 2) return null;

    const W = 240;
    const H = 64;
    const padX = 6;
    const padBottom = 8;
    const usableH = H - padBottom - 8;
    const maxRefRise = Math.max(topography.netRiseMeters, 400);
    const effectiveMax =
      maxRefRise / Math.min(2.6, Math.max(0.85, verticalScale * 0.72));

    const points = topography.samples.map((s, idx) => {
      const x = padX + (idx / (topography.samples.length - 1)) * (W - padX * 2);
      const ratio = Math.min(1, Math.max(0, s.riseMeters / effectiveMax));
      const y = H - padBottom - ratio * usableH;
      return { x, y };
    });

    const lineD = points
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
      .join(' ');
    const areaD = `${lineD} L ${(W - padX).toFixed(1)} ${(H - padBottom).toFixed(1)} L ${padX.toFixed(1)} ${(H - padBottom).toFixed(1)} Z`;

    return { lineD, areaD, width: W, height: H };
  }, [topography, verticalScale]);

  return (
    <figure
      className={`hidden lg:block absolute top-[70px] right-[76px] z-30 pointer-events-auto w-[272px] rounded-2xl px-4 pt-3 pb-3.5 ${LIQUID_GLASS_DOCK_SURFACE}`}
    >
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="font-display text-base leading-none text-[#1B1813]">
          {intl.formatMessage({ id: 'maps3d.topo.title' })}
        </span>
        <span className="font-mono text-[10px] tabular-nums text-[#5A554A]">
          {intl.formatMessage({ id: 'maps3d.topo.distance' })}
        </span>
      </figcaption>

      {topography && elevationSvgPaths ? (
        <>
          <svg
            viewBox={`0 0 ${elevationSvgPaths.width} ${elevationSvgPaths.height}`}
            className="w-full h-[54px] mt-2 overflow-visible"
            role="img"
            aria-label={
              isEn
                ? `Topographic profile: from ${Math.round(topography.parcelElevationMeters)} m at the parcel to ${Math.round(topography.avilaMaxElevationMeters)} m on El Ávila`
                : `Perfil topográfico: de ${Math.round(topography.parcelElevationMeters)} m en la parcela a ${Math.round(topography.avilaMaxElevationMeters)} m en El Ávila`
            }
          >
            <defs>
              <linearGradient id="avilaTopoFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#8C7452" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#8C7452" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={elevationSvgPaths.areaD} fill="url(#avilaTopoFill)" />
            <path
              d={elevationSvgPaths.lineD}
              fill="none"
              stroke="#8C7452"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <dl className="grid grid-cols-3 gap-2 mt-2.5 font-mono text-[11px] tabular-nums">
            <div>
              <dt className="text-[10px] text-[#5A554A]">
                {intl.formatMessage({ id: 'maps3d.topo.parcel' })}
              </dt>
              <dd className="text-[#1B1813] font-semibold">
                {Math.round(topography.parcelElevationMeters)} m
              </dd>
            </div>
            <div>
              <dt className="text-[10px] text-[#5A554A]">
                {intl.formatMessage({ id: 'maps3d.topo.rise' })}
              </dt>
              <dd className="text-[#75603F] font-semibold">
                +{Math.round(topography.netRiseMeters)} m
              </dd>
            </div>
            <div className="text-right">
              <dt className="text-[10px] text-[#5A554A]">
                {intl.formatMessage({ id: 'maps3d.topo.slope' })}
              </dt>
              <dd className="text-[#1B1813] font-semibold">
                {topography.averageSlopePercent.toFixed(1)}%
              </dd>
            </div>
          </dl>
        </>
      ) : (
        <p className="mt-2 text-xs text-[#5A554A] leading-relaxed">
          {intl.formatMessage({
            id: isLoadingTopography ? 'maps3d.topo.loading' : 'maps3d.topo.unavailable',
          })}
        </p>
      )}
    </figure>
  );
};
