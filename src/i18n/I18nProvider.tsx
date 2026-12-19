import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { IntlProvider } from 'react-intl';
import { metadata, pageLocale, paths } from './seo';
import { MESSAGES, SupportedLocale } from './messages';

const LOCALE_STORAGE_KEY = 'caroni_locale';

interface LocaleContextValue {
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale) => void;
  toggleLocale: () => void;
}

const LocaleContext = createContext<LocaleContextValue>({
  locale: 'es',
  setLocale: () => {},
  toggleLocale: () => {},
});

function currentLocale(): SupportedLocale {
  return typeof window === 'undefined' ? 'es' : pageLocale(window.location.pathname);
}

function syncMetadata(locale: SupportedLocale) {
  const { title, url, meta, schema } = metadata(locale);
  document.documentElement.lang = locale;
  document.title = title;
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
  for (const [key, content] of Object.entries(meta)) {
    document.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.setAttribute('content', content);
  }
  const json = document.querySelector('script[type="application/ld+json"]');
  if (json) json.textContent = JSON.stringify(schema);
  if (new URLSearchParams(location.search).has('docs')) {
    document.querySelector('meta[name="robots"]')?.setAttribute('content', 'noindex, nofollow');
  }
}

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<SupportedLocale>(currentLocale);

  useEffect(() => {
    const restore = () => setLocaleState(currentLocale());
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);

  useEffect(() => {
    syncMetadata(locale);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
      } catch {
        // No-op seguro
      }
    }
  }, [locale]);

  const setLocale = (next: SupportedLocale) => {
    if (next === locale) return;
    const { search, hash } = window.location;
    window.history.pushState(null, '', paths[next] + search + hash);
    setLocaleState(next);
  };

  const toggleLocale = () => {
    setLocale(locale === 'es' ? 'en' : 'es');
  };

  const value = useMemo<LocaleContextValue>(
    () => ({ locale, setLocale, toggleLocale }),
    [locale]
  );

  return (
    <LocaleContext.Provider value={value}>
      <IntlProvider locale={locale} defaultLocale="es" messages={MESSAGES[locale]}>
        {children}
      </IntlProvider>
    </LocaleContext.Provider>
  );
};

export function useLocale(): LocaleContextValue {
  return useContext(LocaleContext);
}
