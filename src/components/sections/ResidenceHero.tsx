import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUpRight, Play, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { getMediaAssetUrl } from '../../config/mediaConfig';
import { useModalA11y } from '../../hooks/useModalA11y';
import { trackConversionEvent } from '../../services/analyticsService';

interface ResidenceHeroProps {
  onExplore?: () => void;
  onRequestVisit?: () => void;
}

export function ResidenceHero({ onExplore, onRequestVisit }: ResidenceHeroProps) {
  const { formatMessage } = useIntl();
  const [film, setFilm] = useState<string | null>(null);
  const Explore = onExplore ? 'button' : 'a';
  const Visit = onRequestVisit ? 'button' : 'a';
  const close = () => setFilm(null);
  const panel = useModalA11y<HTMLDialogElement>(Boolean(film), close, { trap: false, autoFocus: false });

  useEffect(() => {
    if (film) panel.current?.showModal();
  }, [film, panel]);

  function playFilm() {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
    const mobile = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches ||
      connection?.saveData || /^(slow-2g|2g)$/.test(connection?.effectiveType ?? '');
    setFilm(getMediaAssetUrl('/videos/residencias_caroni_master_film' + (mobile ? '_mobile' : '') + '.mp4'));
    trackConversionEvent('video_adaptive_stream', { tier: mobile ? 'eco_540p' : 'hd_1080p' });
  }

  return (
    <section id="obra" tabIndex={-1} className="grid grid-cols-1 lg:grid-cols-[45%_55%] min-h-svh pt-[calc(4rem+env(safe-area-inset-top))] lg:pt-[calc(5rem+env(safe-area-inset-top))] bg-[#FAF9F6]">
      <div className="relative flex flex-col justify-center px-[6vw] lg:px-[5vw] py-[3svh] lg:py-24">
        <h1 className="font-serif text-[clamp(2rem,min(10.4vw,5.25svh),3.75rem)] lg:text-[5vw] tracking-[-0.045em] leading-[0.99]">
          <span className="flex items-center gap-4 mb-[2svh] lg:mb-8 text-[11px] font-meta text-[#735935] font-medium">
            <span aria-hidden="true" className="w-10 h-px bg-[#8C7452]" />
            Altamira · Caracas
          </span>
          {formatMessage({ id: 'hero.headline' })}{' '}
          <em className="text-[#795F3B] whitespace-nowrap">El Ávila</em>
        </h1>

        <div className="mt-[3svh] lg:mt-12 flex flex-col sm:flex-row items-center gap-1 sm:gap-6 lg:flex-wrap text-sm font-medium">
          <Explore
            href={onExplore ? undefined : '#residencias'}
            onClick={onExplore}
            className="flex items-center justify-center gap-5 min-h-12 lg:min-h-14 px-6 w-full sm:w-auto bg-[#1B1813] hover:bg-[#544531] text-[#FAF9F6] cursor-pointer transition-colors"
          >
            {formatMessage({ id: 'hero.explore' })}
            <ArrowDown size={17} strokeWidth={1.5} aria-hidden="true" />
          </Explore>
          <Visit
            href={onRequestVisit ? undefined : '#contacto'}
            onClick={() => {
              trackConversionEvent('cta_schedule_click', { section: 'obra' });
              onRequestVisit?.();
            }}
            className="flex items-center justify-center gap-2 min-h-11 cursor-pointer hover:text-[#735935] underline underline-offset-8 decoration-[#8C7452]"
          >
            {formatMessage({ id: 'cta.button.schedule' })}
            <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </Visit>
        </div>

        <p className="hidden lg:block absolute bottom-10 text-[#635B4D] font-meta text-[10px]">
          {formatMessage({ id: 'hero.architecture' })} &nbsp; / &nbsp; Añil Arquitectura
        </p>
      </div>

      <div className="relative -order-1 lg:order-none min-h-[clamp(13rem,44svh,100vw)] bg-[#E6E2D9]">
        <img
          src="/imagen/exterior/caroni-800.webp"
          srcSet="/imagen/exterior/caroni-800.webp 800w, /imagen/exterior/caroni-1600.webp 1600w"
          sizes="(min-width: 1024px) 55vw, 100vw"
          alt={formatMessage({ id: 'hero.alt' })}
          fetchPriority="high"
          width="800"
          height="800"
          className="absolute inset-0 h-full w-full object-cover object-[50%_37%]"
        />
        {onExplore && <button
          type="button"
          onClick={playFilm}
          className="absolute bottom-5 left-[6vw] lg:bottom-8 lg:left-9 flex items-center gap-3 min-h-11 rounded-full px-5 bg-[#1B1813]/80 text-white hover:bg-[#1B1813] transition-colors cursor-pointer text-xs font-medium"
        >
          <Play size={14} fill="currentColor" aria-hidden="true" />
          {formatMessage({ id: 'hero.film' })}
          <span className="pl-3 border-l border-white/40 font-normal">01:38</span>
        </button>}
      </div>

      {film && (
        <dialog ref={panel} onClose={close} aria-label={formatMessage({ id: 'hero.film' })}
          className="m-auto text-white bg-black backdrop:bg-black/95 open:flex flex-col items-center justify-center">
          <button type="button" onClick={close} aria-label={formatMessage({ id: 'dialog.close' })}
            className="self-end text-white size-12 flex items-center justify-center cursor-pointer">
            <X />
          </button>
          <video src={film} autoPlay controls playsInline tabIndex={0} aria-describedby="film-description"
            aria-label={formatMessage({ id: 'hero.film' })}
            className="max-h-[calc(100dvh-6rem)] w-full max-w-screen-xl" />
          <p id="film-description" className="sr-only">{formatMessage({ id: 'hero.filmDescription' })}</p>
        </dialog>
      )}
    </section>
  );
}
