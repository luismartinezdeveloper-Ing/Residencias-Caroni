import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { useIntl } from 'react-intl';
import { ExperienceHeader, NAV_SECTIONS, NavSection } from './components/layout/ExperienceHeader';
import { ResidenceCatalog } from './components/sections/ResidenceCatalog';
import { ResidenceHero } from './components/sections/ResidenceHero';
import VisitModal from './components/modals/VisitModal';
import { HorizontalGallery } from './components/sections/HorizontalGallery';
import { InteractiveElevationViewer } from './components/sections/InteractiveElevationViewer';
import { PrivateAdvisoryCTA } from './components/sections/PrivateAdvisoryCTA';
import { ConfidentialityProvider, useConfidentiality } from './context/ConfidentialityContext';
import { I18nProvider } from './i18n/I18nProvider';
import { UnitData } from './types/brand';
import { UNITS_DATA } from './data/brandData';
import { CaroniIsotype } from './components/ui/CaroniIsotype';
import { OfflineNotification } from './components/ui/OfflineNotification';
import { SilentErrorBoundary } from './components/ui/SilentErrorBoundary';
import { MaintenanceBanner } from './components/ui/MaintenanceBanner';
import { useServiceRecoveryMonitor } from './hooks/useServiceRecoveryMonitor';
import { trackConversionEvent } from './services/analyticsService';
import { MessageSquare } from 'lucide-react';

// Automated Heavy Code Splitting (Lazy-loaded Three.js 3D Model, Gemini Live Voice Assistant & UI Docs Catalog)
const Architectural3DModal = lazy(() =>
  import('./components/modals/Architectural3DModal').then((m) => ({ default: m.Architectural3DModal }))
);
const AIChatbot = lazy(() =>
  import('./components/modals/AIChatbot').then((m) => ({ default: m.AIChatbot }))
);
const ComponentCatalog = lazy(() =>
  import('./components/docs/ComponentCatalog').then((m) => ({ default: m.ComponentCatalog }))
);
const ConfidentialityModal = lazy(() =>
  import('./components/modals/ConfidentialityModal').then((m) => ({ default: m.ConfidentialityModal }))
);
const LeadGateModal = lazy(() =>
  import('./components/modals/LeadGateModal').then((m) => ({ default: m.LeadGateModal }))
);

function MainAppContent() {
  const intl = useIntl();
  const { openAuthModal, isAccredited, isAuthModalOpen } = useConfidentiality();
  const { isInRecoveryMode, reason, latencyMs, dismissBanner, recheckNow } = useServiceRecoveryMonitor();
  const [activeSection, setActiveSection] = useState<NavSection>('obra');
  const [selectedUnit, setSelectedUnit] = useState<UnitData>(UNITS_DATA[0]);
  const [is3DModalOpen, setIs3DModalOpen] = useState<boolean>(false);
  const [isLeadGateOpen, setIsLeadGateOpen] = useState<boolean>(false);
  const [isVoiceAdvisorOpen, setIsVoiceAdvisorOpen] = useState<boolean>(false);
  const [modalInitialViewMode, setModalInitialViewMode] = useState<'assembled' | 'maps3d'>(
    import.meta.env.PROD ? 'maps3d' : 'assembled'
  );
  const [visit, setVisit] = useState<{ unit?: UnitData } | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const lastTrackedSectionRef = useRef<NavSection>('obra');
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    trackConversionEvent('page_view', {
      locale: intl.locale,
      path: typeof window !== 'undefined' ? window.location.pathname : '/',
    });
  }, [intl.locale]);

  // Smooth Scroll Anchor Navigation
  const handleNavigate = (section: NavSection) => {
    setActiveSection(section);
    if (lastTrackedSectionRef.current !== section) {
      lastTrackedSectionRef.current = section;
      trackConversionEvent('section_view', { section, trigger: 'nav' });
    }
    const elem = document.getElementById(section);
    if (elem) {
      elem.focus({ preventScroll: true });
      // Galería y Planimetría incluyen compensación superior interna para el header fijo
      const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 64;
      const yOffset = section === 'galeria' || section === 'elevacion' || section === 'obra' ? 0 : -headerHeight;
      const y = elem.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    }
  };

  // Lead Gate / 3D Access Funnel Trigger
  const handleOpen3DOrGate = (mode?: string | unknown) => {
    const validModes: Array<'assembled' | 'maps3d'> = [
      'assembled',
      'maps3d',
    ];
    const safeMode: 'assembled' | 'maps3d' = import.meta.env.PROD
      ? 'maps3d'
      : typeof mode === 'string' && (validModes as string[]).includes(mode)
        ? (mode as 'assembled' | 'maps3d')
        : 'assembled';

    setModalInitialViewMode(safeMode);
    if (isAccredited) {
      trackConversionEvent('model_3d_open', { mode: safeMode, unitId: selectedUnit.id });
      setIs3DModalOpen(true);
    } else {
      trackConversionEvent('lead_gate_open', { mode: safeMode, unitId: selectedUnit.id });
      setIsLeadGateOpen(true);
    }
  };

  const handleRequestVisit = (unit?: UnitData) => {
    if (unit) setSelectedUnit(unit);
    setVisit({ unit });
  };

  // High-precision viewport-based ScrollSpy
  useEffect(() => {
    const sections = NAV_SECTIONS;

    const handleScrollObserver = () => {
      // Trigger when section reaches top 35% of the viewport
      const triggerThreshold = window.innerHeight * 0.35;

      for (let i = sections.length - 1; i >= 0; i--) {
        const sectionId = sections[i];
        const element = document.getElementById(sectionId);
        if (element) {
          const rect = element.getBoundingClientRect();
          if (rect.top <= triggerThreshold) {
            setActiveSection(sectionId);
            if (lastTrackedSectionRef.current !== sectionId) {
              lastTrackedSectionRef.current = sectionId;
              trackConversionEvent('section_view', { section: sectionId, trigger: 'scroll' });
            }
            break;
          }
        }
      }
    };

    window.addEventListener('scroll', handleScrollObserver, { passive: true });
    handleScrollObserver();

    return () => window.removeEventListener('scroll', handleScrollObserver);
  }, []);

  const sectionVariants = {
    hidden: { opacity: 0, y: 32 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.65,
        ease: [0.16, 1, 0.3, 1] as const,
      },
    },
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#EFEBE0] text-[#1B1813] font-sans antialiased selection:bg-[#695333] selection:text-[#EFEBE0]">
      {/* Google Maps Platform Quota Notice (Sticky Top Bar — Case A Demo/GHP Key) */}
      {gmpQuotaExceeded && (
        <div
          role="status"
          className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setGmpQuotaExceeded(false)}
            aria-label="Cerrar aviso de cuota de Google Maps"
            className="text-amber-900/70 hover:text-amber-950 font-bold px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {visit && (
        <VisitModal unit={visit.unit} onClose={() => setVisit(null)} />
      )}

      {/* Confidentiality & Accreditation Modal */}
      {isAuthModalOpen && (
        <SilentErrorBoundary>
          <Suspense fallback={null}>
            <ConfidentialityModal />
          </Suspense>
        </SilentErrorBoundary>
      )}

      {/* Offline Status & PWA Install Notification */}
      <OfflineNotification />

      {/* Global Maintenance & Service Recovery Banner */}
      <MaintenanceBanner
        isVisible={isInRecoveryMode}
        reason={reason}
        latencyMs={latencyMs}
        onRetry={recheckNow}
        onDismiss={dismissBanner}
      />

      {/* Lead Gate Modal (Unlock 3D & Precios Funnel) */}
      {isLeadGateOpen && (
        <SilentErrorBoundary>
          <Suspense fallback={null}>
            <LeadGateModal
              isOpen={isLeadGateOpen}
              onClose={() => setIsLeadGateOpen(false)}
              onUnlocked={() => {
                setIsLeadGateOpen(false);
                setIs3DModalOpen(true);
              }}
              sourceTrigger={selectedUnit.name}
            />
          </Suspense>
        </SilentErrorBoundary>
      )}

      <a href="#obra" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-white focus:p-3">
        {intl.locale === 'es' ? 'Saltar al contenido' : 'Skip to content'}
      </a>

      {/* Top Floating Architectural Institutional Header */}
      <ExperienceHeader
        activeSection={activeSection}
        onNavigate={handleNavigate}
        onOpen3DModal={handleOpen3DOrGate}
      />

      {/* 3D Maqueta Modal strictly following architectural standards (Lazy loaded with SilentErrorBoundary) */}
      {is3DModalOpen && (
        <SilentErrorBoundary>
          <Suspense fallback={null}>
            <Architectural3DModal
              isOpen={is3DModalOpen}
              onClose={() => setIs3DModalOpen(false)}
              selectedUnit={selectedUnit}
              onSelectUnit={setSelectedUnit}
              initialViewMode={modalInitialViewMode}
              onRequestVisit={(unit) => {
                setIs3DModalOpen(false);
                handleRequestVisit(unit);
              }}
            />
          </Suspense>
        </SilentErrorBoundary>
      )}

      {/* Main Continuous Scroll Narrative with Apple-Style Section Transitions */}
      <main className="flex-1">
        <ResidenceHero
          onExplore={() => handleNavigate('residencias')}
          onRequestVisit={() => handleRequestVisit()}
        />

        <ResidenceCatalog
          unit={selectedUnit}
          onSelect={setSelectedUnit}
          onRequestVisit={handleRequestVisit}
        />

        {/* 02. PERSPECTIVAS Y MATERIALIDAD (Galería Arquitectónica por Piso y Orientación) */}
        <HorizontalGallery
          onOpen3DModal={(unit, mode) => {
            if (unit) setSelectedUnit(unit);
            handleOpen3DOrGate(mode || 'assembled');
          }}
          onNavigatePlans={() => handleNavigate('elevacion')}
        />

        {/* 03. FACHADAS & COTAS (Interactive Elevation) */}
        <motion.div
          initial={reducedMotion ? false : 'hidden'}
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
          variants={sectionVariants}
        >
          <InteractiveElevationViewer
            selectedUnit={selectedUnit}
            onSelectUnit={setSelectedUnit}
            onInspectUnitDetails={(unit) => {
              setSelectedUnit(unit);
              handleOpen3DOrGate('assembled');
            }}
          />
        </motion.div>

        {/* 07. ATENCIÓN PRIVADA & CONTACTO INSTITUCIONAL */}
        <motion.div
          initial={reducedMotion ? false : 'hidden'}
          whileInView="visible"
          viewport={{ once: true, margin: '-60px' }}
          variants={sectionVariants}
        >
          <PrivateAdvisoryCTA
            onRequestVisit={() => handleRequestVisit()}
            onOpenDossier={() => openAuthModal('inversion')}
          />
        </motion.div>
      </main>

      {/* Floating Luxury AI Advisor Button (Apple-style Translucent Icon Button) */}
      {!isVoiceAdvisorOpen && (
        <div className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 sm:bottom-5 sm:right-5 z-40 flex items-center">
          <button
            type="button"
            onClick={() => {
              trackConversionEvent('advisor_open', { unitId: selectedUnit.id });
              setIsVoiceAdvisorOpen(true);
            }}
            className="group relative w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-white/90 backdrop-blur-2xl hover:bg-white text-[#1B1813] border border-white/80 shadow-[0_12px_36px_rgba(27,24,19,0.14),0_2px_6px_rgba(0,0,0,0.05)] flex items-center justify-center transition-all duration-300 hover:scale-105 active:scale-95 cursor-pointer select-none"
            title={intl.formatMessage({ id: 'advisor.title' })}
            aria-label={intl.formatMessage({ id: 'advisor.aria' })}
          >
            <MessageSquare className="w-5 h-5 text-[#8C7452] group-hover:scale-105 transition-transform" />
          </button>
        </div>
      )}

      {/* AIChatbot Modal (Voz en Tiempo Real & Asesoría Inmobiliaria - Lazy loaded with SilentErrorBoundary) */}
      {isVoiceAdvisorOpen && (
        <SilentErrorBoundary>
          <Suspense fallback={null}>
            <AIChatbot
              isOpen={isVoiceAdvisorOpen}
              onClose={() => setIsVoiceAdvisorOpen(false)}
              selectedUnit={selectedUnit}
            />
          </Suspense>
        </SilentErrorBoundary>
      )}

      {/* Slim Minimalist Footer */}
      <footer className="w-full bg-[#14120E] text-[#8C8678] border-t border-[#FAF9F6]/10 py-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-center justify-between gap-4 text-[10px] font-meta">
          {/* Left: Brand & Copyright */}
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            <CaroniIsotype size={20} color="#8C7452" />
            <span className="text-[#EFEBE0] font-medium tracking-wider whitespace-nowrap">RESIDENCIAS CARONÍ</span>
            <span className="text-[#8C7452]" aria-hidden="true">·</span>
            <span className="whitespace-nowrap">© 2026 AÑIL ARQUITECTURA</span>
          </div>

          {/* Center: Location, Architecture & Engineering Reference (Siempre visible en móvil y escritorio) */}
          <div className="text-[#8C8678] tracking-[0.16em] text-center leading-relaxed">
            ALTAMIRA · CARACAS · ARQ. JUAN CARLOS LÁNCARA · <span className="text-[#C9C4B5] whitespace-nowrap">DESARROLLO: ING. LUIS MARTINEZ</span>
          </div>

          {/* Right: Quick Links & Back to Top */}
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 sm:gap-x-5 text-[10px] uppercase tracking-wider">
            <button
              type="button"
              onClick={() => handleNavigate('obra')}
              className="text-[#C9C4B5] hover:text-[#C9A86A] transition-colors cursor-pointer min-h-11 min-w-11 px-1.5 sm:px-0 py-1 inline-flex items-center justify-center whitespace-nowrap"
            >
              {intl.formatMessage({ id: 'footer.home' })}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('galeria')}
              className="text-[#C9C4B5] hover:text-[#C9A86A] transition-colors cursor-pointer min-h-11 min-w-11 px-1.5 sm:px-0 py-1 inline-flex items-center justify-center whitespace-nowrap"
            >
              {intl.formatMessage({ id: 'footer.gallery' })}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('elevacion')}
              className="text-[#C9C4B5] hover:text-[#C9A86A] transition-colors cursor-pointer min-h-11 min-w-11 px-1.5 sm:px-0 py-1 inline-flex items-center justify-center whitespace-nowrap"
            >
              {intl.formatMessage({ id: 'footer.residences' })}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('obra')}
              className="text-[#C9A86A] hover:text-[#EFEBE0] transition-colors cursor-pointer min-h-11 min-w-11 px-1.5 sm:px-0 py-1 inline-flex items-center justify-center space-x-1 whitespace-nowrap"
            >
              <span>{intl.formatMessage({ id: 'footer.top' })}</span>
              <span>↑</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const isDocsView =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('docs') === 'ui';

  return (
    <I18nProvider>
      <ConfidentialityProvider>
        {isDocsView ? (
          <Suspense fallback={null}>
            <ComponentCatalog />
          </Suspense>
        ) : (
          <MainAppContent />
        )}
      </ConfidentialityProvider>
    </I18nProvider>
  );
}
