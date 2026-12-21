import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Waves } from 'lucide-react';
import { motion, useInView, useMotionValueEvent, useScroll, useTransform } from 'motion/react';
import { useIntl } from 'react-intl';
import { RESIDENCE_VIEWS } from '../../data/curatedViews';
import { OptimizedPicture } from '../ui/OptimizedPicture';

const [terrace, room] = RESIDENCE_VIEWS.JN;
const motionQuery = '(prefers-reduced-motion: reduce)';

// The curved opening follows the cantilever, then grows beyond all four edges.
function opening(t: number) {
  const halfWidth = 0.49 * t + 0.14 * t ** 4;
  const halfHeight = 0.41 * t + 0.23 * t ** 3;
  const x = 0.46 + 0.04 * t;
  const left = x - halfWidth;
  const right = x + halfWidth;
  const top = 0.5 - halfHeight;
  const bottom = 0.5 + halfHeight;
  const radius = 0.23 * t;
  const slope = 0.16 * t * (1 - t);
  return `M ${left} ${top}
    L ${right - radius} ${top + slope}
    Q ${right} ${top + slope} ${right} ${top + slope + radius}
    L ${right} ${bottom - slope / 3}
    L ${left + radius} ${bottom}
    Q ${left} ${bottom} ${left} ${bottom - radius} Z`;
}

export function GardenPassage() {
  const { formatMessage } = useIntl();
  const t = (key: string) => formatMessage({ id: 'project.garden.' + key });
  const track = useRef<HTMLDivElement>(null);
  // The room starts fully clipped, so native lazy loading alone waits until the reveal.
  const near = useInView(track, { once: true, margin: '400px 0px' });
  const [inside, setInside] = useState(false);
  const [reduced, setReduced] = useState(() => window.matchMedia(motionQuery).matches);
  const { scrollYProgress: progress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const reveal = useTransform(progress, [0.1, 0.9], [0, 1], { ease: x => x * x * (3 - 2 * x) });
  const mask = useTransform(reveal, opening);
  const outerScale = useTransform(reveal, [0, 1], [1, 1.08]);
  const innerScale = useTransform(reveal, [0, 0.8], [0.82, 1]);
  const titleOpacity = useTransform(progress, [0, 0.15, 0.85, 1], [1, 0, 0, 1]);
  useMotionValueEvent(progress, 'change', value => setInside(value >= 0.5));

  useEffect(() => {
    const media = window.matchMedia(motionQuery);
    const sync = () => setReduced(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  function changeView() {
    track.current?.scrollIntoView({
      block: inside ? 'start' : 'end',
      behavior: reduced ? 'instant' : 'smooth',
    });
  }

  const Arrow = inside ? ArrowUp : ArrowDown;
  return (
    <div ref={track} id="jardin-norte" className="relative -mx-[5vw] h-[245svh] bg-[#1B1813] text-white">
      <div className="sticky top-0 isolate h-dvh overflow-hidden">
        <svg width="0" height="0" aria-hidden="true" className="absolute">
          <defs>
            <clipPath id="garden-curve" clipPathUnits="objectBoundingBox">
              <motion.path d={mask} />
            </clipPath>
          </defs>
        </svg>
        <motion.div className="absolute inset-0" aria-hidden={inside} style={{ scale: reduced ? 1 : outerScale }}>
          <OptimizedPicture disableWrapper src={terrace.image} sizes="max(100vw, 150svh)"
            className="size-full object-cover object-[47%_50%]"
            alt={formatMessage({ id: 'gallery.slide.' + terrace.id + '.subtitle' })} />
        </motion.div>
        <div className="absolute inset-0" aria-hidden={!inside}
          style={{ clipPath: reduced ? 'none' : 'url(#garden-curve)', visibility: reduced && !inside ? 'hidden' : 'visible' }}>
          <motion.div className="size-full" style={{ scale: reduced ? 1 : innerScale }}>
            <OptimizedPicture disableWrapper priority={near} src={room.image} sizes="max(100vw, 150svh)"
              className="size-full object-cover object-[56%_55%]"
              alt={formatMessage({ id: 'gallery.slide.' + room.id + '.subtitle' })} />
          </motion.div>
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
        <button type="button" aria-label={t('reduce')} title={t('reduce')} aria-pressed={reduced}
          onClick={() => setReduced(!reduced)}
          className="btn-apple btn-apple-glass-dark absolute top-[calc(5.75rem+env(safe-area-inset-top))] right-[5vw] size-12 aria-pressed:bg-white aria-pressed:text-[#1B1813]">
          <Waves size={20} aria-hidden="true" />
        </button>
        <div className="absolute left-[5vw] right-[max(5vw,5.5rem)] bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:bottom-[calc(1.25rem+env(safe-area-inset-bottom))]">
          <motion.h3 className="mb-[5svh] leading-none tracking-[-0.04em] text-[clamp(2.5rem,min(12vw,15svh),8rem)]"
            style={{ opacity: reduced ? 1 : titleOpacity }}>
            <span className="font-meta flex items-center gap-4 mb-3 text-[11px]">
              <span aria-hidden="true" className="w-9 h-px bg-current" />
              {formatMessage({ id: 'catalog.name.JN' })}
            </span>
            {t(inside ? 'room' : 'terrace')}
          </motion.h3>
          <div className="flex items-center justify-between gap-2">
            <div aria-hidden="true" className="hidden min-[370px]:flex items-center gap-2 sm:gap-4 text-[11px] tracking-widest">
              01
              <div className="w-[clamp(2rem,12vw,14rem)] h-px bg-white/40">
                <motion.div className="origin-left h-0.5 bg-white" style={{ scaleX: reduced ? Number(inside) : progress }} />
              </div>
              02
            </div>
            <button type="button" onClick={changeView} className="btn-apple btn-apple-glass-dark px-4 min-h-12 text-xs sm:text-sm">
              {t(inside ? 'back' : 'enter')} <Arrow size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
