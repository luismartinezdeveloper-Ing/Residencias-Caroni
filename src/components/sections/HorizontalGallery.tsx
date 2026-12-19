import React, { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useIntl } from 'react-intl';
import {
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  ZoomIn,
  Layers,
  Box,
} from 'lucide-react';
import { LoupeControl } from '../ui/LoupeControl';
import { useModalA11y } from '../../hooks/useModalA11y';
import { OptimizedPicture } from '../ui/OptimizedPicture';
import {
  GALLERY_FLOORS,
  GalleryFloorId,
  GalleryOrientationId,
  getAllUniqueGallerySlides,
  getGalleryThumbnail,
  getSlidesForWing,
  getWingMeta,
} from '../../data/galleryData';
import {
  LIQUID_GLASS_DOCK_SURFACE,
  LIQUID_GLASS_BTN_ACTIVE_INK,
  LIQUID_GLASS_BTN_ACTIVE_BRONZE,
  LIQUID_GLASS_BTN_INACTIVE,
} from '../modals/3d/liquidGlassTokens';
import { UNITS_DATA } from '../../data/brandData';
import { UnitData } from '../../types/brand';

type GallerySelectionId = 'todas' | GalleryFloorId;

/** Códigos cortos para el rótulo vertical de cada grupo en la tira de miniaturas. */
/** Las miniaturas viven en tiras con scroll horizontal: se cargan al acercarse por los lados. */
const THUMB_ROOT_MARGIN = '200px 480px';

const THUMB_GROUP_FLOOR_CODE: Record<GalleryFloorId, string> = {
  pb: 'PB',
  'p2-p3': 'P2–3',
  penthouse: 'PH',
  exteriores: 'EXT',
};

export interface HorizontalGalleryProps {
  onOpen3DModal?: (
    unit?: UnitData,
    mode?: 'assembled' | 'maps3d'
  ) => void;
  onNavigatePlans?: () => void;
}

interface CircularLoupeStageProps {
  src: string;
  alt: string;
  zoomAlt: string;
  loupeHint: string;
  loupeActiveHint: string;
  fit?: 'cover' | 'contain';
  /** Con fit="contain": rellena los márgenes con la misma imagen desenfocada en lugar de negro. */
  softBackdrop?: boolean;
  priority?: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onLoupeChange?: (active: boolean) => void;
  children?: React.ReactNode;
}

const CircularLoupeStage: React.FC<CircularLoupeStageProps> = ({
  src,
  alt,
  zoomAlt,
  loupeHint,
  loupeActiveHint,
  fit = 'cover',
  softBackdrop = false,
  priority = false,
  onSwipeLeft,
  onSwipeRight,
  onLoupeChange,
  children,
}) => {
  const reducedMotion = useReducedMotion();
  const imageRef = useRef<HTMLImageElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [isLoupeActive, setIsLoupeActive] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  const LENS_DIAMETER = 196;
  const LENS_RADIUS = LENS_DIAMETER / 2;
  const ZOOM_FACTOR = 2;

  useEffect(() => {
    setIsLoupeActive(false);
    onLoupeChange?.(false);
  }, [src, onLoupeChange]);

  useEffect(() => {
    if (!isLoupeActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setIsLoupeActive(false);
        onLoupeChange?.(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isLoupeActive, onLoupeChange]);

  const updateCoordinates = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const y = Math.max(0, Math.min(clientY - rect.top, rect.height));
    setCoords({ x, y });
  };

  const toggleLoupe = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    if (isLoupeActive) {
      setIsLoupeActive(false);
      onLoupeChange?.(false);
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    setDimensions({ width: rect.width, height: rect.height });
    updateCoordinates(clientX, clientY);
    setIsLoupeActive(true);
    onLoupeChange?.(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isLoupeActive) return;
    updateCoordinates(e.clientX, e.clientY);
  };

  const handleMouseLeave = () => {
    if (isLoupeActive) {
      setIsLoupeActive(false);
      onLoupeChange?.(false);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isLoupeActive || e.touches.length === 0) return;
    const touch = e.touches[0];
    updateCoordinates(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isLoupeActive || !touchStartRef.current || e.changedTouches.length === 0) {
      touchStartRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
      if (dx < 0) onSwipeLeft?.();
      else onSwipeRight?.();
    }
  };

  const objectFitClass = fit === 'contain' ? 'object-contain' : 'object-cover';

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`absolute inset-0 w-full h-full select-none overflow-hidden ${
        fit === 'contain' && !softBackdrop ? 'bg-[#14120E]' : 'bg-[#EFEBE0]'
      } ${isLoupeActive ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
    >
      {/* El fundido cambia las imágenes sin desmontar el control enfocado. */}
      <AnimatePresence initial={false}>
        <motion.div
          key={src}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion || !softBackdrop ? 0 : 0.42, ease: [0.4, 0, 0.2, 1] }}
          className="absolute inset-0"
        >
          {/* Paspartú suave: la misma imagen ampliada y desenfocada rellena los márgenes, sin recortar el render */}
          {fit === 'contain' && softBackdrop && (
            <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
              <OptimizedPicture
                src={src}
                alt=""
                sizes="(min-width: 1560px) 1496px, 100vw"
                priority={priority}
                rootMargin="0px"
                wrapperClassName="absolute inset-0 w-full h-full"
                className="block w-full h-full object-cover object-center scale-110 blur-2xl saturate-[0.85] brightness-[1.04]"
              />
              <div className="absolute inset-0 bg-[#EFEBE0]/45" />
            </div>
          )}

          <OptimizedPicture
            src={src}
            imgRef={(node) => { if (node) imageRef.current = node; }}
            alt={alt}
            sizes={softBackdrop ? "(min-width: 1560px) 1496px, 100vw" : "(min-width: 1680px) 1680px, 100vw"}
            priority={priority}
            rootMargin="0px"
            wrapperClassName="absolute inset-0 w-full h-full"
            className={`block w-full h-full ${objectFitClass} object-center contrast-[1.02] saturate-[1.03]`}
          />
        </motion.div>
      </AnimatePresence>

      <LoupeControl
        label={isLoupeActive ? loupeActiveHint : loupeHint}
        active={isLoupeActive}
        point={coords}
        onToggle={toggleLoupe}
        onMove={updateCoordinates}
        onClose={handleMouseLeave}
      />
      {children}

      {/* Lupa Circular 2× */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute z-30 rounded-full overflow-hidden transition-opacity duration-150 ease-out"
        style={{
          width: `${LENS_DIAMETER}px`,
          height: `${LENS_DIAMETER}px`,
          left: `${coords.x}px`,
          top: `${coords.y}px`,
          transform: 'translate(-50%, -50%)',
          opacity: isLoupeActive ? 1 : 0,
          boxShadow:
            '0 25px 60px -10px rgba(27,24,19,0.5), 0 10px 20px -5px rgba(27,24,19,0.28), inset 0 0 14px rgba(255,255,255,0.4)',
          border: '2px solid rgba(250, 249, 246, 0.92)',
        }}
      >
        {isLoupeActive && dimensions.width > 0 && (
          <OptimizedPicture
            src={src}
            alt={zoomAlt}
            fallbackSrc={imageRef.current?.currentSrc}
            priority
            disableWrapper
            className="absolute pointer-events-none max-w-none select-none"
            style={{
              width: `${dimensions.width * ZOOM_FACTOR}px`,
              height: `${dimensions.height * ZOOM_FACTOR}px`,
              left: `${LENS_RADIUS - coords.x * ZOOM_FACTOR}px`,
              top: `${LENS_RADIUS - coords.y * ZOOM_FACTOR}px`,
              objectFit: fit,
              objectPosition: 'center',
            }}
          />
        )}

        <div className="absolute inset-0 rounded-full border border-[#8C7452]/40 pointer-events-none" />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-4 h-[1px] bg-white/80 absolute" />
          <div className="h-4 w-[1px] bg-white/80 absolute" />
          <div className="w-1.5 h-1.5 rounded-full bg-[#C9A86A] z-10 border border-black/40" />
        </div>
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#1B1813]/85 text-[10px] font-mono tabular-nums tracking-widest text-[#FAF9F6] uppercase">
          2×
        </div>
      </div>

      {/* Indicador discreto de lupa */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-3 sm:top-4 sm:left-4 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1B1813]/80 backdrop-blur-md text-[10.5px] font-mono tracking-wider text-[#FAF9F6]/90 transition-opacity duration-150"
      >
        <ZoomIn className="w-3 h-3 text-[#C9A86A] shrink-0" />
        <span className="whitespace-nowrap">
          {isLoupeActive ? loupeActiveHint : loupeHint}
        </span>
      </div>
    </div>
  );
};

export const HorizontalGallery: React.FC<HorizontalGalleryProps> = ({
  onOpen3DModal,
  onNavigatePlans,
}) => {
  const intl = useIntl();
  const reducedMotion = useReducedMotion();
  const thumbnailStripRef = useRef<HTMLDivElement>(null);
  const lightboxStripRef = useRef<HTMLDivElement>(null);

  const [selectedFloor, setSelectedFloor] = useState<GallerySelectionId>('todas');
  const [selectedOrientation, setSelectedOrientation] = useState<'norte' | 'sur'>('norte');
  const [activeSlideIndex, setActiveSlideIndex] = useState<number>(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState<boolean>(false);
  const [isLoupeActive, setIsLoupeActive] = useState<boolean>(false);

  const allUniqueSlides = useMemo(() => getAllUniqueGallerySlides(), []);

  const activeFloorConfig = useMemo(
    () =>
      selectedFloor === 'todas'
        ? null
        : GALLERY_FLOORS.find((f) => f.id === selectedFloor) || GALLERY_FLOORS[0],
    [selectedFloor]
  );

  const showOrientationToggle = Boolean(activeFloorConfig?.hasOrientation);

  const effectiveOrientation: GalleryOrientationId = showOrientationToggle
    ? selectedOrientation
    : 'general';

  const currentSlides = useMemo(() => {
    if (selectedFloor === 'todas') return allUniqueSlides;
    return getSlidesForWing(selectedFloor, effectiveOrientation);
  }, [selectedFloor, effectiveOrientation, allUniqueSlides]);

  const wingMeta = useMemo(() => {
    if (selectedFloor === 'todas') return null;
    return getWingMeta(selectedFloor, effectiveOrientation);
  }, [selectedFloor, effectiveOrientation]);

  const northCount = useMemo(
    () =>
      selectedFloor !== 'todas' && showOrientationToggle
        ? getSlidesForWing(selectedFloor, 'norte').length
        : 0,
    [selectedFloor, showOrientationToggle]
  );

  const southCount = useMemo(
    () =>
      selectedFloor !== 'todas' && showOrientationToggle
        ? getSlidesForWing(selectedFloor, 'sur').length
        : 0,
    [selectedFloor, showOrientationToggle]
  );

  const safeIndex =
    currentSlides.length > 0 ? Math.min(activeSlideIndex, currentSlides.length - 1) : 0;
  const activeSlide = currentSlides[safeIndex] || null;

  const centerActiveThumbnail = useCallback(
    (strip: HTMLDivElement | null, index: number) => {
      if (!strip) return;
      const button = strip.querySelector<HTMLButtonElement>(`[data-thumb-index="${index}"]`);
      if (!button) return;
      const targetLeft = Math.max(
        0,
        button.offsetLeft - strip.clientWidth / 2 + button.offsetWidth / 2
      );
      if (typeof strip.scrollTo === 'function') {
        strip.scrollTo({
          left: targetLeft,
          behavior: reducedMotion ? 'instant' : 'smooth',
        });
      } else {
        strip.scrollLeft = targetLeft;
      }
    },
    [reducedMotion]
  );

  useEffect(() => {
    centerActiveThumbnail(thumbnailStripRef.current, safeIndex);
    if (isLightboxOpen) {
      centerActiveThumbnail(lightboxStripRef.current, safeIndex);
    }
  }, [safeIndex, selectedFloor, effectiveOrientation, isLightboxOpen, centerActiveThumbnail]);

  const panel = useModalA11y(isLightboxOpen, () => setIsLightboxOpen(false));

  useEffect(() => {
    if (!isLightboxOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight' && currentSlides.length > 1) {
        setActiveSlideIndex((prev) => (prev + 1) % currentSlides.length);
      } else if (event.key === 'ArrowLeft' && currentSlides.length > 1) {
        setActiveSlideIndex((prev) => (prev - 1 + currentSlides.length) % currentSlides.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLightboxOpen, currentSlides.length]);

  const handleSelectFloor = (floorId: GallerySelectionId) => {
    setSelectedFloor(floorId);
    setActiveSlideIndex(0);
    setIsLoupeActive(false);
  };

  const handleSelectOrientation = (orientation: 'norte' | 'sur') => {
    setSelectedOrientation(orientation);
    setActiveSlideIndex(0);
    setIsLoupeActive(false);
  };

  const handlePrevSlide = useCallback(() => {
    if (currentSlides.length <= 1) return;
    setActiveSlideIndex((prev) => (prev - 1 + currentSlides.length) % currentSlides.length);
  }, [currentSlides.length]);

  const handleNextSlide = useCallback(() => {
    if (currentSlides.length <= 1) return;
    setActiveSlideIndex((prev) => (prev + 1) % currentSlides.length);
  }, [currentSlides.length]);

  const handleOpenUnitIn3D = () => {
    const matchedUnit = wingMeta?.unitId
      ? UNITS_DATA.find((u) => u.id === wingMeta.unitId)
      : undefined;
    if (onOpen3DModal) {
      onOpen3DModal(matchedUnit, 'assembled');
    }
  };

  const handleGoToPlans = () => {
    if (onNavigatePlans) {
      onNavigatePlans();
      return;
    }
    const el = document.getElementById('elevacion');
    if (el) {
      el.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' });
    }
  };

  const activeTitle = activeSlide
    ? intl.formatMessage({
        id: `gallery.slide.${activeSlide.id}.title`,
        defaultMessage: activeSlide.title,
      })
    : '';

  const comingSoonShort = intl.formatMessage({
    id: 'gallery.comingSoonShort',
    defaultMessage: 'Próx.',
  });

  const wingKey = wingMeta ? `${wingMeta.floorId}:${wingMeta.orientation}` : '';
  const wingName = wingMeta
    ? intl.formatMessage({
        id: `gallery.wing.${wingKey}.name`,
        defaultMessage: wingMeta.defaultName,
      })
    : '';

  return (
    <section
      id="galeria"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (isLightboxOpen) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault();
          if (event.key === 'ArrowLeft') handlePrevSlide();
          else handleNextSlide();
        }
      }}
      aria-label={intl.formatMessage({ id: 'gallery.heading', defaultMessage: 'Galería Arquitectónica' })}
      className="relative w-full sm:min-h-[100dvh] bg-[#FAF9F6] text-[#1B1813] border-t border-[#1B1813]/8 pt-[108px] pb-8 sm:pt-20 sm:pb-8 flex flex-col justify-center scroll-mt-12"
    >
      <h2 className="sr-only">
        {intl.formatMessage({
          id: 'gallery.heading',
          defaultMessage: 'Recorrido por Piso y Orientación',
        })}
      </h2>

      <div className="w-full max-w-[1560px] mx-auto px-3 sm:px-6 lg:px-8 flex flex-col gap-3 sm:gap-3.5">
        {/* ── 1. BARRA FLOTANTE COMPACTA LIQUID GLASS (PISO + NORTE / SUR) ── */}
        {/* Teléfono: pisos en un bloque que se reparte en dos líneas y orientación en su propia fila (nada queda fuera de la pantalla) */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
          <div
            role="group"
            aria-label={intl.formatMessage({
              id: 'gallery.heading',
              defaultMessage: 'Recorrido por Piso y Orientación',
            })}
            className={`${LIQUID_GLASS_DOCK_SURFACE} rounded-[22px] sm:rounded-full p-1 flex flex-wrap sm:flex-nowrap items-center justify-center gap-0.5 sm:overflow-x-auto no-scrollbar max-w-full`}
          >
            <button
              type="button"
              aria-pressed={selectedFloor === 'todas'}
              onClick={() => handleSelectFloor('todas')}
              className={`min-h-11 px-3.5 sm:px-4 rounded-full text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                selectedFloor === 'todas'
                  ? LIQUID_GLASS_BTN_ACTIVE_INK
                  : LIQUID_GLASS_BTN_INACTIVE
              }`}
            >
              <span>
                {intl.formatMessage({
                  id: 'gallery.floor.todas.label',
                  defaultMessage: 'Todas',
                })}
              </span>
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  selectedFloor === 'todas' ? 'text-[#C9A86A]' : 'text-[#695333]'
                }`}
              >
                {allUniqueSlides.length}
              </span>
            </button>

            {GALLERY_FLOORS.map((floor) => {
              const isSelected = selectedFloor === floor.id;
              return (
                <button
                  key={floor.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectFloor(floor.id)}
                  className={`min-h-11 px-3.5 sm:px-4 rounded-full text-xs whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                    isSelected ? LIQUID_GLASS_BTN_ACTIVE_INK : LIQUID_GLASS_BTN_INACTIVE
                  }`}
                >
                  {intl.formatMessage({
                    id: `gallery.floor.${floor.id}.label`,
                    defaultMessage: floor.defaultLabel,
                  })}
                </button>
              );
            })}

          </div>

          {showOrientationToggle && (
            <div
              role="group"
              aria-label={intl.formatMessage({
                id: 'gallery.orient.aria',
                defaultMessage: 'Orientación',
              })}
              className={`${LIQUID_GLASS_DOCK_SURFACE} rounded-full p-1 flex items-center gap-0.5 shrink-0`}
            >
                <button
                  type="button"
                  onClick={() => handleSelectOrientation('norte')}
                  aria-pressed={selectedOrientation === 'norte'}
                  className={`min-h-11 px-3 sm:px-3.5 rounded-full text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                    selectedOrientation === 'norte'
                      ? LIQUID_GLASS_BTN_ACTIVE_BRONZE
                      : LIQUID_GLASS_BTN_INACTIVE
                  }`}
                >
                  <span>
                    {intl.formatMessage({ id: 'gallery.orient.norte.label', defaultMessage: 'Norte' })}
                  </span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      selectedOrientation === 'norte' ? 'text-white' : 'text-[#695333]'
                    }`}
                  >
                    {northCount > 0 ? northCount : comingSoonShort}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectOrientation('sur')}
                  aria-pressed={selectedOrientation === 'sur'}
                  className={`min-h-11 px-3 sm:px-3.5 rounded-full text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                    selectedOrientation === 'sur'
                      ? LIQUID_GLASS_BTN_ACTIVE_BRONZE
                      : LIQUID_GLASS_BTN_INACTIVE
                  }`}
                >
                  <span>
                    {intl.formatMessage({ id: 'gallery.orient.sur.label', defaultMessage: 'Sur' })}
                  </span>
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      selectedOrientation === 'sur' ? 'text-white' : 'text-[#695333]'
                    }`}
                  >
                    {southCount > 0 ? southCount : comingSoonShort}
                  </span>
                </button>
            </div>
          )}
        </div>

        {/* ── 2. VISOR PROTAGONISTA DOMINANTE (LA IMAGEN ES EL CENTRO TOTAL) ── */}
        {activeSlide ? (
          <>
            <div className="relative w-full aspect-[4/3] max-h-[min(70vh,760px)] lg:aspect-auto lg:h-[70vh] lg:min-h-[320px] rounded-2xl overflow-hidden border border-[#1B1813]/10 bg-[#EFEBE0] shadow-[0_24px_60px_-24px_rgba(27,24,19,0.18)]">
              <CircularLoupeStage
                src={activeSlide.image}
                alt={activeTitle}
                zoomAlt={intl.formatMessage({ id: 'gallery.zoomAlt' }, { title: activeTitle })}
                loupeHint={intl.formatMessage({ id: 'gallery.loupeHint' })}
                loupeActiveHint={intl.formatMessage({ id: 'gallery.loupeActiveHint' })}
                fit="contain"
                softBackdrop
                onSwipeLeft={handleNextSlide}
                onSwipeRight={handlePrevSlide}
                onLoupeChange={setIsLoupeActive}
              />

              {/* Botón discreto Pantalla Completa */}
              <button
                type="button"
                onClick={() => setIsLightboxOpen(true)}
                aria-label={intl.formatMessage({ id: 'gallery.fullscreenOpen' })}
                title={intl.formatMessage({ id: 'gallery.fullscreenOpen' })}
                className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 w-11 h-11 rounded-full bg-[#1B1813]/58 hover:bg-[#1B1813] text-[#FAF9F6] backdrop-blur-md flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
              >
                <Maximize2 className="w-4 h-4" aria-hidden="true" />
              </button>

              {/* Flechas laterales Anterior / Siguiente */}
              {currentSlides.length > 1 && !isLoupeActive && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label={intl.formatMessage({ id: 'gallery.prevSlide' })}
                    className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#FAF9F6]/55 sm:bg-[#FAF9F6]/82 hover:bg-[#1B1813] text-[#1B1813] hover:text-[#FAF9F6] backdrop-blur-md border border-white/60 flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
                  >
                    <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label={intl.formatMessage({ id: 'gallery.nextSlide' })}
                    className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#FAF9F6]/55 sm:bg-[#FAF9F6]/82 hover:bg-[#1B1813] text-[#1B1813] hover:text-[#FAF9F6] backdrop-blur-md border border-white/60 flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
                  >
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                  </button>
                </>
              )}

              {/* Título mínimo y contador sobre degradado sutil */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[#14120E]/90 via-[#14120E]/75 via-[calc(100%-3rem)] to-transparent px-4 sm:px-6 pt-12 pb-3.5 sm:pb-4 flex items-end justify-between gap-4">
                <div className="min-w-0">
                  {activeSlide.illustrative && (
                    <span className="mb-1.5 inline-flex items-center rounded-full bg-[#FAF9F6]/90 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5E4B30]">
                      <span className="sm:hidden">{intl.formatMessage({ id: 'gallery.illustrative' })}</span>
                      <span className="hidden sm:inline">{intl.formatMessage({ id: 'gallery.illustrativeNote' })}</span>
                    </span>
                  )}
                  <h3 className="font-display text-[17px] sm:text-2xl text-[#FAF9F6] leading-snug line-clamp-2 sm:line-clamp-1 drop-shadow-sm">
                    {activeTitle}
                  </h3>
                </div>
                <span
                  aria-live="polite"
                  className="font-mono text-[11px] tabular-nums tracking-widest text-[#FAF9F6] shrink-0"
                >
                  {String(safeIndex + 1).padStart(2, '0')} / {String(currentSlides.length).padStart(2, '0')}
                </span>
              </div>
            </div>

            {/* ── 3. DOCK LIQUID GLASS DE MINIATURAS VISIBLES ── */}
            <div className="flex justify-center">
              <div
                className={`${LIQUID_GLASS_DOCK_SURFACE} rounded-2xl p-1.5 sm:p-2 max-w-full overflow-hidden`}
              >
                <div
                  ref={thumbnailStripRef}
                  className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth"
                >
                  {currentSlides.map((slide, idx) => {
                    const isSelected = idx === safeIndex;
                    const dockLabel = intl.formatMessage({
                      id: `gallery.slide.${slide.id}.dock`,
                      defaultMessage: slide.dockLabel,
                    });
                    const slideTitle = intl.formatMessage({
                      id: `gallery.slide.${slide.id}.title`,
                      defaultMessage: slide.title,
                    });
                    // En «Todas», cada residencia (piso + orientación) abre su propio grupo con un rótulo vertical
                    const previous = currentSlides[idx - 1];
                    const startsGroup =
                      selectedFloor === 'todas' &&
                      (!previous ||
                        previous.floorId !== slide.floorId ||
                        previous.orientation !== slide.orientation);
                    const groupCode = startsGroup
                      ? [
                          THUMB_GROUP_FLOOR_CODE[slide.floorId],
                          slide.orientation === 'general'
                            ? ''
                            : intl
                                .formatMessage({
                                  id: `gallery.orient.${slide.orientation}.label`,
                                  defaultMessage: slide.orientation === 'norte' ? 'Norte' : 'Sur',
                                })
                                .charAt(0),
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : '';

                    return (
                      <React.Fragment key={slide.id}>
                        {startsGroup && (
                          <div
                            aria-hidden="true"
                            className={`shrink-0 self-stretch flex items-center justify-center w-5 ${
                              idx > 0 ? 'ml-1 sm:ml-1.5 border-l border-[#1B1813]/12 pl-1.5' : ''
                            }`}
                          >
                            <span className="[writing-mode:vertical-rl] rotate-180 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#75603F] whitespace-nowrap">
                              {groupCode}
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          data-thumb-index={idx}
                          onClick={() => setActiveSlideIndex(idx)}
                          aria-pressed={isSelected}
                          aria-label={`${dockLabel} · ${String(idx + 1).padStart(2, '0')} · ${slideTitle}`}
                          className={`group relative snap-start w-[92px] sm:w-[116px] lg:w-[128px] shrink-0 rounded-xl p-1 text-left transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                            isSelected
                              ? 'bg-[#1B1813]/[0.06] ring-1 ring-[#8C7452]/70'
                              : 'hover:bg-[#1B1813]/[0.03]'
                          }`}
                        >
                          <div className="relative w-full aspect-[16/10] rounded-lg overflow-hidden bg-[#EFEBE0]">
                            <OptimizedPicture
                              src={getGalleryThumbnail(slide.image)}
                              alt=""
                              rootMargin={THUMB_ROOT_MARGIN}
                              wrapperClassName="absolute inset-0 w-full h-full"
                              className="block w-full h-full object-cover object-center transition-transform duration-200 group-hover:scale-[1.04]"
                            />
                          </div>
                          <span
                            className={`mt-1 block px-0.5 text-[11px] leading-tight truncate ${
                              isSelected ? 'text-[#1B1813] font-semibold' : 'text-[#5A554A] font-medium'
                            }`}
                          >
                            {dockLabel}
                          </span>
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : (
          /* ── ESTADO SOBRIO "PRÓXIMAMENTE" (MINIMALISTA, SIN BLOQUES DE TEXTO) ── */
          <div className="relative w-full h-[54vh] sm:h-[64vh] lg:h-[70vh] min-h-[320px] max-h-[760px] rounded-2xl border border-[#1B1813]/10 bg-[#F4F1EA] overflow-hidden flex items-center justify-center p-6 text-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-[0.3]"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(27,24,19,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(27,24,19,0.06) 1px, transparent 1px)',
                backgroundSize: '48px 48px',
              }}
            />

            <div className="relative z-10 max-w-md space-y-4">
              <p className="font-mono text-[11px] tracking-[0.2em] uppercase text-[#75603F]">
                {intl.formatMessage({ id: 'gallery.comingSoonBadge' })}
              </p>
              <h3 className="font-display text-3xl sm:text-4xl text-[#1B1813] leading-tight">
                {wingName}
              </h3>
              {wingMeta?.totalArea && (
                <p className="font-mono text-xs tabular-nums text-[#5A554A]">
                  {wingMeta.totalArea}
                  {wingMeta.terraceArea ? ` · ${wingMeta.terraceArea}` : ''}
                </p>
              )}
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleGoToPlans}
                  className="min-h-11 px-4 py-2 rounded-full border border-[#1B1813]/20 bg-[#FAF9F6] hover:bg-[#EFEBE0] text-[#1B1813] text-xs font-medium whitespace-nowrap inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5 text-[#695333]" aria-hidden="true" />
                  <span>{intl.formatMessage({ id: 'gallery.ctaPlans' })}</span>
                </button>
                {onOpen3DModal && (
                  <button
                    type="button"
                    onClick={handleOpenUnitIn3D}
                    className="min-h-11 px-4 py-2 rounded-full bg-[#1B1813] hover:bg-[#2F2A22] text-[#FAF9F6] text-xs font-medium whitespace-nowrap inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Box className="w-3.5 h-3.5 text-[#C9A86A]" aria-hidden="true" />
                    <span>{intl.formatMessage({ id: 'gallery.cta3D' })}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── 4. LIGHTBOX PANTALLA COMPLETA (IMAGEN ÍNTEGRA + LUPA 2× + MINIATURAS) ── */}
      <AnimatePresence>
        {isLightboxOpen && activeSlide && (
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={activeTitle}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.18 }}
            className="fixed inset-0 z-[100] bg-[#14120E]/96 backdrop-blur-xl flex flex-col justify-between p-3 sm:p-5"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsLightboxOpen(false);
            }}
          >
            <div className="flex items-center justify-between gap-4 pb-2 shrink-0">
              <div className="flex items-baseline gap-3 min-w-0">
                <h3 className="font-display text-lg sm:text-2xl text-[#FAF9F6] truncate">
                  {activeTitle}
                </h3>
                {activeSlide.illustrative && (
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C9A86A] shrink-0">
                    {intl.formatMessage({ id: 'gallery.illustrative' })}
                  </span>
                )}
                <span className="font-mono text-xs tabular-nums text-[#C9A86A] shrink-0">
                  {String(safeIndex + 1).padStart(2, '0')} / {String(currentSlides.length).padStart(2, '0')}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                aria-label={intl.formatMessage({ id: 'gallery.fullscreenClose' })}
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-[#FAF9F6] flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex-1 min-h-0 my-2 flex items-center justify-center">
              <div className="relative w-full h-full max-w-[1680px] mx-auto rounded-xl overflow-hidden">
                <CircularLoupeStage
                  src={activeSlide.image}
                  alt={activeTitle}
                  zoomAlt={intl.formatMessage({ id: 'gallery.zoomAlt' }, { title: activeTitle })}
                  loupeHint={intl.formatMessage({ id: 'gallery.loupeHint' })}
                  loupeActiveHint={intl.formatMessage({ id: 'gallery.loupeActiveHint' })}
                  fit="contain"
                  priority
                  onSwipeLeft={handleNextSlide}
                  onSwipeRight={handlePrevSlide}
                />
              </div>

              {currentSlides.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label={intl.formatMessage({ id: 'gallery.prevSlide' })}
                    className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#1B1813]/85 hover:bg-[#705536] text-[#FAF9F6] border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label={intl.formatMessage({ id: 'gallery.nextSlide' })}
                    className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-[#1B1813]/85 hover:bg-[#705536] text-[#FAF9F6] border border-white/15 flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>

            <div className="shrink-0 pt-2 flex justify-center">
              <div
                ref={lightboxStripRef}
                className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 snap-x snap-mandatory max-w-full"
              >
                {currentSlides.map((slide, idx) => {
                  const isSelected = idx === safeIndex;
                  const dockLabel = intl.formatMessage({
                    id: `gallery.slide.${slide.id}.dock`,
                    defaultMessage: slide.dockLabel,
                  });
                  return (
                    <button
                      key={slide.id}
                      type="button"
                      data-thumb-index={idx}
                      aria-label={`${dockLabel} · ${String(idx + 1).padStart(2, '0')}`}
                      onClick={() => setActiveSlideIndex(idx)}
                      aria-pressed={isSelected}
                      className={`snap-start w-[92px] sm:w-[112px] shrink-0 rounded-lg overflow-hidden transition-all cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[#C9A86A] opacity-100'
                          : 'opacity-55 hover:opacity-100'
                      }`}
                    >
                      <div className="relative w-full aspect-[16/10] bg-black/40">
                        <OptimizedPicture
                          src={getGalleryThumbnail(slide.image)}
                          alt=""
                          rootMargin={THUMB_ROOT_MARGIN}
                          wrapperClassName="absolute inset-0 w-full h-full"
                          className="block w-full h-full object-cover object-center"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
