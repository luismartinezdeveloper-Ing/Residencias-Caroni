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
    <section id="obra" tabIndex={-1} className="relative isolate flex min-h-svh flex-col justify-end bg-[#1B1813] text-[#FAF9F6] pt-[calc(4rem+env(safe-area-inset-top))] lg:pt-[calc(5rem+env(safe-area-inset-top))]">
      <div className="absolute inset-x-0 bottom-0 top-[calc(4rem+env(safe-area-inset-top))] lg:top-[calc(5rem+env(safe-area-inset-top))] -z-10">
        <picture>
          <source media="(min-aspect-ratio: 1/1)" srcSet="/imagen/exterior/caroni-altamira-800.webp 800w, /imagen/exterior/caroni-altamira-1600.webp 1600w" />
          <img
            src="/imagen/exterior/caroni-800.webp"
            srcSet="/imagen/exterior/caroni-800.webp 800w, /imagen/exterior/caroni-1600.webp 1600w"
            alt={formatMessage({ id: 'hero.alt' })}
            fetchPriority="high"
            width="800"
            height="800"
            className="size-full object-cover object-top"
          />
        </picture>
        <div className="hero-shade absolute inset-0" />
      </div>

      <div className="px-[5vw] pt-32 pb-[max(3rem,8svh)]">
        <h1 className="font-serif text-[clamp(2.55rem,6vw,6.75rem)] tracking-[-0.04em] leading-[0.98]">
          <span className="flex items-center gap-4 mb-5 text-[11px] font-meta font-medium">
            <span aria-hidden="true" className="w-12 h-px bg-[#D8C29F]" />
            Altamira · Caracas
          </span>
          {formatMessage({ id: 'hero.headline' })}{' '}
          <em className="block">{formatMessage({ id: 'hero.landscape' })}</em>
        </h1>

        <div className="mt-7 sm:mt-10 flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-8 text-sm font-medium">
          <Explore
            href={onExplore ? undefined : '#residencias'}
            onClick={onExplore}
            className="flex items-center justify-center gap-7 min-h-12 lg:min-h-14 px-6 text-[#1B1813] hover:bg-[#EFEBE0] bg-[#FAF9F6] cursor-pointer transition-colors"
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
            className="flex items-center justify-center gap-3 min-h-11 cursor-pointer hover:text-[#E9D5B5] underline underline-offset-8 decoration-white/60"
          >
            {formatMessage({ id: 'cta.button.schedule' })}
            <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </Visit>
        </div>

        {onExplore && <button
          type="button"
          onClick={playFilm}
          className="group absolute right-[5vw] top-[calc(5.25rem+env(safe-area-inset-top))] md:top-auto md:right-[max(6rem,5vw)] md:bottom-[max(3rem,8svh)] flex items-center gap-3 text-left cursor-pointer text-xs"
        >
          <span className="grid place-items-center rounded-full border border-white/75 size-12 lg:size-16 bg-black/50 group-hover:bg-white group-hover:text-[#1B1813] transition-colors">
            <Play size={16} fill="currentColor" aria-hidden="true" />
          </span>
          <span className="sr-only md:not-sr-only">
            {formatMessage({ id: 'hero.film' })}
            <span className="block tracking-widest text-[10px] mt-1">01:38</span>
          </span>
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
