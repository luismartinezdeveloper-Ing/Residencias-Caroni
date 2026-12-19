import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Building2, Check, List } from 'lucide-react';
import { useIntl } from 'react-intl';
import { UNITS_DATA } from '../../data/brandData';
import type { UnitData } from '../../types/brand';
import { trackConversionEvent, trackResidenceStep } from '../../services/analyticsService';
import { ResidenceSheet } from './ResidenceSheet';

const levels = ['Superior', 'P3', 'P2', 'PB + 1'];
const residences = levels.flatMap(level => UNITS_DATA
  .filter(unit => unit.level === level)
  .sort((a, b) => a.orientation.localeCompare(b.orientation)));

interface CatalogProps {
  unit: UnitData;
  onSelect: (unit: UnitData) => void;
  onRequestVisit: (unit: UnitData) => void;
}

export function ResidenceCatalog({ unit, onSelect, onRequestVisit }: CatalogProps) {
  const { formatMessage, locale } = useIntl();
  const t = (key: string) => formatMessage({ id: 'catalog.' + key });
  const [list, setList] = useState(() => window.matchMedia('(width < 48rem)').matches);
  const catalog = useRef<HTMLElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!catalog.current || typeof IntersectionObserver === 'undefined') return;
    let visible = false;
    let timer: number | undefined;
    function checkVisibility() {
      window.clearTimeout(timer);
      if (visible && !document.hidden) {
        timer = window.setTimeout(() => {
          trackResidenceStep('catalog_view', locale);
          observer.disconnect();
          document.removeEventListener('visibilitychange', checkVisibility);
        }, 750);
      }
    }
    const observer = new IntersectionObserver(entries => {
      visible = entries[entries.length - 1].intersectionRatio >= 0.1;
      checkVisibility();
    }, { threshold: 0.1 });
    observer.observe(catalog.current);
    document.addEventListener('visibilitychange', checkVisibility);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', checkVisibility);
    };
  }, [locale]);

  function select(next: UnitData) {
    onSelect(next);
    trackResidenceStep('residence_engaged', locale, next.id);
    trackConversionEvent('unit_selected', { section: 'residencias', unitId: next.id });
    if (window.matchMedia('(width < 64rem)').matches) {
      sheet.current?.focus({ preventScroll: true });
      sheet.current?.scrollIntoView({ block: 'start' });
    }
  }

  return (
    <section ref={catalog} id="residencias" aria-labelledby="catalog-title" tabIndex={-1}
      className="bg-[#EFEBE0] px-[5vw] py-12">
      <div className="mx-auto max-w-[1440px] grid lg:grid-cols-[38%_56%] gap-9 lg:gap-[6%]">
        <div ref={picker} className="scroll-mt-24">
          <p className="chapter">03 · {t('collection')}</p>
          <h2 id="catalog-title" className="chapter-title mt-5">{t('title')}</h2>
          <p className="mt-3 text-sm text-[#524A3F]">{t('intro')}</p>
          <div role="group" aria-label={t('mode')} className="mt-4 flex gap-6 border-b border-[#B7AB97]">
            {['elevation', 'list'].map(mode => {
              const Icon = mode === 'list' ? List : Building2;
              return (
                <button key={mode} type="button" aria-pressed={list === (mode === 'list')}
                  onClick={() => {
                    trackResidenceStep('catalog_view', locale);
                    setList(mode === 'list');
                  }}
                  className="flex items-center gap-2 min-h-11 cursor-pointer border-b-2 border-transparent aria-pressed:border-[#735935] text-sm aria-pressed:font-semibold hover:text-[#735935]">
                  <Icon size={16} aria-hidden="true" />{t(mode)}
                </button>
              );
            })}
          </div>

          {!list && (
            <div aria-hidden="true" className="grid grid-cols-2 text-center font-meta text-[11px] text-[#664F31] pt-6">
              <span>{t('view.Norte')}</span><span>{t('view.Sur')}</span>
              <svg className="col-span-2 mt-3 w-full" viewBox="0 0 480 40" fill="none" stroke="#69573E">
                <path d="M2 18 184 2l40 20L478 8v6L224 28 184 8 2 24Z" fill="#FAF9F6" />
                <path d="M17 23V40M463 15V40M184 8V40M224 28V40M36 22V40M444 16V40" />
                <path d="M45 40V21M51 40V20M57 40V20M63 40V19M69 40V19M75 40V18M405 40V18M411 40V18M417 40V17M423 40V17M429 40V17M435 40V16" stroke="#8C7452" strokeWidth="2" />
              </svg>
            </div>
          )}
          <ul className={list ? 'divide-y divide-[#B7AB97]' : 'catalog-elevation'}>
            {residences.map(home => {
              const active = unit.id === home.id;
              return (
                <li key={home.id}>
                  <button type="button" aria-pressed={active} aria-controls="residence-sheet"
                    onClick={() => select(home)}
                    className={`relative flex items-center w-full cursor-pointer hover:bg-[#E0D8C8] aria-pressed:bg-[#332B21] aria-pressed:text-white ${list
                      ? 'text-left py-2.5 px-3 justify-between gap-2'
                      : 'h-full justify-center text-center py-4 px-2'}`}>
                    <span>
                      <span className={list ? 'block font-serif text-xl leading-tight' : 'block font-serif text-xl sm:text-2xl'}>
                        {t('name.' + home.code)}
                      </span>
                      <span className="block text-xs mt-0.5">
                        {t('level.' + home.level)}
                        <span className={list ? '' : 'sr-only'}> · {t('view.' + home.orientation)}</span>
                      </span>
                    </span>
                    {active && <Check aria-hidden="true" size={16} className={list ? 'shrink-0' : 'absolute top-1 right-1'} />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-5 pr-12 lg:pr-0 text-xs leading-relaxed text-[#594F40]">{t('note')}</p>
        </div>

        <article id="residence-sheet" aria-labelledby="residence-name" tabIndex={-1} ref={sheet}
          className="min-w-0 scroll-mt-20">
          <button type="button" onClick={() => {
            const selected = picker.current?.querySelector<HTMLButtonElement>('li button[aria-pressed=true]');
            selected?.focus({ preventScroll: true });
            selected?.scrollIntoView({ block: 'center' });
          }} className="lg:hidden inline-flex gap-2 items-center min-h-11 text-sm cursor-pointer">
            <ArrowUp size={16} aria-hidden="true" />{t('back')}
          </button>
          <div onClickCapture={event => {
            if (event.target instanceof Element && event.target.closest('button')) {
              trackResidenceStep('residence_engaged', locale, unit.id);
            }
          }}>
            <ResidenceSheet unit={unit} onRequestVisit={onRequestVisit} />
          </div>
        </article>
      </div>
    </section>
  );
}
