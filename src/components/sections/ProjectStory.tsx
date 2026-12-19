import React from 'react';
import { useIntl } from 'react-intl';
import { OptimizedPicture } from '../ui/OptimizedPicture';

export function ProjectStory() {
  const { formatMessage } = useIntl();
  return (
    <section aria-labelledby="project-title" className="bg-[#FAF9F6] px-[5vw] py-14 lg:py-[7vw]">
      <div className="mx-auto max-w-[1440px] grid md:grid-cols-2 gap-9 md:gap-[8%] items-center">
        <div className="md:order-last max-w-xl">
          <p className="chapter">01 · {formatMessage({ id: 'header.nav.obra' })}</p>
          <h2 id="project-title" className="chapter-title mt-6">{formatMessage({ id: 'project.title' })}</h2>
          <p className="mt-6 text-[#524A3F] text-[15px] lg:text-base leading-relaxed max-w-md">
            {formatMessage({ id: 'project.body' })}
          </p>
          <div className="mt-9 pt-5 border-t border-[#8C7452]/40">
            <p className="font-meta text-[10px] text-[#705536]">{formatMessage({ id: 'hero.architecture' })}</p>
            <p className="font-serif text-2xl mt-1">Añil Arquitectura</p>
            <p className="text-sm text-[#524A3F]">Arq. Juan Carlos Láncara</p>
          </div>
        </div>
        <OptimizedPicture
          src="/imagen/exterior/RC.exterior.ventanal.jpeg"
          alt={formatMessage({ id: 'project.alt' })}
          sizes="(min-width: 768px) 42vw, 90vw"
          wrapperClassName="relative aspect-[6/5] md:aspect-square overflow-hidden"
          className="size-full object-cover"
        />
      </div>
    </section>
  );
}
