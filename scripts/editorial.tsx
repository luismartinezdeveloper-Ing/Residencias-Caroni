import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IntlProvider } from 'react-intl';
import type { Plugin } from 'vite';
import { ResidenceHero } from '../src/components/sections/ResidenceHero';
import { ProjectStory } from '../src/components/sections/ProjectStory';
import { BRAND_INFO, UNITS_DATA } from '../src/data/brandData';
import { MESSAGES, type SupportedLocale } from '../src/i18n/messages';
import { metadata, pageLocale, paths, urls } from '../src/i18n/seo';

function renderPage(template: string, locale: SupportedLocale) {
  const { title, url, meta, schema } = metadata(locale);
  const messages = MESSAGES[locale];
  const head = renderToStaticMarkup(<>
    <title>{title}</title>
    {Object.entries(meta).map(([key, content]) => key.startsWith('og:')
      ? <meta key={key} property={key} content={content} />
      : <meta key={key} name={key} content={content} />)}
    <link rel="canonical" href={url} />
    <link rel="alternate" hrefLang="es" href={urls.es} />
    <link rel="alternate" hrefLang="en" href={urls.en} />
    <link rel="alternate" hrefLang="x-default" href={urls.es} />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
  </>);
  const body = renderToStaticMarkup(
    <IntlProvider locale={locale} messages={messages}>
      <header className="font-sans absolute inset-x-0 z-10 flex items-center justify-between bg-[#FAF9F6] px-5 sm:px-[5vw] h-16 lg:h-20">
        <span className="font-serif text-xl">{BRAND_INFO.name}</span>
        <nav className="flex underline">
          <a className="grid place-items-center size-11" href={paths.es} hrefLang="es">ES</a>
          <a className="grid place-items-center size-11" href={paths.en} hrefLang="en">EN</a>
        </nav>
      </header>
      <main className="font-sans">
        <ResidenceHero />
        <ProjectStory />
        <section id="residencias" className="p-8 max-w-3xl mx-auto space-y-4">
          <h2 className="text-3xl">{messages['catalog.title']}</h2>
          <p>{meta.description}</p>
          <ul>{UNITS_DATA.map(unit => (
            <li key={unit.id}>{messages['catalog.name.' + unit.code]} · {messages['catalog.view.' + unit.orientation]}</li>
          ))}</ul>
          <p>{BRAND_INFO.location}</p>
          <a id="contacto" className="inline-flex items-center min-h-11 underline" href={'mailto:' + BRAND_INFO.contactEmail}>{BRAND_INFO.contactEmail}</a>
        </section>
      </main>
      <footer className="p-8 text-center">{meta.author}</footer>
    </IntlProvider>
  );
  return template.replace('lang="es"', `lang="${locale}"`)
    .replace('<!-- metadata -->', () => head)
    .replace('<!-- editorial -->', () => body);
}

// Reutilizar el HTML ya procesado por Vite (incluidos hashes y módulos) en ambas rutas.
export function editorial(): Plugin {
  return {
    name: 'caroni-editorial',
    enforce: 'post',
    transformIndexHtml(html, context) {
      if (context.server) {
        const path = new URL(context.originalUrl || context.path, 'http://localhost').pathname;
        return renderPage(html, pageLocale(path));
      }
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        if (index?.type !== 'asset') this.error('Falta la plantilla index.html');
        const template = String(index.source);
        index.source = renderPage(template, 'es');
        this.emitFile({ type: 'asset', fileName: 'en.html', source: renderPage(template, 'en') });
      },
    },
  };
}
