import React from 'react';
import { useIntl } from 'react-intl';
import { BRAND_INFO } from '../../data/brandData';

function FilmStill({ scene, alt }: { scene: 'avila' | 'terrazas'; alt: string }) {
  const base = '/imagen/exterior/caroni-' + scene;
  return (
    <picture className="block bg-[#EFEBE0]">
      <source
        type="image/webp"
        srcSet={`${base}-800.webp 800w, ${base}-1600.webp 1600w`}
        sizes="(min-width: 768px) min(50vw, 800px), 90vw"
      />
      <img
        src={base + '.jpg'} alt={alt} width="1200" height="675" loading="lazy" decoding="async"
        className="w-full aspect-[3/2] md:aspect-[5/4] xl:aspect-[3/2] object-cover"
      />
    </picture>
  );
}

export function ProjectStory({ children }: React.PropsWithChildren) {
  const { formatMessage } = useIntl();
  const t = (id: string) => formatMessage({ id: 'project.' + id });
  return (
    <div className="bg-[#FAF9F6] px-[5vw]">
      <section id="proyecto" tabIndex={-1} aria-labelledby="project-title"
        className="mx-auto max-w-[1440px] grid md:grid-cols-[55%_1fr] gap-7 md:gap-[7%] items-center py-12 lg:py-[6vw]">
        <div className="md:order-last">
          <p className="chapter">01 · Altamira</p>
          <h2 id="project-title" className="chapter-title mt-5 text-balance">{t('title')}</h2>
          <p className="mt-5 text-[#524A3F] text-[15px] lg:text-base leading-relaxed max-w-md">{t('body')}</p>
          <dl className="grid grid-cols-2 gap-3 mt-7 pt-4 border-t border-[#8C7452]/40">
            {['north', 'south'].map(direction => (
              <div key={direction}>
                <dt className="font-meta text-[11px] text-[#705536]">{t(direction)}</dt>
                <dd className="font-serif text-xl lg:text-2xl leading-tight mt-1">{t(direction + '.view')}</dd>
              </div>
            ))}
          </dl>
        </div>
        <figure>
          <FilmStill scene="avila" alt={t('alt')} />
          <figcaption className="mt-3 text-xs text-[#645A4E]">{t('caption')}</figcaption>
        </figure>
      </section>

      <section aria-labelledby="architecture-title">
        <div className="mx-auto max-w-[1440px] text-center py-12 lg:py-[5vw] border-t border-[#8C7452]/40">
          <p className="chapter">02 · {formatMessage({ id: 'hero.architecture' })}</p>
          <h2 id="architecture-title" className="chapter-title mt-5 text-balance">{t('architecture.title')}</h2>
          <p className="mx-auto mt-5 text-[#524A3F] text-[15px] lg:text-base leading-relaxed max-w-xl text-pretty">{t('architecture.body')}</p>
          <div className="mt-6">
            <p className="font-serif text-2xl">{BRAND_INFO.architectShort}</p>
            <p className="text-sm text-[#524A3F]">{t('architect')}</p>
          </div>
        </div>
        {children ?? <div className="mx-auto max-w-3xl pb-12"><FilmStill scene="terrazas" alt={t('architecture.alt')} /></div>}
      </section>
    </div>
  );
}
