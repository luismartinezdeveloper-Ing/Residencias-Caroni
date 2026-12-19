import React, { useRef, useState } from 'react';
import { Box, Menu, X } from 'lucide-react';
import { useIntl } from 'react-intl';
import { CaroniIsotype } from '../ui/CaroniIsotype';
import { useLocale } from '../../i18n/I18nProvider';
import { trackConversionEvent } from '../../services/analyticsService';

export type NavSection = 'obra' | 'galeria' | 'elevacion' | 'contacto';

interface ExperienceHeaderProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  onOpen3DModal: () => void;
  onPrefetch3D?: () => void;
}

export const ExperienceHeader: React.FC<ExperienceHeaderProps> = ({
  activeSection, onNavigate, onOpen3DModal, onPrefetch3D,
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
      className="fixed top-0 inset-x-0 z-50 pt-[env(safe-area-inset-top)] bg-[#FAF9F6] border-b border-[#1B1813]/15"
      onKeyDown={(e) => { if (e.key === 'Escape') closeMenu(); }}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false); }}
    >
      <div className="flex h-16 lg:h-20 items-center justify-between px-5 sm:px-[5vw]">
        <button
          type="button"
          onClick={() => { closeMenu(); onNavigate('obra'); }}
          className="inline-flex items-center gap-2 lg:gap-3 cursor-pointer min-h-11 font-serif text-[clamp(1.15rem,5.6vw,1.45rem)] lg:text-[30px] tracking-tight"
        >
          <CaroniIsotype size={32} color="#806542" className="lg:size-10" />
          Residencias Caroní
        </button>

        <div className="flex items-center gap-2 sm:gap-5 lg:order-last">
          <div role="group" aria-label={intl.formatMessage({ id: 'header.lang.aria' })} className="flex items-center">
            {(['es', 'en'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                aria-pressed={locale === lang}
                className="cursor-pointer min-h-11 px-2 font-meta text-xs tracking-wider text-[#716C62] aria-pressed:text-[#1B1813] aria-pressed:font-semibold aria-pressed:underline underline-offset-6"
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
            className="lg:hidden cursor-pointer h-11 px-1"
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
          className={`${expanded ? 'flex' : 'hidden'} absolute top-full inset-x-0 flex-col px-6 pb-4 shadow-md bg-[#FAF9F6] lg:static lg:flex lg:flex-row lg:items-center lg:gap-[2.4vw] lg:p-0 lg:shadow-none font-meta text-[11px] tracking-[0.15em]`}
        >
          {(['obra', 'galeria', 'elevacion', 'contacto'] as const).map((section) => (
            <button
              key={section}
              type="button"
              onClick={() => { closeMenu(); onNavigate(section); }}
              aria-current={section === activeSection ? 'location' : undefined}
              className="text-left min-h-11 cursor-pointer hover:text-[#775C38] aria-current:underline decoration-[#8C7452] underline-offset-8"
            >
              {intl.formatMessage({ id: 'header.nav.' + section })}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { closeMenu(); onOpen3DModal(); }}
            onMouseEnter={onPrefetch3D}
            onFocus={onPrefetch3D}
            className="flex items-center gap-2 min-h-11 cursor-pointer hover:text-[#775C38]"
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
