import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useIntl } from 'react-intl';
import { Box, ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { UnitData } from '../../types/brand';
import { OptimizedPicture, getModernImageSources } from '../ui/OptimizedPicture';

/**
 * Explorador Monográfico de Planos & Estratigrafía 2K — Escenario Amplio Responsive
 * Residencias Caroní · Altamira, Caracas
 *
 * Arquitectura: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 */

interface InteractiveElevationViewerProps {
  selectedUnit?: UnitData;
  onSelectUnit?: (unit: UnitData) => void;
  onInspectUnitDetails?: (unit: UnitData) => void;
  onOpen3DModal?: (initialMode?: 'assembled' | 'exploded' | 'floorplan') => void;
  onPrefetch3D?: () => void;
}

type ViewCategoryId = 'elevacion' | 'corte' | 'explotado' | 'perspectiva';

interface ViewVariant {
  id: string;
  number: string;
  pillTitle: string;
  tag: string;
  subtitle: string;
  image: string;
}

interface ArchitecturalCategory {
  id: ViewCategoryId;
  label: string;
  code: string;
  badge: string;
  variants: ViewVariant[];
}

const ARCHITECTURAL_CATEGORIES: ArchitecturalCategory[] = [
  {
    id: 'elevacion',
    label: 'Elevación Frontal',
    code: '01',
    badge: 'PROYECCIÓN ORTOGRÁFICA 2K',
    variants: [
      {
        id: 'elev-1',
        number: '01',
        pillTitle: 'Fachada Principal · Acceso',
        tag: 'Fachada Principal · Portón de Acceso y Balcones Laterales',
        subtitle: 'Proyección ortográfica 2K con portón en el área de acceso (±0.00m) y extensión lateral continua de balcones curvos.',
        image: '/planos/Professional_architectural_orthographic_front_elevation_2K_20261027141757.jpg?v=20261030',
      },
      {
        id: 'elev-2',
        number: '02',
        pillTitle: 'Alzado Lateral & Acceso',
        tag: 'Fachada Lateral · Extensión de Balcones y Portón',
        subtitle: 'Alzado lateral con balcones extendidos en voladizo sobre el área de acceso vehicular, muro en «L» y celosías verticales.',
        image: '/planos/Professional_architectural_orthographic_front_elevation_2K_20261027142134.jpg?v=20261030',
      },
      {
        id: 'elev-3',
        number: '03',
        pillTitle: 'Coronamiento & Aleros',
        tag: 'Cotas y Coronamiento',
        subtitle: 'Alzado técnico completo con detalle de aleros y remate mirador de penthouse.',
        image: '/planos/Professional_architectural_orthographic_front_elevation_2K_20261027142540.jpg',
      },
    ],
  },
  {
    id: 'corte',
    label: 'Corte Seccional 3D',
    code: '02',
    badge: 'SECCIÓN ARQUITECTÓNICA 2K',
    variants: [
      {
        id: 'corte-1',
        number: '01',
        pillTitle: 'Sección Transversal',
        tag: 'Corte Transversal Norte-Sur',
        subtitle: 'Sección espacial que expone el dúplex jardín, salones centrales y doble altura.',
        image: '/planos/Architectural_sectional_cutaway_perspective_3D_2K_20261027141845.jpg',
      },
      {
        id: 'corte-2',
        number: '02',
        pillTitle: 'Espacialidad PB',
        tag: 'Espacialidad Interior PB',
        subtitle: 'Relación directa entre las terrazas privadas de planta baja y los salones diáfanos.',
        image: '/planos/Architectural_sectional_cutaway_perspective_3D_2K_20261027142150.jpg',
      },
      {
        id: 'corte-3',
        number: '03',
        pillTitle: 'Estructura de Losas',
        tag: 'Transición Estructural de Losas',
        subtitle: 'Detalle de losas de concreto armado, piscinas de planta baja con muro continuo de piedra laja y alturas de 3.20 m.',
        image: '/planos/Architectural_sectional_cutaway_perspective_3D_2K_20261027142408.jpg?v=20261030',
      },
      {
        id: 'corte-4',
        number: '04',
        pillTitle: 'Mirador Penthouse',
        tag: 'Mirador Superior Penthouse',
        subtitle: 'Remate cenital y terrazas panorámicas con vistas abiertas de 180° a El Ávila.',
        image: '/planos/Architectural_sectional_cutaway_perspective_3D_2K_20261027142554.jpg',
      },
    ],
  },
  {
    id: 'explotado',
    label: 'Diagrama Explotado',
    code: '03',
    badge: 'ESTRUCTURA AXONOMÉTRICA 2K',
    variants: [
      {
        id: 'expl-1',
        number: '01',
        pillTitle: 'Despiece Integral',
        tag: 'Despiece Axonométrico Integral',
        subtitle: 'Separación vertical de losas que revela la independencia acústica y estructural por nivel.',
        image: '/planos/Axonometric_exploded_architectural_diagram_of_2K_20261027141100.jpg',
      },
      {
        id: 'expl-2',
        number: '02',
        pillTitle: 'Estratigrafía de Niveles',
        tag: 'Estratigrafía de Niveles',
        subtitle: 'Lectura secuencial desde el subsuelo de estacionamientos hasta la cubierta mirador.',
        image: '/planos/Axonometric_exploded_architectural_diagram_of_2K_20261027141958.jpg',
      },
      {
        id: 'expl-3',
        number: '03',
        pillTitle: 'Terrazas en Voladizo',
        tag: 'Capas y Terrazas en Volado',
        subtitle: 'Articulación de los balcones en voladizo continuo y jardineras perimetrales.',
        image: '/planos/Axonometric_exploded_architectural_diagram_of_2K_20261027142207.jpg',
      },
      {
        id: 'expl-4',
        number: '04',
        pillTitle: 'Núcleo & Circulaciones',
        tag: 'Núcleo Central y Circulaciones',
        subtitle: 'Ubicación de los ascensores privados directos y cajas de escaleras presurizadas.',
        image: '/planos/Axonometric_exploded_architectural_diagram_of_2K_20261027142625.jpg',
      },
    ],
  },
  {
    id: 'perspectiva',
    label: 'Perspectiva Real 2K',
    code: '04',
    badge: 'RENDER FOTORREALISTA 2K',
    variants: [
      {
        id: 'persp-1',
        number: '01',
        pillTitle: 'Fachada de Acceso Real',
        tag: 'Render Arquitectónico · Pórtico de Acceso y Balcones Laterales',
        subtitle: 'Vista real de la fachada de acceso con el portón en la zona exterior de entrada, rampa de 5 franjas y balcones extendidos lateralmente.',
        image: '/planos/RC-exterior.entrada-costado-real_2K.jpg?v=20261030',
      },
      {
        id: 'persp-2',
        number: '02',
        pillTitle: 'Fachada Frontal',
        tag: 'Fachada Frontal 2K',
        subtitle: 'Alzado en alta definición bajo la atmósfera lumínica matutina de Altamira.',
        image: '/planos/RC-exterior.frontal.jpeg_2K_20261027140555.jpg',
      },
      {
        id: 'persp-3',
        number: '03',
        pillTitle: 'Encuadre de Autor',
        tag: 'Encuadre Arquitectónico',
        subtitle: 'Perspectiva con ángulo medio destacando la horizontalidad monolítica de la obra.',
        image: '/planos/RC-exterior.frontal.jpeg_2K_20261027141020.jpg',
      },
      {
        id: 'persp-4',
        number: '04',
        pillTitle: 'Axonometría de Acceso',
        tag: 'Pórtico, Rampa y Extensión Lateral de Balcones',
        subtitle: 'Detalle axonométrico del portón posicionado en el área de acceso, rampa vehicular y balcones extendidos lateralmente.',
        image: '/planos/RC-exterior.entrada-costado.jpeg_2K_20261027142428.jpg?v=20261030',
      },
    ],
  },
];

interface PlateCanvasWithLoupeProps {
  src: string;
  alt: string;
  zoomAlt: string;
  loupeBadge: string;
  isSectionNearViewport: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  topRightExtra?: React.ReactNode;
  className?: string;
}

const PlateCanvasWithLoupe: React.FC<PlateCanvasWithLoupeProps> = ({
  src,
  alt,
  zoomAlt,
  loupeBadge,
  isSectionNearViewport,
  onSwipeLeft,
  onSwipeRight,
  topRightExtra,
  className = '',
}) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [isLoupeActive, setIsLoupeActive] = useState(false);
  const [loupeCoords, setLoupeCoords] = useState({ x: 0, y: 0 });
  const [plateDimensions, setPlateDimensions] = useState({ width: 0, height: 0 });

  const LENS_DIAMETER = 200;
  const LENS_RADIUS = LENS_DIAMETER / 2;
  const ZOOM_FACTOR = 2;

  useEffect(() => {
    setIsLoupeActive(false);
  }, [src]);

  useEffect(() => {
    if (!isLoupeActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsLoupeActive(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLoupeActive]);

  const updateLoupePosition = (clientX: number, clientY: number) => {
    if (!frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const y = Math.max(0, Math.min(clientY - rect.top, rect.height));
    setLoupeCoords({ x, y });
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!frameRef.current) return;
    if (isLoupeActive) {
      setIsLoupeActive(false);
      return;
    }
    const rect = frameRef.current.getBoundingClientRect();
    setPlateDimensions({ width: rect.width, height: rect.height });
    updateLoupePosition(e.clientX, e.clientY);
    setIsLoupeActive(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isLoupeActive) return;
    updateLoupePosition(e.clientX, e.clientY);
  };

  const handleMouseLeave = () => {
    if (isLoupeActive) setIsLoupeActive(false);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isLoupeActive || e.touches.length === 0) return;
    updateLoupePosition(e.touches[0].clientX, e.touches[0].clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (isLoupeActive || !touchStartRef.current || e.changedTouches.length === 0) {
      touchStartRef.current = null;
      return;
    }
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    touchStartRef.current = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) onSwipeLeft?.();
      else onSwipeRight?.();
    }
  };

  return (
    <div
      ref={frameRef}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative aspect-square rounded-2xl lg:rounded-3xl overflow-hidden border border-[#1B1813]/12 shadow-[0_24px_60px_-15px_rgba(27,24,19,0.16)] bg-white select-none ${
        isLoupeActive ? 'cursor-zoom-out' : 'cursor-zoom-in'
      } ${className}`}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={src}
          initial={{ opacity: 0, scale: 0.992 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="absolute inset-0 w-full h-full"
        >
          {isSectionNearViewport ? (
            <OptimizedPicture
              src={src}
              alt={alt}
              priority
              wrapperClassName="absolute inset-0 w-full h-full"
              className="block w-full h-full object-cover object-center contrast-[1.02] saturate-[1.03]"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute inset-0 w-full h-full bg-gradient-to-br from-[#EFEBE0] via-[#E5DFD0] to-[#EFEBE0] animate-pulse"
            />
          )}
        </motion.div>
      </AnimatePresence>

      {/* Halo interior editorial */}
      <div className="absolute inset-0 shadow-[inset_0_0_0_1px_rgba(27,24,19,0.06)] pointer-events-none rounded-2xl lg:rounded-3xl" />

      {/* Controles discretos en esquina superior derecha */}
      <div
        className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 flex items-center gap-2 transition-opacity duration-200"
        style={{ opacity: isLoupeActive ? 0 : 1, pointerEvents: isLoupeActive ? 'none' : 'auto' }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none px-2.5 sm:px-3 py-1 rounded-full bg-[#1B1813]/60 backdrop-blur-md border border-white/25 text-[9.5px] sm:text-[10px] font-mono tracking-wider text-[#FAF9F6] shadow-sm"
        >
          {loupeBadge}
        </span>
        {topRightExtra}
      </div>

      {/* Lupa Circular 2x Activada al Hacer Clic */}
      <div
        className="pointer-events-none absolute z-30 rounded-full overflow-hidden transition-opacity duration-150 ease-out"
        style={{
          width: `${LENS_DIAMETER}px`,
          height: `${LENS_DIAMETER}px`,
          left: `${loupeCoords.x}px`,
          top: `${loupeCoords.y}px`,
          transform: 'translate(-50%, -50%)',
          opacity: isLoupeActive ? 1 : 0,
          boxShadow:
            '0 25px 60px -10px rgba(27,24,19,0.45), 0 10px 20px -5px rgba(27,24,19,0.25), inset 0 0 15px rgba(255,255,255,0.45)',
          border: '2.5px solid rgba(255, 255, 255, 0.95)',
        }}
      >
        {isLoupeActive && plateDimensions.width > 0 && (
          <OptimizedPicture
            src={src}
            alt={zoomAlt}
            priority
            disableWrapper
            className="absolute pointer-events-none max-w-none select-none"
            style={{
              width: `${plateDimensions.width * ZOOM_FACTOR}px`,
              height: `${plateDimensions.height * ZOOM_FACTOR}px`,
              left: `${LENS_RADIUS - loupeCoords.x * ZOOM_FACTOR}px`,
              top: `${LENS_RADIUS - loupeCoords.y * ZOOM_FACTOR}px`,
              objectFit: 'cover',
              objectPosition: 'center',
            }}
          />
        )}

        <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-transparent via-white/[0.1] to-white/[0.3] pointer-events-none" />
        <div className="absolute inset-0 rounded-full border border-[#8C7452]/40 pointer-events-none" />

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-5 h-[1px] bg-white/80 absolute shadow-[0_0_2px_rgba(0,0,0,0.6)]" />
          <div className="h-5 w-[1px] bg-white/80 absolute shadow-[0_0_2px_rgba(0,0,0,0.6)]" />
          <div className="w-2 h-2 rounded-full bg-[#C9A86A] shadow-[0_0_8px_#C9A86A] z-10 border border-black/40" />
        </div>

        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#1B1813]/85 backdrop-blur-md border border-white/25 text-[10px] font-mono tracking-widest text-[#FAF9F6] uppercase whitespace-nowrap shadow-md">
          {loupeBadge}
        </div>
      </div>
    </div>
  );
};

export const InteractiveElevationViewer: React.FC<InteractiveElevationViewerProps> = ({
  onOpen3DModal,
  onPrefetch3D,
}) => {
  const intl = useIntl();
  const [activeCategory, setActiveCategory] = useState<ViewCategoryId>('elevacion');
  const [activeVariantIndex, setActiveVariantIndex] = useState<number>(0);
  const [isFullscreenOpen, setIsFullscreenOpen] = useState<boolean>(false);
  const [isSectionNearViewport, setIsSectionNearViewport] = useState<boolean>(
    () => typeof IntersectionObserver === 'undefined'
  );

  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (isSectionNearViewport || typeof IntersectionObserver === 'undefined') return;
    const target = sectionRef.current;
    if (!target) {
      setIsSectionNearViewport(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0) {
            setIsSectionNearViewport(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '350px 0px', threshold: 0.01 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [isSectionNearViewport]);

  const currentCategoryConfig = ARCHITECTURAL_CATEGORIES.find((c) => c.id === activeCategory)!;
  const currentVariant =
    currentCategoryConfig.variants[activeVariantIndex] || currentCategoryConfig.variants[0];

  // Bloqueo de scroll y cierre con Escape cuando está abierto el visor a pantalla completa
  useEffect(() => {
    if (!isFullscreenOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsFullscreenOpen(false);
      } else if (event.key === 'ArrowRight') {
        setActiveVariantIndex((prev) => (prev + 1) % currentCategoryConfig.variants.length);
      } else if (event.key === 'ArrowLeft') {
        setActiveVariantIndex(
          (prev) => (prev - 1 + currentCategoryConfig.variants.length) % currentCategoryConfig.variants.length
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreenOpen, currentCategoryConfig.variants.length]);

  // Precargar silenciosamente la siguiente lámina
  useEffect(() => {
    if (!isSectionNearViewport || typeof window === 'undefined' || typeof Image === 'undefined') {
      return;
    }
    const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (nav?.connection?.saveData) return;

    const variants = currentCategoryConfig.variants;
    if (variants.length <= 1) return;
    const nextVariant = variants[(activeVariantIndex + 1) % variants.length];
    if (!nextVariant) return;

    const nextSources = getModernImageSources(nextVariant.image);
    const preloadImg = new Image();
    preloadImg.decoding = 'async';
    preloadImg.src = nextSources.hasModernVariants ? nextSources.webp : nextSources.fallback;
  }, [isSectionNearViewport, activeCategory, activeVariantIndex, currentCategoryConfig.variants]);

  const currentTag = intl.formatMessage({
    id: `elevation.var.${currentVariant.id}.tag`,
    defaultMessage: currentVariant.tag,
  });
  const currentSubtitle = intl.formatMessage({
    id: `elevation.var.${currentVariant.id}.sub`,
    defaultMessage: currentVariant.subtitle,
  });
  const loupeBadge = intl.formatMessage({ id: 'elevation.loupeBadge' });
  const zoomAlt = intl.formatMessage({ id: 'elevation.zoomAlt' });

  const handleSelectCategory = (categoryId: ViewCategoryId) => {
    setActiveCategory(categoryId);
    setActiveVariantIndex(0);
  };

  const handleNextVariant = () => {
    setActiveVariantIndex((prev) => (prev + 1) % currentCategoryConfig.variants.length);
  };

  const handlePrevVariant = () => {
    setActiveVariantIndex(
      (prev) => (prev - 1 + currentCategoryConfig.variants.length) % currentCategoryConfig.variants.length
    );
  };

  const handleSectionKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (isFullscreenOpen) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNextVariant();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrevVariant();
    }
  };

  return (
    <section
      ref={sectionRef}
      id="elevacion"
      tabIndex={0}
      onKeyDown={handleSectionKeyDown}
      aria-label={intl.formatMessage({ id: 'elevation.title' })}
      className="relative w-full min-h-[100dvh] bg-[#FAF9F6] border-t border-[#1B1813]/10 flex flex-col justify-between px-3 sm:px-6 lg:px-8 pt-[108px] md:pt-[76px] pb-6 sm:pb-8 gap-4 sm:gap-5 select-none scroll-mt-24 md:scroll-mt-16 focus-visible:outline-none"
    >
      {/* Resplandor ambiental marfil cálido */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(140,116,82,0.06)_0%,transparent_65%)] pointer-events-none" />

      {/* ── ENCABEZADO EDITORIAL SUPERIOR ── */}
      <div className="relative z-20 shrink-0 w-full max-w-[1720px] mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center space-x-2.5 min-w-0">
          <span className="font-mono text-[10px] text-[#75603F] tracking-[0.24em] uppercase font-semibold truncate">
            {intl.formatMessage({ id: 'elevation.title' })}
          </span>
          <span className="hidden sm:inline text-[#1B1813]/20 text-xs font-mono" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline font-meta text-[10px] text-[#5A554A] tracking-[0.2em] uppercase truncate">
            {currentCategoryConfig.badge}
          </span>
        </div>

        {onOpen3DModal && (
          <button
            type="button"
            onClick={() => onOpen3DModal(activeCategory === 'explotado' ? 'exploded' : 'assembled')}
            onMouseEnter={onPrefetch3D}
            onFocus={onPrefetch3D}
            className="min-h-[42px] sm:min-h-[40px] w-full sm:w-auto justify-center px-4.5 rounded-full bg-[#1B1813] hover:bg-[#2A241C] text-[#FAF9F6] font-meta text-[10px] tracking-[0.15em] uppercase font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-all active:scale-95 cursor-pointer shadow-[0_6px_18px_rgba(27,24,19,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] shrink-0"
          >
            <Box className="w-3.5 h-3.5 text-[#C9A86A] shrink-0" aria-hidden="true" />
            <span>
              {activeCategory === 'explotado'
                ? intl.formatMessage({ id: 'elevation.open3dExploded' })
                : intl.formatMessage({ id: 'elevation.open3dAssembled' })}
            </span>
          </button>
        )}
      </div>

      {/* ── ESCENARIO PRINCIPAL MONOGRÁFICO 2K (LÁMINA PROTAGÓNICA DE GRAN FORMATO) ── */}
      <div className="relative z-10 flex-1 w-full max-w-[1720px] mx-auto flex flex-col xl:flex-row items-center justify-center gap-5 sm:gap-6 xl:gap-10">
        {/* Columna Editorial Monográfica (Compacta en escritorio · Bajo la lámina en móvil/tablet) */}
        <div className="w-full max-w-2xl xl:max-w-none xl:w-[310px] 2xl:w-[350px] shrink-0 flex flex-col justify-center space-y-2.5 sm:space-y-3.5 text-left order-2 xl:order-1 px-1 sm:px-0">
          <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.2em] uppercase text-[#5A554A]">
            <span className="text-[#75603F] font-semibold tabular-nums">
              {currentVariant.number} / {String(currentCategoryConfig.variants.length).padStart(2, '0')}
            </span>
            <span className="text-[#1B1813]/25" aria-hidden="true">·</span>
            <span className="truncate">
              {intl.formatMessage({
                id: `elevation.cat.${currentCategoryConfig.id}`,
                defaultMessage: currentCategoryConfig.label,
              })}
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={`${currentVariant.id}-meta`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease: 'easeOut' }}
              className="space-y-2"
            >
              <h2 className="font-display text-2xl sm:text-3xl xl:text-[2.1rem] text-[#1B1813] leading-[1.12] tracking-tight [text-wrap:balance]">
                {currentTag}
              </h2>
              <p className="font-serif text-sm sm:text-[15px] text-[#5A554A] leading-relaxed font-light">
                {currentSubtitle}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Navegación Rápida + Indicación de Lupa */}
          <div className="pt-1.5 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrevVariant}
                className="w-10 h-10 rounded-full bg-white/90 hover:bg-[#1B1813] text-[#1B1813] hover:text-[#FAF9F6] border border-[#1B1813]/12 shadow-2xs flex items-center justify-center transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
                title={intl.formatMessage({ id: 'elevation.prevTitle' })}
                aria-label={intl.formatMessage({ id: 'elevation.prevTitle' })}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextVariant}
                className="w-10 h-10 rounded-full bg-white/90 hover:bg-[#1B1813] text-[#1B1813] hover:text-[#FAF9F6] border border-[#1B1813]/12 shadow-2xs flex items-center justify-center transition-all cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452]"
                title={intl.formatMessage({ id: 'elevation.nextTitle' })}
                aria-label={intl.formatMessage({ id: 'elevation.nextTitle' })}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <span className="font-mono text-[10px] tracking-wider text-[#5A554A]">
              {intl.formatMessage({ id: 'gallery.loupeHint' })}
            </span>
          </div>
        </div>

        {/* Marco Cuadrado 2K de Gran Escala (Hasta 880×880px en escritorio · 100% ancho útil en móvil/tablet) */}
        <div className="w-full xl:flex-1 flex items-center justify-center order-1 xl:order-2">
          <PlateCanvasWithLoupe
            src={currentVariant.image}
            alt={currentTag}
            zoomAlt={zoomAlt}
            loupeBadge={loupeBadge}
            isSectionNearViewport={isSectionNearViewport}
            onSwipeLeft={handleNextVariant}
            onSwipeRight={handlePrevVariant}
            className="w-full max-w-[min(94vw,72dvh,760px)] xl:w-[min(100%,78dvh,880px)] xl:max-w-[880px]"
            topRightExtra={
              <button
                type="button"
                onClick={() => setIsFullscreenOpen(true)}
                aria-label={intl.formatMessage({ id: 'elevation.expand' })}
                title={intl.formatMessage({ id: 'elevation.expand' })}
                className="w-10 h-10 sm:w-9 sm:h-9 rounded-full bg-[#1B1813]/70 hover:bg-[#1B1813] backdrop-blur-md border border-white/25 text-[#FAF9F6] flex items-center justify-center shadow-sm transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A86A]"
              >
                <Maximize2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            }
          />
        </div>
      </div>

      {/* ── BARRA DE NAVEGACIÓN ARQUITECTÓNICA INFERIOR (UNIFICADA CON LA GALERÍA · CERO COLISIÓN) ── */}
      <div className="relative z-20 shrink-0 w-full flex justify-center pt-1">
        <div className="flex flex-col xl:flex-row items-center gap-1.5 xl:gap-2 px-2 py-2 xl:px-2.5 xl:py-1.5 rounded-2xl xl:rounded-full bg-[#FAF9F6]/94 backdrop-blur-2xl border border-[#1B1813]/12 shadow-[0_12px_32px_rgba(27,24,19,0.09),inset_0_1px_0_rgba(255,255,255,0.95)] w-full xl:w-auto max-w-full">
          {/* Familias Técnicas */}
          <div className="flex items-center justify-start sm:justify-center gap-1 overflow-x-auto no-scrollbar snap-x snap-mandatory w-full xl:w-auto max-w-full px-0.5">
            {ARCHITECTURAL_CATEGORIES.map((cat) => {
              const isCatActive = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleSelectCategory(cat.id)}
                  aria-pressed={isCatActive}
                  className={`snap-start px-3.5 min-h-[38px] xl:min-h-[32px] rounded-full text-[10px] font-mono tracking-[0.13em] uppercase whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                    isCatActive
                      ? 'bg-[#1B1813] text-[#FAF9F6] font-semibold shadow-[0_2px_8px_rgba(27,24,19,0.22)]'
                      : 'text-[#5A554A] hover:text-[#1B1813] hover:bg-[#1B1813]/[0.06]'
                  }`}
                >
                  {intl.formatMessage({
                    id: `elevation.cat.${cat.id}`,
                    defaultMessage: cat.label,
                  })}
                </button>
              );
            })}
          </div>

          {/* Separador Arquitectónico */}
          <div
            aria-hidden="true"
            className="w-[92%] h-[1px] xl:w-[1px] xl:h-5 bg-[#1B1813]/12 shrink-0"
          />

          {/* Láminas de la Familia Activa */}
          <div className="flex items-center justify-start sm:justify-center gap-1 overflow-x-auto no-scrollbar snap-x snap-mandatory w-full xl:w-auto max-w-full px-0.5">
            {currentCategoryConfig.variants.map((variant, idx) => {
              const isVarActive = activeVariantIndex === idx;
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => setActiveVariantIndex(idx)}
                  aria-pressed={isVarActive}
                  className={`snap-start px-3 min-h-[36px] xl:min-h-[32px] rounded-full text-[10px] font-mono tracking-[0.12em] uppercase whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                    isVarActive
                      ? 'bg-[#8C7452] text-[#FAF9F6] font-medium shadow-[0_2px_10px_rgba(140,116,82,0.3)]'
                      : 'text-[#5A554A] hover:text-[#1B1813] hover:bg-[#1B1813]/[0.06]'
                  }`}
                >
                  {intl.formatMessage({
                    id: `elevation.var.${variant.id}.pill`,
                    defaultMessage: variant.pillTitle,
                  })}
                </button>
              );
            })}
          </div>

          {/* Contador Editorial */}
          <span
            aria-hidden="true"
            className="hidden 2xl:inline-flex items-center pl-1.5 pr-2 font-mono text-[10px] tabular-nums tracking-widest text-[#8C7452] border-l border-[#1B1813]/10 shrink-0"
          >
            {currentVariant.number}/{String(currentCategoryConfig.variants.length).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* ── VISOR AMPLIADO A PANTALLA COMPLETA (CON LUPA 2× ACTIVA) ── */}
      <AnimatePresence>
        {isFullscreenOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={currentTag}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsFullscreenOpen(false);
            }}
            className="fixed inset-0 z-[80] bg-[#14120E]/95 backdrop-blur-xl flex flex-col items-center justify-between px-3 sm:px-6 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] gap-3"
          >
            {/* Cabecera del Lightbox */}
            <div className="w-full max-w-[1400px] flex items-center justify-between gap-3 text-[#FAF9F6]">
              <div className="min-w-0">
                <div className="font-mono text-[10px] tracking-[0.2em] uppercase text-[#C9A86A] truncate">
                  {currentVariant.number} / {String(currentCategoryConfig.variants.length).padStart(2, '0')} · {currentCategoryConfig.badge}
                </div>
                <div className="font-display text-lg sm:text-2xl truncate">
                  {currentTag}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePrevVariant}
                  aria-label={intl.formatMessage({ id: 'elevation.prevTitle' })}
                  className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[#FAF9F6] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextVariant}
                  aria-label={intl.formatMessage({ id: 'elevation.nextTitle' })}
                  className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[#FAF9F6] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setIsFullscreenOpen(false)}
                  aria-label={intl.formatMessage({ id: 'elevation.closeFullscreen' })}
                  className="w-11 h-11 sm:w-10 sm:h-10 rounded-full bg-white/15 hover:bg-[#8C7452] border border-white/20 text-[#FAF9F6] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Lámina 2K al máximo tamaño posible del viewport */}
            <div className="flex-1 min-h-0 w-full flex items-center justify-center">
              <PlateCanvasWithLoupe
                src={currentVariant.image}
                alt={currentTag}
                zoomAlt={zoomAlt}
                loupeBadge={loupeBadge}
                isSectionNearViewport
                onSwipeLeft={handleNextVariant}
                onSwipeRight={handlePrevVariant}
                className="w-[min(94vw,78dvh)] sm:w-[min(94vw,82dvh)] max-w-[1100px]"
              />
            </div>

            <p className="font-serif text-xs sm:text-sm text-[#C9C4B5] text-center max-w-2xl line-clamp-2">
              {currentSubtitle}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};