import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Building2, Check, List } from 'lucide-react';
import { useIntl } from 'react-intl';
import { motion, useScroll, useTransform } from 'motion/react';
import { OptimizedPicture } from '../ui/OptimizedPicture';
import { UNITS_DATA } from '../../data/brandData';
import type { UnitData } from '../../types/brand';
import { trackConversionEvent, trackResidenceStep } from '../../services/analyticsService';
import { ResidenceSheet } from './ResidenceSheet';

const levels = ['Superior', 'P3', 'P2', 'PB + 1'];
const residences = levels.flatMap(level => UNITS_DATA
  .filter(unit => unit.level === level)
  .sort((a, b) => a.orientation.localeCompare(b.orientation)));

interface CatalogProps {
  reduced: boolean;
  unit: UnitData;
  onSelect: (unit: UnitData) => void;
  onRequestVisit: (unit: UnitData) => void;
}

export function ResidenceCatalog({ unit, onSelect, onRequestVisit, reduced }: CatalogProps) {
  const { formatMessage, locale } = useIntl();
  const t = (key: string) => formatMessage({ id: 'catalog.' + key });
  const [list, setList] = useState(false);
  const catalog = useRef<HTMLElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: picker, offset: ['start end', 'start 70%'] });
  const pullBack = useTransform(scrollYProgress, [0, 1], [1.6, 1]);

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
    sheet.current?.focus({ preventScroll: true });
    sheet.current?.scrollIntoView({ block: 'start' });
  }

  function returnToPicker() {
    const selected = picker.current?.querySelector<HTMLButtonElement>('li button[aria-pressed=true]');
    if (!selected || !catalog.current || !picker.current) return;
    selected.focus({ preventScroll: true });
    const height = picker.current.getBoundingClientRect().bottom - catalog.current.getBoundingClientRect().top;
    if (height <= window.innerHeight) {
      catalog.current.scrollIntoView({ block: 'start' });
    } else {
      selected.scrollIntoView({ block: 'center' });
    }
  }

  return (
    <section ref={catalog} id="residencias" aria-labelledby="catalog-title" tabIndex={-1}
      className="bg-[#EFEBE0] border-t-[calc(5rem+env(safe-area-inset-top))] border-[#1B1813]">
      <div ref={picker} className="relative isolate overflow-hidden bg-[#1B1813] text-white">
        {!list && (
          <motion.div aria-hidden="true" className="catalog-facade absolute top-0 -z-10"
            style={{ scale: reduced ? 1 : pullBack }}>
            <OptimizedPicture src="/imagen/exterior/RC-exterior.frontal-lejos-hd.jpeg" alt=""
              rootMargin="500px 0px" sizes="clamp(650px, 90svh, 1080px)" className="size-full object-cover" />
          </motion.div>
        )}
        <div className={`mx-auto max-w-[1600px] px-[5vw] ${list ? 'py-9' : 'catalog-elevation'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
            <div>
              <p className="chapter text-white">03 · {t('collection')}</p>
              <h2 id="catalog-title" className="chapter-title mt-2">{t('title')}</h2>
            </div>
            <div role="group" aria-label={t('mode')} className="flex rounded-full p-1 bg-black/50 border border-white/40 backdrop-blur-lg">
              {['elevation', 'list'].map(mode => {
                const Icon = mode === 'list' ? List : Building2;
                return (
                  <button key={mode} type="button" aria-pressed={list === (mode === 'list')}
                    onClick={() => {
                      trackResidenceStep('catalog_view', locale);
                      setList(mode === 'list');
                    }}
                    className="btn-apple px-4 min-h-11 text-sm hover:bg-white/15 aria-pressed:bg-[#FAF9F6] aria-pressed:text-[#1B1813]">
                    <Icon size={16} aria-hidden="true" />{t(mode)}
                  </button>
                );
              })}
            </div>
          </div>
          {!list && (
            <div aria-hidden="true" className="flex items-center justify-between font-meta text-[10px] tracking-widest sm:text-xs">
              <span>{t('view.Norte')}</span><span>{t('view.Sur')}</span>
            </div>
          )}
          <ul aria-label={t('intro')} className={list ? 'mt-6 divide-y divide-white/25' : 'catalog-markers'}>
            {residences.map(home => {
              const active = unit.id === home.id;
              return (
                <li key={home.id}>
                  <button type="button" aria-pressed={active} aria-controls="residence-sheet"
                    onClick={() => select(home)}
                    className={list
                      ? 'w-full cursor-pointer text-left py-2.5 px-3 hover:bg-white/10 aria-pressed:bg-[#EFEBE0] aria-pressed:text-[#1B1813]'
                      : 'catalog-marker'}>
                    <span className={list ? 'flex w-full items-center justify-between' : 'catalog-label'}>
                      <span>
                        <span className={`block font-serif leading-tight text-balance ${list ? 'text-xl' : 'text-base md:text-xl'}`}>
                          {t('name.' + home.code)}
                        </span>
                        <span className={list ? 'block text-xs' : 'sr-only md:not-sr-only md:block md:text-xs'}>
                          {t('level.' + home.level)}
                          <span className={list ? '' : 'sr-only'}> · {t('view.' + home.orientation)}</span>
                        </span>
                      </span>
                      {active && <Check aria-hidden="true" size={16} className="shrink-0" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className={`text-xs leading-relaxed text-balance pr-14 sm:px-14 sm:text-center ${list ? 'mt-6' : 'self-center'}`}>{t('note')}</p>
        </div>
      </div>
      <div className="mx-auto max-w-[990px] w-[90vw] py-9">
        <article id="residence-sheet" aria-labelledby="residence-name" tabIndex={-1} ref={sheet}
          className="min-w-0 scroll-mt-20">
          <button type="button" onClick={returnToPicker}
            className="inline-flex gap-2 items-center min-h-11 mb-3 text-sm cursor-pointer">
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
