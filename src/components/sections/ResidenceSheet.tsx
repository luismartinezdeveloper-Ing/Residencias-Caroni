import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Box, Images, MessageSquare, PanelsTopLeft } from 'lucide-react';
import { useIntl } from 'react-intl';
import { RESIDENCE_VIEWS } from '../../data/curatedViews';
import { trackConversionEvent, trackResidenceStep } from '../../services/analyticsService';
import type { UnitData } from '../../types/brand';
import { OptimizedPicture } from '../ui/OptimizedPicture';
import { FloorPlanSchema } from '../ui/drawings/FloorPlanSchema';

export interface SheetProps {
  unit: UnitData;
  onOpen3D: (unit: UnitData) => void;
  onOpenAdvisor: (unit: UnitData) => void;
  onRequestVisit: (unit: UnitData) => void;
}

export function ResidenceSheet({ unit, onRequestVisit, onOpen3D, onOpenAdvisor }: SheetProps) {
  const { formatMessage, locale } = useIntl();
  const t = (key: string) => formatMessage({ id: 'catalog.' + key });

  return (
    <>
      <div aria-live="polite" aria-atomic="true">
        <p className="text-[#664F31] font-meta text-[11px]">
          {t('level.' + unit.level)} · {t('view.' + unit.orientation)}
        </p>
        <h3 id="residence-name" className="mt-2 text-[2.5rem] leading-none xl:text-[3.5rem] tracking-[-0.035em]">{t('name.' + unit.code)}</h3>
      </div>
      <ResidenceMedia key={unit.id} unit={unit} />
      <p className="mt-5 font-serif text-xl lg:text-2xl leading-tight text-[#453A2C]">{t('story.' + unit.code)}</p>
      <ResidenceAreas unit={unit} />
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-medium">
        <button type="button" aria-haspopup="dialog"
          className="inline-flex w-full sm:w-auto items-center justify-center gap-5 min-h-12 bg-[#1B1813] hover:bg-[#544531] text-[#FAF9F6] px-6 cursor-pointer"
          onClick={() => {
            trackConversionEvent('cta_schedule_click', { section: 'residencias', unitId: unit.id });
            trackResidenceStep('residence_visit_open', locale, unit.id);
            onRequestVisit(unit);
          }}>
          {formatMessage({ id: 'cta.button.schedule' })}<ArrowUpRight size={17} aria-hidden="true" />
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => onOpen3D(unit)}
          className="inline-flex min-h-11 items-center gap-2 cursor-pointer hover:underline underline-offset-4">
          <Box size={17} aria-hidden="true" />{t('model')}
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => onOpenAdvisor(unit)}
          className="inline-flex min-h-11 items-center gap-2 cursor-pointer hover:underline underline-offset-4">
          <MessageSquare size={17} aria-hidden="true" />{t('advisor')}
        </button>
      </div>
    </>
  );
}

function ResidenceMedia({ unit }: { unit: UnitData }) {
  const { formatMessage } = useIntl();
  const [index, setIndex] = useState(0);
  const [plan, setPlan] = useState(false);
  const slides = RESIDENCE_VIEWS[unit.code];
  const slide = slides[index];

  return (
    <>
      <div className="flex justify-between items-center flex-wrap gap-x-4 mt-2">
        <div className="flex gap-5">
          {[false, true].map(showPlan => {
            const Icon = showPlan ? PanelsTopLeft : Images;
            return (
              <button key={String(showPlan)} type="button" aria-pressed={plan === showPlan}
                onClick={() => setPlan(showPlan)}
                className="inline-flex min-h-11 items-center gap-2 text-sm cursor-pointer border-b-2 border-transparent aria-pressed:border-[#735935] aria-pressed:font-semibold hover:text-[#735935]">
                <Icon aria-hidden="true" size={16} />{formatMessage({ id: showPlan ? 'catalog.plan' : 'catalog.images' })}
              </button>
            );
          })}
        </div>
        {!plan && (
          <div className="flex items-center text-xs tabular-nums">
            <button type="button" className="size-11 grid place-items-center cursor-pointer hover:bg-white"
              aria-label={formatMessage({ id: 'gallery.prevSlide' })}
              onClick={() => setIndex((index + slides.length - 1) % slides.length)}>
              <ArrowLeft size={17} />
            </button>
            <span aria-live="polite">{index + 1} / {slides.length}</span>
            <button type="button" className="size-11 grid place-items-center cursor-pointer hover:bg-white"
              aria-label={formatMessage({ id: 'gallery.nextSlide' })}
              onClick={() => setIndex((index + 1) % slides.length)}>
              <ArrowRight size={17} />
            </button>
          </div>
        )}
      </div>
      {plan ? <FloorPlanSchema unit={unit} /> : (
        <figure className="relative">
          <OptimizedPicture
            src={slide.image}
            alt={formatMessage({ id: 'gallery.slide.' + slide.id + '.title' })}
            sizes="(min-width: 1100px) 990px, 90vw"
            wrapperClassName="relative aspect-[3/2] sm:aspect-[2/1] lg:max-h-[max(320px,44svh)] w-full"
            className="size-full object-cover"
          />
          <figcaption aria-live="polite" className="absolute bottom-0 left-0 bg-[#1B1813]/85 text-white text-xs px-3 py-2">
            {formatMessage({ id: 'gallery.slide.' + slide.id + '.dock' })}
            {slide.illustrative && ' · ' + formatMessage({ id: 'gallery.illustrativeNote' })}
          </figcaption>
        </figure>
      )}
    </>
  );
}

function ResidenceAreas({ unit }: { unit: UnitData }) {
  const { formatMessage, formatNumber } = useIntl();
  const t = (key: string) => formatMessage({ id: 'catalog.' + key });
  const [feet, setFeet] = useState(false);
  const areas = {
    interior: unit.interiorArea,
    exterior: unit.terraceArea + (unit.gardenArea ?? 0),
    total: unit.totalArea,
  };

  function area(metres: number) {
    const precision = feet ? 0 : 2;
    return formatNumber(feet ? metres / 0.3048 ** 2 : metres, {
      minimumFractionDigits: precision, maximumFractionDigits: precision,
    }) + (feet ? ' ft²' : ' m²');
  }

  return (
    <>
      <div className="flex justify-between items-center gap-2 mt-2 text-sm">
        <span>{formatMessage({ id: 'catalog.rooms' }, { count: unit.rooms })}</span>
        <div role="group" aria-label={t('units')} className="flex">
          {['m²', 'ft²'].map(measure => (
            <button key={measure} type="button" aria-pressed={feet === (measure === 'ft²')}
              className="size-11 cursor-pointer aria-pressed:font-semibold aria-pressed:underline underline-offset-4 hover:text-[#735935]"
              onClick={() => setFeet(measure === 'ft²')}>{measure}</button>
          ))}
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-1 border-y border-[#B7AB97] py-3">
        {Object.entries(areas).map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-[#664F31]">{t(label)}</dt>
            <dd className="text-base sm:text-2xl font-serif tabular-nums">{area(value)}</dd>
          </div>
        ))}
      </dl>
      {unit.gardenArea && (
        <p className="text-xs text-[#594F40] mt-2">
          {t('exterior')}: {t('terrace')} {area(unit.terraceArea)} + {t('garden')} {area(unit.gardenArea)}
        </p>
      )}
    </>
  );
}
