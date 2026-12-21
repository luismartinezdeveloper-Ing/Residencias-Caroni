import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'motion/react';
import { useIntl } from 'react-intl';
import { BRAND_INFO } from '../../data/brandData';
import { OptimizedPicture } from '../ui/OptimizedPicture';
import { StoryMotionToggle, type StoryMotion } from './StoryMotion';

function Panorama({ alt }: { alt: string }) {
  const base = '/imagen/exterior/caroni-avila';
  return (
    <picture className="block size-full">
      <source
        type="image/webp"
        srcSet={`${base}-800.webp 800w, ${base}-1600.webp 1600w`}
        sizes="max(100vw, 178svh)"
      />
      <img
        src={base + '.jpg'} alt={alt} width="1200" height="675" loading="lazy" decoding="async"
        className="size-full object-cover object-[56%_0%]"
      />
    </picture>
  );
}

export function ProjectStory({ controls }: { controls?: StoryMotion }) {
  const { formatMessage } = useIntl();
  const t = (id: string) => formatMessage({ id: 'project.' + id });
  const track = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const animate = controls && !controls.reduced;
  const pullBack = useTransform(scrollYProgress, [0, 1], [1.07, 1]);
  const fade = useTransform(scrollYProgress, [0, 0.22, 1], [1, 0, 0]);
  const curve = useTransform(scrollYProgress, [0, 0.45, 1], ['0% 0%', '44% 19%', '0% 0%']);
  const rise = useTransform(scrollYProgress, [0, 1], ['-28%', '0%']);
  const scene = 'isolate flex min-h-dvh flex-col justify-end overflow-hidden px-[5vw] pt-32 pb-[max(2rem,7svh)] [@media(max-height:480px)]:pt-20 [@media(max-height:480px)]:pb-4';
  const title = 'mt-[min(1rem,3svh)] max-w-[16ch] [@media(max-height:480px)]:max-w-[80%] text-balance text-[clamp(2.25rem,min(10.8vw,10svh),7rem)] tracking-[-0.04em] leading-[0.98]';
  const description = 'mt-[min(1rem,3svh)] max-w-lg text-sm leading-relaxed text-pretty';
  return (
    <div ref={track} id="proyecto" tabIndex={-1} className="relative isolate bg-[#1B1813] text-white">
      {controls && (
        <div className="sticky top-0 h-dvh -mb-[100dvh] z-10 pointer-events-none [&>button]:pointer-events-auto">
          <StoryMotionToggle {...controls} />
        </div>
      )}
      <section aria-labelledby="project-title" className={`${scene} ${animate ? 'sticky top-0' : 'relative'}`}>
        <motion.div className="absolute inset-0 origin-top -z-20" style={{ scale: animate ? pullBack : 1 }}>
          <Panorama alt={t('alt')} />
        </motion.div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/90 via-black/35 to-transparent [@media(max-height:480px)]:bg-black/25" />
        <motion.div style={{ opacity: animate ? fade : 1 }}>
          <p className="chapter text-white">01 · Altamira</p>
          <h2 id="project-title" className={title}>{t('title')}</h2>
          <p className={description}>{t('body')}</p>
          <dl className="mt-[4svh] flex gap-[6vw]">
            {['north', 'south'].map(direction => (
              <div key={direction}>
                <dt className="font-meta text-[11px]">{t(direction)}</dt>
                <dd className="mt-1 font-serif text-xl md:text-3xl">{t(direction + '.view')}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-[3svh] mr-16 text-xs text-balance">{t('caption')}</p>
        </motion.div>
      </section>
      <motion.section aria-labelledby="architecture-title" className={`relative ${scene} bg-[#1B1813]`}
        style={{ borderTopLeftRadius: animate ? curve : 0 }}>
        <motion.div className="absolute inset-0 -z-20" style={{ y: animate ? rise : 0 }}>
          <OptimizedPicture src="/imagen/exterior/RC-exterior.calle-acceso.jpeg" alt={t('architecture.alt')}
            disableWrapper={!controls} rootMargin="500px 0px" sizes="max(132vw, 150svh)"
            className="size-full object-cover object-[42%_47%] scale-150 landscape:scale-[1.32]" />
        </motion.div>
        <div className="absolute inset-0 -z-10 hero-shade [@media(max-height:480px)]:bg-black/30" />
        <p className="chapter text-white">02 · {formatMessage({ id: 'hero.architecture' })}</p>
        <h2 id="architecture-title" className={title}>{t('architecture.title')}</h2>
        <p className={description}>{t('architecture.body')}</p>
        <div className="mt-[4svh] mr-16 border-l border-white/60 pl-4">
          <p className="font-serif text-2xl md:text-3xl">{BRAND_INFO.architectShort}</p>
          <p className="text-sm">{t('architect')}</p>
        </div>
      </motion.section>
    </div>
  );
}
