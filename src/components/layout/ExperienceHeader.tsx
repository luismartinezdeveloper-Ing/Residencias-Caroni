import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { useIntl } from 'react-intl';
import { CaroniIsotype } from '../ui/CaroniIsotype';
import { UnitData } from '../../types/brand';
import { Sparkles } from 'lucide-react';
import { useLocale } from '../../i18n/I18nProvider';
import { trackConversionEvent } from '../../services/analyticsService';

/**
 * Residencias Caroní · Altamira, Caracas
 * Encabezado Arquitectónico Institucional (Diseño Simplificado de Autor)
 * Arquitectura: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Desarrollo & Experiencia Interactiva: Ing. Luis Martinez (luismartinez.developer@gmail.com)
 */

export type NavSection = 'obra' | 'galeria' | 'elevacion' | 'contacto';

interface ExperienceHeaderProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  selectedUnit: UnitData;
  onSelectUnit: (unit: UnitData) => void;
  onOpen3DModal: () => void;
  onPrefetch3D?: () => void;
  isVideoEnded?: boolean;
}

export const ExperienceHeader: React.FC<ExperienceHeaderProps> = ({
  activeSection,
  onNavigate,
  onOpen3DModal,
  onPrefetch3D,
  isVideoEnded = false,
}) => {
  const intl = useIntl();
  const { locale, setLocale } = useLocale();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isHoveredTop, setIsHoveredTop] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      // Reveal header as soon as user begins scrolling down (> 25px)
      setIsScrolled(window.scrollY > 25);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    // Check initial position on mount
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isHeaderVisible = isScrolled || isHoveredTop || isVideoEnded;

  const navItems = [
    { id: 'obra' as NavSection, label: intl.formatMessage({ id: 'header.nav.obra' }) },
    { id: 'galeria' as NavSection, label: intl.formatMessage({ id: 'header.nav.galeria' }) },
    { id: 'elevacion' as NavSection, label: intl.formatMessage({ id: 'header.nav.elevacion' }) },
    { id: 'contacto' as NavSection, label: intl.formatMessage({ id: 'header.nav.contacto' }) },
  ];

  return (
    <>
      {/* Zona táctil/hover en el borde superior para revelar suavemente el header al pasar el mouse si se encuentra en el tope */}
      {!isScrolled && (
        <div
          onMouseEnter={() => setIsHoveredTop(true)}
          className="fixed top-0 left-0 right-0 h-10 z-40 pointer-events-auto"
          aria-hidden="true"
        />
      )}

      <header
        onMouseEnter={() => setIsHoveredTop(true)}
        onMouseLeave={() => setIsHoveredTop(false)}
        onFocusCapture={() => setIsHoveredTop(true)}
        onBlurCapture={() => setIsHoveredTop(false)}
        className={`fixed top-0 inset-x-0 z-50 pt-[env(safe-area-inset-top)] transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${isHeaderVisible
            ? 'translate-y-0 opacity-100 pointer-events-auto shadow-xs'
            : '-translate-y-full opacity-0 pointer-events-none'
          } ${isScrolled
            ? 'bg-[#FAF9F6]/88 backdrop-blur-md border-b border-[#1B1813]/8'
            : 'bg-[#FAF9F6]/95 backdrop-blur-md border-b border-[#1B1813]/10 shadow-md'
          }`}
      >
        {/* 1. Franja Superior Institucional: Únicamente el lema de autor centrado */}
        <div
          className={`max-w-7xl mx-auto px-4 sm:px-6 flex justify-center items-center overflow-hidden transition-all duration-500 ${isScrolled
              ? 'h-0 opacity-0 border-transparent py-0'
              : 'h-7 sm:h-9 py-1 border-b border-[#C9C4B5]/35 opacity-100'
            }`}
        >
          <span className="font-display lowercase italic text-[11px] sm:text-[13px] text-[#1B1813]/75 tracking-[0.18em] sm:tracking-[0.28em] select-none text-center truncate">
            {intl.formatMessage({ id: 'header.tagline' })}
          </span>
        </div>

        {/* 2. Barra de Navegación Principal */}
        <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-2 md:py-2.5 lg:py-3 flex items-center justify-between gap-2 md:gap-2.5 lg:gap-4">
          {/* Logotipo & Firma de Autor */}
          <div
            onClick={() => onNavigate('obra')}
            className="flex items-center space-x-2 sm:space-x-2.5 lg:space-x-3 cursor-pointer group select-none min-w-0 shrink"
          >
            <CaroniIsotype size={24} color="#1B1813" className="shrink-0 sm:w-7 sm:h-7" />
            <div className="border-l border-[#C9C4B5] pl-2 sm:pl-2.5 lg:pl-3 min-w-0">
              <div className="font-display text-[15px] min-[390px]:text-base sm:text-xl lg:text-2xl tracking-tight text-[#1B1813] leading-none whitespace-nowrap truncate group-hover:text-[#8C7452] transition-colors">
                Residencias Caroní
              </div>
              <div className="font-meta text-[9px] lg:text-[10px] text-[#8C8678] mt-0.5 tracking-[0.16em] lg:tracking-[0.22em] hidden xl:block whitespace-nowrap">
                {intl.formatMessage({ id: 'header.subtitle' })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Acceso directo a Maqueta 3D siempre visible en la fila principal móvil (< 1024px: teléfono y tableta) */}
            <button
              type="button"
              onClick={onOpen3DModal}
              onTouchStart={onPrefetch3D}
              onFocus={onPrefetch3D}
              aria-label={intl.formatMessage({ id: 'header.nav.model3d.title' })}
              className="lg:hidden font-meta text-[10px] sm:text-[11px] px-2.5 min-[390px]:px-3 sm:px-3.5 min-h-[36px] whitespace-nowrap shrink-0 flex items-center gap-1.5 rounded-full cursor-pointer bg-[#8C7452]/10 text-[#5E4B30] border border-[#8C7452]/35 hover:bg-[#8C7452]/18 hover:text-[#1B1813] font-semibold tracking-wider sm:tracking-[0.12em] active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
            >
              <Sparkles className="w-3 h-3 text-[#8C7452] shrink-0" aria-hidden="true" />
              <span className="hidden min-[360px]:inline">
                {intl.formatMessage({ id: 'header.nav.model3d' })}
              </span>
              <span className="min-[360px]:hidden">3D</span>
            </button>

            {/* Selector Sobrio de Idioma ES / EN */}
            <div
              role="group"
              aria-label={intl.formatMessage({ id: 'header.lang.aria' })}
              className="inline-flex items-center border border-[#C9C4B5]/70 bg-[#FAF8F5]/90 p-0.5 rounded-full shrink-0"
            >
              <button
                type="button"
                onClick={() => {
                  setLocale('es');
                  trackConversionEvent('locale_change', { locale: 'es' });
                }}
                aria-pressed={locale === 'es'}
                className={`font-meta text-[10px] px-2 sm:px-2.5 lg:px-2 min-h-[32px] lg:min-h-[28px] rounded-full inline-flex items-center justify-center tracking-widest transition-colors cursor-pointer ${
                  locale === 'es'
                    ? 'bg-[#1B1813] text-[#FAF9F6] font-semibold'
                    : 'text-[#5A554A] hover:text-[#1B1813]'
                }`}
              >
                ES
              </button>
              <button
                type="button"
                onClick={() => {
                  setLocale('en');
                  trackConversionEvent('locale_change', { locale: 'en' });
                }}
                aria-pressed={locale === 'en'}
                className={`font-meta text-[10px] px-2 sm:px-2.5 lg:px-2 min-h-[32px] lg:min-h-[28px] rounded-full inline-flex items-center justify-center tracking-widest transition-colors cursor-pointer ${
                  locale === 'en'
                    ? 'bg-[#1B1813] text-[#FAF9F6] font-semibold'
                    : 'text-[#5A554A] hover:text-[#1B1813]'
                }`}
              >
                EN
              </button>
            </div>

            {/* Menú Cápsula Unificado (Escritorio lg+) */}
            <nav className="hidden lg:flex items-center gap-0.5 lg:gap-1 bg-[#FAF8F5]/90 p-1 border border-[#C9C4B5]/70 shrink-0 rounded-full shadow-xs">
              {navItems.map((item) => {
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`relative font-meta text-[9.5px] lg:text-[11px] px-2 lg:px-3.5 py-1.5 whitespace-nowrap shrink-0 transition-all duration-200 flex items-center cursor-pointer rounded-full tracking-normal lg:tracking-wider active:scale-95 ${item.id === 'contacto'
                        ? 'bg-[#1B1813] text-[#FAF9F6] font-semibold hover:bg-[#2d2820]'
                        : isActive
                          ? 'text-[#1B1813] font-semibold'
                          : 'text-[#8C8678] hover:text-[#1B1813]'
                      }`}
                  >
                    <span>{item.label}</span>
                    {isActive && item.id !== 'contacto' && (
                      <motion.span
                        layoutId="activeNavUnderlineDesktop"
                        className="absolute bottom-0 left-2 lg:left-2.5 right-2 lg:right-2.5 h-[2px] bg-[#8C7452]"
                        transition={{ type: 'spring', stiffness: 450, damping: 35 }}
                      />
                    )}
                  </button>
                );
              })}

              {/* Separador fino de autor */}
              <span className="w-[1px] h-3.5 bg-[#C9C4B5]/60 mx-0.5 lg:mx-1 shrink-0" />

              {/* Botón Maqueta 3D integrado */}
              <button
                type="button"
                onClick={onOpen3DModal}
                onMouseEnter={onPrefetch3D}
                onFocus={onPrefetch3D}
                className="font-meta text-[9.5px] lg:text-[11px] px-2 lg:px-3.5 py-1.5 whitespace-nowrap shrink-0 transition-all flex items-center space-x-1 lg:space-x-1.5 cursor-pointer rounded-full text-[#75603F] hover:text-[#1B1813] hover:bg-[#8C7452]/10 font-semibold tracking-normal lg:tracking-wider active:scale-95"
                title={intl.formatMessage({ id: 'header.nav.model3d.title' })}
              >
                <Sparkles className="w-3 h-3 text-[#8C7452] shrink-0" />
                <span>{intl.formatMessage({ id: 'header.nav.model3d' })}</span>
              </button>
            </nav>
          </div>
        </div>

        {/* 3. Sub-Barra de Navegación Móvil (< 1024px: teléfono y tableta · compacta) */}
        <div className="lg:hidden border-t border-[#C9C4B5]/40 bg-[#FAF9F6]/95 backdrop-blur-md px-2.5 py-1.5 overflow-hidden">
          <div className="flex items-center justify-between min-[400px]:justify-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory px-0.5 scroll-smooth">
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`relative snap-start font-meta text-[10px] sm:text-[11px] px-3 sm:px-4 min-h-[34px] whitespace-nowrap transition-all duration-200 shrink-0 flex items-center space-x-1 rounded-full cursor-pointer tracking-wider active:scale-95 ${isActive
                      ? 'bg-[#1B1813] text-[#FAF9F6] font-semibold shadow-xs'
                      : 'text-[#5A554A] hover:text-[#1B1813] hover:bg-[#1B1813]/5'
                    }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>
    </>
  );
};
