import React, { useState, useEffect, useRef, Suspense, lazy } from 'react';
import { useIntl } from 'react-intl';
import { ExperienceHeader, NAV_SECTIONS, NavSection } from './components/layout/ExperienceHeader';
import { ResidenceCatalog } from './components/sections/ResidenceCatalog';
import { ResidenceHero } from './components/sections/ResidenceHero';
import { ProjectStory } from './components/sections/ProjectStory';
import { GardenPassage } from './components/sections/GardenPassage';
import { useStoryMotion } from './components/sections/StoryMotion';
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
  const [chosenUnit, setSelectedUnit] = useState<UnitData>();
  const selectedUnit = chosenUnit ?? UNITS_DATA[0];
  const [is3DModalOpen, setIs3DModalOpen] = useState<boolean>(false);
  const [isLeadGateOpen, setIsLeadGateOpen] = useState<boolean>(false);
  const [advisorRequest, setAdvisorRequest] = useState<{ unit?: UnitData; sequence: number } | null>(null);
  const [modalInitialViewMode, setModalInitialViewMode] = useState<'assembled' | 'maps3d'>(
    import.meta.env.PROD ? 'maps3d' : 'assembled'
  );
  const [visit, setVisit] = useState<{ unit?: UnitData } | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState<boolean>(false);
  const lastTrackedSectionRef = useRef<NavSection>('obra');
  const storyMotion = useStoryMotion();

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
      const headerHeight = document.querySelector('header')?.getBoundingClientRect().height || 64;
      const yOffset = ['obra', 'proyecto', 'residencias'].includes(section) ? 0 : -headerHeight;
      const y = elem.getBoundingClientRect().top + window.pageYOffset + yOffset;
      window.scrollTo({ top: Math.max(0, y), behavior: storyMotion.reduced ? 'instant' : 'smooth' });
    }
  };

  // Lead Gate / 3D Access Funnel Trigger
  const handleOpen3DOrGate = (unit?: UnitData, mode: 'assembled' | 'maps3d' = 'assembled') => {
    const safeMode = import.meta.env.PROD ? 'maps3d' : mode;
    if (unit) setSelectedUnit(unit);
    setAdvisorRequest(null);
    setModalInitialViewMode(safeMode);
    trackConversionEvent(isAccredited ? 'model_3d_open' : 'lead_gate_open', {
      mode: safeMode, unitId: (unit ?? selectedUnit).id,
    });
    if (isAccredited) setIs3DModalOpen(true);
    else setIsLeadGateOpen(true);
  };

  const handleOpenAdvisor = (unit = chosenUnit) => {
    if (unit) setSelectedUnit(unit);
    trackConversionEvent('advisor_open', { unitId: unit?.id });
    setAdvisorRequest(request => ({ unit, sequence: (request?.sequence ?? 0) + 1 }));
  };

  const handleRequestVisit = (unit?: UnitData) => {
    setAdvisorRequest(null);
    if (unit) setSelectedUnit(unit);
    setVisit({ unit });
  };

  // High-precision viewport-based ScrollSpy
  useEffect(() => {
    const sections = ['obra', ...NAV_SECTIONS] as const;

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

      {/* Acceso privado al visor 3D */}
      {isLeadGateOpen && (
        <SilentErrorBoundary>
          <Suspense fallback={null}>
            <LeadGateModal
              isOpen={isLeadGateOpen}
              onClose={() => setIsLeadGateOpen(false)}
              onUnlocked={(unit) => {
                if (unit) setSelectedUnit(unit);
                setIsLeadGateOpen(false);
                setIs3DModalOpen(true);
              }}
              selectedUnit={chosenUnit}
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
              restoreUnit={!chosenUnit}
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

      <main className="flex-1">
        <ResidenceHero
          reduced={storyMotion.reduced}
          onExplore={() => handleNavigate('residencias')}
          onRequestVisit={() => handleRequestVisit()}
        />

        <ProjectStory controls={storyMotion} />
        <GardenPassage {...storyMotion} />
        <ResidenceCatalog
          reduced={storyMotion.reduced}
          unit={selectedUnit}
          onSelect={setSelectedUnit}
          onOpen3D={handleOpen3DOrGate}
          onOpenAdvisor={handleOpenAdvisor}
          onRequestVisit={handleRequestVisit}
        />

        <HorizontalGallery
          reducedMotion={storyMotion.reduced}
          onOpen3DModal={handleOpen3DOrGate}
          onNavigatePlans={() => handleNavigate('elevacion')}
        />

        <InteractiveElevationViewer
          reducedMotion={storyMotion.reduced}
          onNavigateContact={() => handleNavigate('contacto')}
          selectedUnit={selectedUnit}
          onSelectUnit={setSelectedUnit}
          onInspectUnitDetails={handleOpen3DOrGate}
        />

        <PrivateAdvisoryCTA
          reduced={storyMotion.reduced}
          onRequestVisit={() => handleRequestVisit()}
          onOpenDossier={() => openAuthModal('inversion')}
        />
      </main>

      {!advisorRequest && (
        <div className="advisor-trigger fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] right-4 sm:bottom-5 sm:right-5 z-40 flex items-center">
          <button
            type="button"
            onClick={() => handleOpenAdvisor()}
            className="btn-apple btn-apple-glass size-12 sm:size-13"
            title={intl.formatMessage({ id: 'advisor.title' })}
            aria-label={intl.formatMessage({ id: 'advisor.aria' })}
          >
            <MessageSquare size={20} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* AIChatbot Modal (Voz en Tiempo Real & Asesoría Inmobiliaria - Lazy loaded with SilentErrorBoundary) */}
      {advisorRequest && (
        <SilentErrorBoundary>
          <Suspense fallback={null}>
            <AIChatbot
              key={advisorRequest.unit?.id}
              isOpen
              openRequest={advisorRequest.sequence}
              onClose={() => setAdvisorRequest(null)}
              selectedUnit={advisorRequest.unit}
            />
          </Suspense>
        </SilentErrorBoundary>
      )}

      <footer className="bg-[#14120E] text-[#C9C4B5] border-t border-[#8C7452]/50 px-[5vw] pt-10 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-10 lg:pr-24">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <CaroniIsotype size={40} color="#D8C29F" />
            <span className="text-[#FAF9F6] font-serif text-3xl tracking-tight">Residencias Caroní</span>
          </div>
          <div className="text-xs leading-6">
            <p>© 2026 Añil Arquitectura · Arq. Juan Carlos Láncara</p>
            <p>{intl.formatMessage({ id: 'footer.engineering' })}: Ing. Luis Martinez</p>
          </div>

          {/* Right: Quick Links & Back to Top */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 sm:gap-x-5 text-xs">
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
              onClick={() => handleNavigate('residencias')}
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
