import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUpRight, Play, X } from 'lucide-react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useIntl } from 'react-intl';
import { getMediaAssetUrl } from '../../config/mediaConfig';
import { trackConversionEvent } from '../../services/analyticsService';

interface ResidenceHeroProps {
  reduced?: boolean;
  onExplore?: () => void;
  onRequestVisit?: () => void;
}

export function ResidenceHero({ onExplore, onRequestVisit, reduced = true }: ResidenceHeroProps) {
  const { formatMessage } = useIntl();
  const [film, setFilm] = useState<string | null>(null);
  const Explore = onExplore ? 'button' : 'a';
  const Visit = onRequestVisit ? 'button' : 'a';
  const player = useRef<HTMLVideoElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const hero = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: hero, offset: ['start start', 'end start'] });
  const drift = useTransform(scrollYProgress, [0, 1], ['0%', '32%']);

  function close() {
    restoreFocus.current = true;
    setFilm(null);
  }

  useEffect(() => {
    const video = player.current;
    if (!video) {
      if (restoreFocus.current) {
        trigger.current?.scrollIntoView({ block: 'nearest' });
        trigger.current?.focus({ preventScroll: true });
      }
      restoreFocus.current = false;
      return;
    }
    video.scrollIntoView({ block: 'start', behavior: 'instant' });
    video.focus({ preventScroll: true });
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.intersectionRatio < 0.5) setFilm(null);
    }, { threshold: 0.5 });
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [film]);

  function playFilm() {
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
    const mobile = window.matchMedia('(max-width: 767px), (pointer: coarse)').matches ||
      connection?.saveData || /^(slow-2g|2g)$/.test(connection?.effectiveType ?? '');
    setFilm(getMediaAssetUrl('/videos/residencias_caroni_master_film' + (mobile ? '_mobile' : '') + '.mp4'));
    trackConversionEvent('video_adaptive_stream', { tier: mobile ? 'eco_540p' : 'hd_1080p' });
  }

  return (
    <section ref={hero} id="obra" tabIndex={-1} className="relative isolate flex min-h-svh flex-col justify-end bg-[#1B1813] text-[#FAF9F6] pt-[calc(4rem+env(safe-area-inset-top))] lg:pt-[calc(5rem+env(safe-area-inset-top))] has-[video]:h-dvh has-[video]:overflow-clip">
      <div className="absolute inset-0 -z-10 overflow-hidden" aria-hidden={Boolean(film)}>
        <motion.picture className="block size-full" style={{ y: reduced || film ? 0 : drift }}>
          <source media="(max-aspect-ratio: 2/3)" sizes="67svh"
            srcSet="/imagen/exterior/caroni-vertical-800.webp 800w, /imagen/exterior/caroni-vertical-1600.webp 1600w" />
          <img
            src="/imagen/exterior/caroni-800.webp"
            srcSet="/imagen/exterior/caroni-800.webp 800w, /imagen/exterior/caroni-1600.webp 1600w, /imagen/exterior/RC-exterior.frontal-lejos-hd.webp 2400w"
            sizes="max(100vw, 100svh)"
            alt={formatMessage({ id: 'hero.alt' })}
            fetchPriority="high"
            width="800"
            height="800"
            className="size-full object-cover object-[50%_16%]"
          />
        </motion.picture>
        <div className="hero-shade absolute inset-0" />
      </div>

      <div inert={Boolean(film)} className="hero-copy px-[5vw] pt-[min(8rem,9svh)] pb-[max(1rem,8svh)] transition-opacity duration-300 inert:transition-[opacity,visibility] inert:opacity-0 inert:invisible">
        <h1 className="font-serif text-[clamp(2.55rem,6vw,6.75rem)] tracking-[-0.04em] leading-[0.98]">
          <span className="flex items-center gap-4 mb-5 text-[11px] font-meta font-medium">
            <span aria-hidden="true" className="w-12 h-px bg-[#D8C29F]" />
            Altamira · Caracas
          </span>
          {formatMessage({ id: 'hero.headline' })}{' '}
          <em className="block">{formatMessage({ id: 'hero.landscape' })}</em>
        </h1>

        <div className="mt-[min(2.5rem,4svh)] flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 text-sm font-medium">
          <Explore
            href={onExplore ? undefined : '#residencias'}
            onClick={onExplore}
            className="btn-apple btn-apple-glass gap-5 min-h-12 lg:min-h-14 px-5"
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
            className="btn-apple btn-apple-glass-dark gap-3 min-h-12 lg:min-h-14 px-5"
          >
            {formatMessage({ id: 'cta.button.schedule' })}
            <ArrowUpRight size={16} strokeWidth={1.5} aria-hidden="true" />
          </Visit>
        </div>

        {onExplore && <button
          ref={trigger}
          type="button"
          onClick={playFilm}
          className="btn-apple btn-apple-glass-dark absolute scroll-mt-[calc(5.25rem+env(safe-area-inset-top))] right-[5vw] top-[calc(5.25rem+env(safe-area-inset-top))] lg:top-auto lg:right-[max(6rem,5vw)] lg:bottom-[8svh] gap-3 text-left text-xs size-12 lg:w-auto lg:h-14 lg:px-5"
        >
          <Play size={16} fill="currentColor" aria-hidden="true" />
          <span className="sr-only lg:not-sr-only">
            {formatMessage({ id: 'hero.film' })}
            <span className="block tracking-widest text-[10px] mt-1">01:38</span>
          </span>
        </button>}
      </div>

      {film && (
        <div className="absolute inset-0 bg-black motion-safe:transition-opacity duration-300 starting:opacity-0"
          onKeyDown={event => {
            if (event.key === 'Escape' && !document.fullscreenElement) close();
          }}>
          <video ref={player} src={film} autoPlay controls playsInline tabIndex={0} onEnded={close}
            aria-describedby="film-description" aria-label={formatMessage({ id: 'hero.film' })}
            className="size-full object-contain" />
          <button type="button" onClick={close} aria-label={formatMessage({ id: 'dialog.close' })}
            className="btn-apple btn-apple-glass-dark fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] size-12">
            <X aria-hidden="true" />
          </button>
          <p id="film-description" className="sr-only">{formatMessage({ id: 'hero.filmDescription' })}</p>
        </div>
      )}
    </section>
  );
}
