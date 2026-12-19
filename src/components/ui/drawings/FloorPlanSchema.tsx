import React, { useId, useState } from 'react';
import { useIntl } from 'react-intl';
import type { UnitData } from '../../../types/brand';

export function FloorPlanSchema({ unit }: { unit: UnitData }) {
  const { formatMessage } = useIntl();
  const t = (key: string) => formatMessage({ id: 'catalog.' + key });
  const [upstairs, setUpstairs] = useState(false);
  const duplex = unit.typology !== 'Residencia';
  const garden = Boolean(unit.gardenArea);
  const hatch = useId();
  const floor = t(!duplex ? 'single' : upstairs ? 'private' : 'social');
  const description = [
    !upstairs && formatMessage({ id: 'catalog.planDescription' }, { view: t('view.' + unit.orientation) }),
    !upstairs && garden && t('garden') + '.',
    (upstairs || !duplex) && formatMessage({ id: 'catalog.planPrivate' }, { count: unit.rooms - 1 }),
  ].filter(Boolean).join(' ');

  return (
    <figure className="bg-[#FAF9F6] px-2 py-3">
      <div className="flex items-center justify-center flex-wrap gap-x-3 text-sm">
        {duplex ? ['social', 'private'].map(level => (
          <button type="button" key={level} aria-pressed={upstairs === (level === 'private')}
            onClick={() => setUpstairs(level === 'private')}
            className="min-h-11 px-2 cursor-pointer aria-pressed:font-semibold aria-pressed:underline underline-offset-4">
            {t(level)}
          </button>
        )) : <span>{floor}</span>}
      </div>
      <svg viewBox="0 0 320 224" className="mx-auto w-full max-w-[420px] my-2"
        role="img" aria-label={floor + '. ' + description} fontSize="15" textAnchor="middle" fill="#1B1813">
        <defs>
          <pattern id={hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V6" stroke="#C9C4B5" />
          </pattern>
        </defs>
        <rect x="2" y="2" width="316" height="220" stroke="#1B1813" strokeWidth="2" fill="white" />
        {upstairs ? (
          <>
            <rect x="3" y="3" width="138" height="150" fill="#EFEBE0" />
            <path d="M2 154H141V146 M141 122V2 M177 154H318" stroke="#1B1813" fill="none" />
            <text x="72" y="83">{t('suite')}</text>
            {Array.from({ length: unit.rooms - 1 }, (_, i) => (
              <g key={i} transform={`translate(177 ${2 + i * 152 / (unit.rooms - 1)})`}>
                <path d={`M0 0H141 M0 0V9 M0 31V${152 / (unit.rooms - 1)}`} stroke="#1B1813" fill="none" />
                <text x="71" y={76 / (unit.rooms - 1) + 5}>{t('bedroom')} {i + 2}</text>
              </g>
            ))}
            <text x="80" y="194">{t('entry')}</text>
          </>
        ) : (
          <>
            <rect x="3" y="3" width="314" height="58" fill={`url(#${hatch})`} />
            {garden && <>
              <rect x="3" y="3" width="154" height="58" fill="#DCE2D2" />
              <text x="80" y="37">{t('garden')}</text>
            </>}
            <text x={garden ? 236 : 160} y="37">{t('terrace')}</text>
            <path d="M2 62H318 M2 65H318 M2 154H74 M102 154H168 M196 154H318 M157 154V222"
              fill="none" stroke="#1B1813" />
            <path d="M74 154V126A28 28 0 0 1 102 154 M196 154V126A28 28 0 0 0 168 154"
              fill="none" stroke="#89775B" strokeWidth="0.7" />
            <text x={duplex ? 80 : 58} y="111">{t('living')}</text>
            <text x={duplex ? 237 : 155} y="111">{t('dining')}</text>
            <text x="80" y="193">{t('kitchen')}</text>
            {!duplex && <>
              <path d="M208 65V126" stroke="#1B1813" />
              <text x="263" y="102">{unit.rooms}</text>
              <text x="263" y="121">{t('bedrooms')}</text>
              <text x="237" y="193">{t('entry')}</text>
            </>}
          </>
        )}
        {duplex && <>
          <path d="M157 154V222M169 161H305V180H169Z" stroke="#1B1813" fill="none" />
          {Array.from({ length: 16 }, (_, i) => (
            <path key={i} d={`M${177 + i * 8} 161v19`} stroke="#89775B" />
          ))}
          <text x="237" y="206">{t('stairs')}</text>
        </>}
      </svg>
      <figcaption className="text-center text-xs text-[#594F40]">{t('scale')}</figcaption>
    </figure>
  );
}
