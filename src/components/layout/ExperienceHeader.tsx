import React, { useRef, useState } from 'react';
import { Box, Menu, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { CaroniIsotype } from '../ui/CaroniIsotype';
import { useLocale } from '../../i18n/I18nProvider';
import { trackConversionEvent } from '../../services/analyticsService';

export const NAV_SECTIONS = ['proyecto', 'residencias', 'galeria', 'elevacion', 'contacto'] as const;
export type NavSection = 'obra' | typeof NAV_SECTIONS[number];

interface ExperienceHeaderProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpen3DModal: () => void;
}

export const ExperienceHeader: React.FC<ExperienceHeaderProps> = ({
  activeSection, onNavigate, onOpen3DModal,
}) => {
  const intl = useIntl();
  const { locale, setLocale } = useLocale();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  function closeMenu() {
    if (expanded) toggle.current?.focus();
    setExpanded(false);
  }

  return (
    <header
      className="fixed top-0 inset-x-0 z-50 pt-[env(safe-area-inset-top)] bg-[#FAF9F6]/98 border-b border-[#1B1813]/15"
      onKeyDown={(e) => { if (e.key === 'Escape') closeMenu(); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false); }}
    >
      <div className="flex h-16 lg:h-20 items-center justify-between px-2 min-[370px]:px-4 sm:px-[5vw]">
        <button
          type="button"
          onClick={() => { closeMenu(); onNavigate('obra'); }}
          aria-current={activeSection === 'obra' ? 'location' : undefined}
          className="inline-flex items-center gap-2 xl:gap-3 cursor-pointer min-h-11 font-serif text-[clamp(1rem,5.3vw,1.45rem)] xl:text-[30px] tracking-tight"
        >
          <CaroniIsotype size={32} color="#806542" className="hidden min-[360px]:block lg:size-10" />
          Residencias Caroní
        </button>

        <div className="flex items-center shrink-0 sm:gap-5 lg:order-last">
          <div role="group" aria-label={intl.formatMessage({ id: 'header.lang.aria' })} className="flex items-center">
            {(['es', 'en'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                aria-pressed={locale === lang}
                className="cursor-pointer min-h-11 min-w-11 font-meta text-xs tracking-wider text-[#716C62] aria-pressed:text-[#1B1813] aria-pressed:font-semibold aria-pressed:underline underline-offset-6"
                onClick={() => {
                  setLocale(lang);
                  trackConversionEvent('locale_change', { locale: lang });
                }}
              >
                {lang.toUpperCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            ref={toggle}
            className="lg:hidden cursor-pointer h-11 w-11 grid place-items-center border-l border-[#8C7452]/30"
            aria-label={intl.formatMessage({ id: 'header.menu' })}
            aria-expanded={expanded}
            aria-controls="main-nav"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <X /> : <Menu strokeWidth={1.4} />}
          </button>
        </div>

        <nav
          id="main-nav"
          className={`${expanded ? 'flex' : 'hidden'} absolute top-full inset-x-0 flex-col px-[5vw] py-4 shadow-md bg-[#FAF9F6] max-lg:max-h-[calc(100dvh-4rem-env(safe-area-inset-top))] max-lg:overflow-y-auto lg:static lg:flex lg:flex-row lg:items-center lg:gap-[1.25vw] xl:gap-[2vw] lg:p-0 lg:shadow-none font-meta text-[11px] tracking-[0.15em] lg:max-xl:tracking-[0.08em]`}
        >
          {NAV_SECTIONS.map((section) => (
            <button
              key={section}
              type="button"
              onClick={() => { closeMenu(); onNavigate(section); }}
              aria-current={section === activeSection ? 'location' : undefined}
              className="text-left min-h-11 max-lg:py-4 max-lg:border-t max-lg:border-[#8C7452]/30 max-lg:text-sm cursor-pointer hover:text-[#775C38] aria-[current=location]:text-[#705536] aria-[current=location]:underline decoration-[#8C7452] underline-offset-8"
            >
              {intl.formatMessage({ id: 'header.nav.' + section })}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { closeMenu(); onOpen3DModal(); }}
            className="flex items-center justify-center gap-2 min-h-11 px-3 xl:px-5 border border-[#8C7452]/60 cursor-pointer hover:bg-[#EFEBE0] transition-colors"
            title={intl.formatMessage({ id: 'header.nav.model3d.title' })}
          >
            <Box className="size-4 text-[#775C38]" aria-hidden="true" />
            {intl.formatMessage({ id: 'header.nav.model3d' })}
          </button>
        </nav>
      </div>
    </header>
  );
};
