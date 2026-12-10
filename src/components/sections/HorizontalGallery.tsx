import React, { useRef, useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence, useScroll, useTransform, useMotionValueEvent } from 'motion/react';
import { useIntl } from 'react-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { OptimizedPicture } from '../ui/OptimizedPicture';

type GalleryCategoryId = 'exteriores' | 'pb-norte' | 'pb-sur' | 'penthouse';

interface CategoryConfig {
  id: GalleryCategoryId;
  label: string;
  badge: string;
}

const CATEGORIES: CategoryConfig[] = [
  { id: 'exteriores', label: 'Exteriores', badge: 'FACHADAS & ENTORNO' },
  { id: 'pb-norte', label: 'PB Norte · Ávila', badge: 'RESIDENCIAS PB NORTE' },
  { id: 'pb-sur', label: 'PB Sur · Valle', badge: 'RESIDENCIAS PB SUR' },
  { id: 'penthouse', label: 'Penthouse', badge: 'MIRADORES SUPERIORES' },
];

interface GallerySlide {
  id: string;
  categoryId: GalleryCategoryId;
  tag: string;
  title: string;
  subtitle: string;
  image: string;
  dockLabel: string;
  frameAspect?: 'square' | 'wide';
}

const ALL_SLIDES: GallerySlide[] = [
  // 1. EXTERIORES & FACHADAS
  {
    id: 'ext-frontal',
    categoryId: 'exteriores',
    tag: 'FACHADA PRINCIPAL',
    title: 'El Ávila como Testigo',
    subtitle: 'Implantación al pie del Parque Nacional en Altamira. Ocho residencias concebidas como un solo volumen escultórico que dialoga con la tradición moderna caraqueña.',
    image: '/imagen/exterior/RC-exterior.frontal.jpeg',
    dockLabel: 'Frontal',
    frameAspect: 'square',
  },
  {
    id: 'ext-urbana',
    categoryId: 'exteriores',
    tag: 'IMPLANTACIÓN URBANA',
    title: 'Presencia en la 8va Transversal',
    subtitle: 'Relación armónica con el perfil urbano de Altamira. El edificio se retranquea generando un zócalo vegetal que aporta privacidad absoluta a las residencias de cota baja.',
    image: '/imagen/exterior/RC-exterior.frontal-lejos.jpeg',
    dockLabel: 'Urbana',
    frameAspect: 'square',
  },
  {
    id: 'ext-celosias',
    categoryId: 'exteriores',
    tag: 'HONESTIDAD CONSTRUCTIVA',
    title: 'Materia y Verdad',
    subtitle: 'Concreto visto en obra limpia, celosías de protección solar y perfilería arquitectónica. Materiales nobles que dialogan con el clima y envejecen con carácter.',
    image: '/imagen/exterior/RC.exterior.ventanal-p1op2.jpeg',
    dockLabel: 'Celosías',
    frameAspect: 'wide',
  },
  {
    id: 'ext-lateral',
    categoryId: 'exteriores',
    tag: 'VOLUMETRÍA ESCULTÓRICA',
    title: 'Alzado Lateral y Muros Pantalla',
    subtitle: 'Muros ciegos en concreto visto intercalados con aberturas estratégicas. Una arquitectura que resguarda la privacidad entre vecinos y orienta las miradas hacia la naturaleza.',
    image: '/imagen/exterior/RC-exterior.costado.izquierdo.jpeg',
    dockLabel: 'Lateral',
    frameAspect: 'square',
  },
  {
    id: 'ext-acceso',
    categoryId: 'exteriores',
    tag: 'ACCESO & UMBRAL',
    title: 'Pórtico y Entrada Peatonal',
    subtitle: 'El umbral de ingreso está concebido como una transición de serenidad: control de acceso biométrico discreto, pavimento en granito pulido y muro vegetal de bienvenida.',
    image: '/imagen/exterior/RC-exterior.entrada-costado.jpeg',
    dockLabel: 'Acceso',
    frameAspect: 'square',
  },
  {
    id: 'ext-patio',
    categoryId: 'exteriores',
    tag: 'JARDINES & PAISAJISMO',
    title: 'Patio Ajardinado de Planta Baja',
    subtitle: 'Un microclima fresco al pie del Ávila que ofrece el confort de una casa unifamiliar aislada con la total seguridad de un conjunto privado de autor.',
    image: '/imagen/exterior/RC-exterior.PB-patio.jpeg',
    dockLabel: 'Patio',
    frameAspect: 'wide',
  },

  // 2. PB NORTE · EL ÁVILA
  {
    id: 'pbn-salon',
    categoryId: 'pb-norte',
    tag: 'ÁREA SOCIAL',
    title: 'Espacios sin Fronteras',
    subtitle: 'Alturas libres imponentes de 3.20 metros, salones diáfanos sin columnas intermedias y una transición fluida hacia los ventanales que baña el interior de luz natural tamizada.',
    image: '/imagen/interior/pb-norte/02_PB_Norte_Salon.jpeg',
    dockLabel: 'Salón',
    frameAspect: 'wide',
  },
  {
    id: 'pbn-terraza',
    categoryId: 'pb-norte',
    tag: 'EXTERIOR DE AUTOR',
    title: 'El Jardín y la Terraza Norte',
    subtitle: 'Terrazas continuas y jardines privados protegidos del entorno urbano. Un oasis de calma diseñado para la contemplación directa de la cresta verde del Parque Nacional.',
    image: '/imagen/interior/pb-norte/01_PB_Norte_Terraza.jpeg',
    dockLabel: 'Terraza',
    frameAspect: 'wide',
  },
  {
    id: 'pbn-cocina',
    categoryId: 'pb-norte',
    tag: 'ALTA COCINA DE AUTOR',
    title: 'Cocina Gourmet & Isla Social',
    subtitle: 'Isla central escultórica en cuarcita exótica con carpintería europea oculta sin tiradores. Equipada con electrodomésticos empotrados de grado profesional e iluminación cenital.',
    image: '/imagen/interior/pb-norte/03_PB_Norte_Cocina.jpeg',
    dockLabel: 'Cocina',
    frameAspect: 'wide',
  },

  // 3. PB SUR · EL VALLE
  {
    id: 'pbs-salon',
    categoryId: 'pb-sur',
    tag: 'ÁREA SOCIAL',
    title: 'Salón Principal Diáfano PB Sur',
    subtitle: 'Composición sobria orientada al sur hacia la panorámica del valle de Caracas. Su orientación captura una calidez solar envolvente durante las mañanas y tardes caraqueñas.',
    image: '/imagen/interior/pb-sur/05_PB_Sur_Salon.jpeg',
    dockLabel: 'Salón',
    frameAspect: 'wide',
  },
  {
    id: 'pbs-terraza',
    categoryId: 'pb-sur',
    tag: 'EXPANSIÓN PRIVADA',
    title: 'Terraza y Deck Perimetral PB Sur',
    subtitle: 'Refugio al aire libre con aleros de concreto que proporcionan sombra permanente y resguardo de la lluvia tropical sin restar luminosidad al interior.',
    image: '/imagen/interior/pb-sur/04_PB_Sur_Terraza.jpeg',
    dockLabel: 'Terraza',
    frameAspect: 'wide',
  },
  {
    id: 'pbs-cocina',
    categoryId: 'pb-sur',
    tag: 'ALTA COCINA DE AUTOR',
    title: 'Cocina & Desayunador PB Sur',
    subtitle: 'Concepto abierto que articula elegancia minimalista con funcionalidad gastronómica. Tonos minerales cálidos y conexión directa con el comedor formal y área de servicio.',
    image: '/imagen/interior/pb-sur/06_PB_Sur_Cocina.jpeg',
    dockLabel: 'Cocina',
    frameAspect: 'wide',
  },

  // 4. PENTHOUSE
  {
    id: 'ph-cima',
    categoryId: 'penthouse',
    tag: 'MIRADOR SUPERIOR',
    title: 'La Cima Panorámica',
    subtitle: 'Perspectivas de 180° sobre el valle de Caracas y la cresta verde del Ávila, con terrazas perimetrales y privacidad absoluta.',
    image: '/imagen/exterior/RC-exterior.ventanal-PH.jpeg',
    dockLabel: 'Mirador',
    frameAspect: 'square',
  },
  {
    id: 'ph-doble-altura',
    categoryId: 'penthouse',
    tag: 'VOLADIZOS Y VENTANALES',
    title: 'Doble Altura y Voladizos Perimetrales',
    subtitle: 'Grandes luces estructurales con losas en voladizo continuo. Fachadas completamente acristaladas con atenuación solar y acústica de máxima especificación.',
    image: '/imagen/exterior/RC.exterior.ventanal.jpeg',
    dockLabel: 'Doble Altura',
    frameAspect: 'square',
  },
  {
    id: 'ph-transicion',
    categoryId: 'penthouse',
    tag: 'LUCES Y CELOSÍAS',
    title: 'Transición Vidriada y Luz Cenital',
    subtitle: 'La modulación de celosías regula el asoleamiento de la tarde, creando un juego dinámico de luces y sombras en los salones de doble altura.',
    image: '/imagen/exterior/RC.exterior.sala-ventanal-p1op2.jpeg',
    dockLabel: 'Ventanales',
    frameAspect: 'wide',
  },
];

interface AppleCircularLoupeImageProps {
  src: string;
  alt: string;
  zoomAlt: string;
  loupeHint: string;
  priority?: boolean;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  children?: React.ReactNode;
}

const AppleCircularLoupeImage: React.FC<AppleCircularLoupeImageProps> = ({
  src,
  alt,
  zoomAlt,
  loupeHint,
  priority = false,
  onSwipeLeft,
  onSwipeRight,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [isLoupeActive, setIsLoupeActive] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  const LENS_DIAMETER = 190;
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

  const updateCoordinates = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const y = Math.max(0, Math.min(clientY - rect.top, rect.height));
    setCoords({ x, y });
  };

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (!containerRef.current) return;
    if (isLoupeActive) {
      setIsLoupeActive(false);
      return;
    }
    const rect = containerRef.current.getBoundingClientRect();
    setDimensions({ width: rect.width, height: rect.height });
    updateCoordinates(e.clientX, e.clientY);
    setIsLoupeActive(true);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isLoupeActive) return;
    updateCoordinates(e.clientX, e.clientY);
  };

  const handleMouseLeave = () => {
    if (isLoupeActive) {
      setIsLoupeActive(false);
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
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) onSwipeLeft?.();
      else onSwipeRight?.();
    }
  };

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`relative w-full h-full bg-[#EFEBE0] group select-none overflow-hidden ${
        isLoupeActive ? 'cursor-zoom-out' : 'cursor-zoom-in'
      }`}
    >
      {/* Imagen Arquitectónica HD Full-Bleed */}
      <OptimizedPicture
        src={src}
        alt={alt}
        priority={priority}
        rootMargin="300px 700px"
        wrapperClassName="relative w-full h-full"
        className="absolute inset-0 w-full h-full object-cover object-center contrast-[1.03] saturate-[1.05] brightness-[1.02]"
      />

      {/* Sutil halo interior para acabado editorial */}
      <div className="absolute inset-0 shadow-[inset_0_0_0_1px_rgba(27,24,19,0.06)] pointer-events-none" />

      {children}

      {/* Lupa Circular Clásica Estilo Apple (Activada al hacer clic · Zoom 2x) */}
      <div
        className="pointer-events-none absolute z-30 rounded-full overflow-hidden transition-opacity duration-150 ease-out"
        style={{
          width: `${LENS_DIAMETER}px`,
          height: `${LENS_DIAMETER}px`,
          left: `${coords.x}px`,
          top: `${coords.y}px`,
          transform: 'translate(-50%, -50%)',
          opacity: isLoupeActive ? 1 : 0,
          boxShadow:
            '0 25px 60px -10px rgba(27,24,19,0.45), 0 10px 20px -5px rgba(27,24,19,0.25), inset 0 0 15px rgba(255,255,255,0.45)',
          border: '2.5px solid rgba(255, 255, 255, 0.95)',
        }}
      >
        {isLoupeActive && dimensions.width > 0 && (
          <OptimizedPicture
            src={src}
            alt={zoomAlt}
            priority
            disableWrapper
            className="absolute pointer-events-none max-w-none select-none"
            style={{
              width: `${dimensions.width * ZOOM_FACTOR}px`,
              height: `${dimensions.height * ZOOM_FACTOR}px`,
              left: `${LENS_RADIUS - coords.x * ZOOM_FACTOR}px`,
              top: `${LENS_RADIUS - coords.y * ZOOM_FACTOR}px`,
              objectFit: 'cover',
              objectPosition: 'center',
            }}
          />
        )}

        {/* Reflejo Especular Diagonal */}
        <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-transparent via-white/[0.1] to-white/[0.3] pointer-events-none" />

        {/* Anillo Perimetral Biselado Oro Cálido */}
        <div className="absolute inset-0 rounded-full border border-[#8C7452]/40 pointer-events-none" />

        {/* Retícula de Precisión */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-5 h-[1px] bg-white/80 absolute shadow-[0_0_2px_rgba(0,0,0,0.6)]" />
          <div className="h-5 w-[1px] bg-white/80 absolute shadow-[0_0_2px_rgba(0,0,0,0.6)]" />
          <div className="w-2 h-2 rounded-full bg-[#C9A86A] shadow-[0_0_8px_#C9A86A] z-10 border border-black/40" />
        </div>

        {/* Micro-Píldora Flotante Superior en Lupa */}
        <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-[#1B1813]/85 backdrop-blur-md border border-white/25 text-[10px] font-mono tracking-widest text-[#FAF9F6] uppercase whitespace-nowrap shadow-md">
          2×
        </div>
      </div>

      {/* Pista de la lupa */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-3 right-3 sm:top-4 sm:right-4 z-20 px-2.5 sm:px-3 py-1 rounded-full bg-white/20 backdrop-blur-md border border-white/35 text-[9.5px] sm:text-[10.5px] font-mono tracking-wider text-[#FAF9F6] [text-shadow:0_1px_6px_rgba(0,0,0,0.65)] shadow-[0_8px_24px_rgba(27,24,19,0.12)] transition-opacity duration-200"
        style={{ opacity: isLoupeActive ? 0 : 1 }}
      >
        {loupeHint}
      </div>
    </div>
  );
};

export const HorizontalGallery = () => {
  const intl = useIntl();
  const targetRef = useRef<HTMLDivElement>(null);
  const [selectedCategory, setSelectedCategory] = useState<GalleryCategoryId>('exteriores');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const currentSlides = useMemo(() => {
    return ALL_SLIDES.filter((slide) => slide.categoryId === selectedCategory);
  }, [selectedCategory]);

  const { scrollYProgress } = useScroll({
    target: targetRef,
  });

  const maxTranslatePercent = useMemo(() => {
    if (currentSlides.length <= 1) return '0%';
    return `-${((currentSlides.length - 1) / currentSlides.length) * 100}%`;
  }, [currentSlides.length]);

  const x = useTransform(scrollYProgress, [0, 1], ['0%', maxTranslatePercent]);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (isMobileViewport) return;
    const total = currentSlides.length;
    if (total <= 1) {
      setActiveSlideIndex(0);
      return;
    }
    const index = Math.min(total - 1, Math.max(0, Math.round(latest * (total - 1))));
    setActiveSlideIndex(index);
  });

  const handleSelectCategory = (categoryId: GalleryCategoryId) => {
    setSelectedCategory(categoryId);
    setActiveSlideIndex(0);
    if (!isMobileViewport && targetRef.current) {
      const rect = targetRef.current.getBoundingClientRect();
      const sectionTop = rect.top + window.pageYOffset;
      window.scrollTo({ top: sectionTop, behavior: 'smooth' });
    }
  };

  const scrollToSlide = (index: number) => {
    const safeIndex = Math.max(0, Math.min(index, currentSlides.length - 1));
    if (isMobileViewport) {
      setActiveSlideIndex(safeIndex);
      return;
    }
    if (!targetRef.current) return;
    const total = currentSlides.length;
    if (total <= 1) return;
    const rect = targetRef.current.getBoundingClientRect();
    const sectionTop = rect.top + window.pageYOffset;
    const sectionHeight = targetRef.current.offsetHeight - window.innerHeight;
    const targetY = sectionTop + (safeIndex / (total - 1)) * sectionHeight;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  const handlePrevSlide = () => {
    const nextIdx = (activeSlideIndex - 1 + currentSlides.length) % currentSlides.length;
    scrollToSlide(nextIdx);
  };

  const handleNextSlide = () => {
    const nextIdx = (activeSlideIndex + 1) % currentSlides.length;
    scrollToSlide(nextIdx);
  };

  const activeMobileSlide = currentSlides[activeSlideIndex] || currentSlides[0];

  const renderDock = (compact?: boolean) => (
    <div
      className={`flex flex-col lg:flex-row items-center gap-1 lg:gap-2 px-2 py-1.5 lg:px-2.5 lg:py-1.5 rounded-2xl lg:rounded-full bg-[#FAF9F6]/92 backdrop-blur-2xl border border-[#1B1813]/12 shadow-[0_12px_32px_rgba(27,24,19,0.09),inset_0_1px_0_rgba(255,255,255,0.95)] ${
        compact ? 'w-full max-w-full' : 'max-w-[96vw]'
      }`}
    >
      {/* Categorías Principales */}
      <div className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar max-w-full">
        {CATEGORIES.map((cat) => {
          const isCatActive = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => handleSelectCategory(cat.id)}
              aria-pressed={isCatActive}
              className={`px-3 lg:px-3.5 h-8 sm:h-8 rounded-full text-[10px] font-mono tracking-[0.13em] uppercase whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                isCatActive
                  ? 'bg-[#1B1813] text-[#FAF9F6] font-semibold shadow-[0_2px_8px_rgba(27,24,19,0.22)]'
                  : 'text-[#5A554A] hover:text-[#1B1813] hover:bg-[#1B1813]/[0.06]'
              }`}
            >
              {intl.formatMessage({
                id: `gallery.cat.${cat.id}.label`,
                defaultMessage: cat.label,
              })}
            </button>
          );
        })}
      </div>

      {/* Separador Arquitectónico */}
      <div
        aria-hidden="true"
        className="w-[92%] h-[1px] lg:w-[1px] lg:h-5 bg-[#1B1813]/12 shrink-0"
      />

      {/* Perspectivas de la Categoría Activa */}
      <div className="flex items-center gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar max-w-full">
        {currentSlides.map((slide, idx) => {
          const isActive = activeSlideIndex === idx;
          return (
            <button
              key={slide.id}
              type="button"
              onClick={() => scrollToSlide(idx)}
              aria-pressed={isActive}
              className={`px-2.5 lg:px-3 h-7 sm:h-8 rounded-full text-[10px] font-mono tracking-[0.12em] uppercase whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8C7452] ${
                isActive
                  ? 'bg-[#8C7452] text-[#FAF9F6] font-medium shadow-[0_2px_10px_rgba(140,116,82,0.3)]'
                  : 'text-[#5A554A] hover:text-[#1B1813] hover:bg-[#1B1813]/[0.06]'
              }`}
            >
              {intl.formatMessage({
                id: `gallery.slide.${slide.id}.dock`,
                defaultMessage: slide.dockLabel,
              })}
            </button>
          );
        })}
      </div>

      {/* Contador Editorial */}
      <span
        aria-hidden="true"
        className="hidden xl:inline-flex items-center pl-1.5 pr-2 font-mono text-[10px] tabular-nums tracking-widest text-[#8C7452] border-l border-[#1B1813]/10 shrink-0"
      >
        {String(activeSlideIndex + 1).padStart(2, '0')}/{String(currentSlides.length).padStart(2, '0')}
      </span>
    </div>
  );

  const renderSlideCaption = (slide: GallerySlide) => {
    const translatedTitle = intl.formatMessage({
      id: `gallery.slide.${slide.id}.title`,
      defaultMessage: slide.title,
    });
    const translatedTag = intl.formatMessage({
      id: `gallery.slide.${slide.id}.tag`,
      defaultMessage: slide.tag,
    });
    const translatedSubtitle = intl.formatMessage({
      id: `gallery.slide.${slide.id}.subtitle`,
      defaultMessage: slide.subtitle,
    });
    const translatedBadge = intl.formatMessage({
      id: `gallery.cat.${slide.categoryId}.badge`,
      defaultMessage:
        CATEGORIES.find((c) => c.id === slide.categoryId)?.badge || 'RESIDENCIAS',
    });

    return (
      <div className="pointer-events-none absolute left-3 right-3 sm:right-auto bottom-3 sm:left-6 sm:bottom-6 lg:left-8 lg:bottom-8 z-20 max-w-md lg:max-w-xl rounded-2xl bg-transparent backdrop-blur-[4px] border border-white/25 p-3.5 sm:p-5 flex flex-col space-y-1.5 sm:space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-[9.5px] sm:text-[10px] font-mono tracking-[0.18em] text-[#FAF9F6] uppercase font-semibold [text-shadow:0_1px_6px_rgba(0,0,0,0.75)]">
            {translatedBadge}
          </span>
          <span className="text-white/75 text-xs font-mono [text-shadow:0_1px_6px_rgba(0,0,0,0.75)]" aria-hidden="true">
            ·
          </span>
          <span className="text-[9.5px] sm:text-[10px] font-mono tracking-widest text-[#FAF9F6]/95 uppercase font-medium [text-shadow:0_1px_8px_rgba(0,0,0,0.85)]">
            {translatedTag}
          </span>
        </div>

        <h2 className="font-display text-xl sm:text-3xl lg:text-[2.35rem] text-[#FAF9F6] leading-[1.08] tracking-tight [text-wrap:balance] [text-shadow:0_2px_14px_rgba(0,0,0,0.75),0_1px_3px_rgba(0,0,0,0.9)]">
          {translatedTitle}
        </h2>

        <p className="font-serif text-xs sm:text-sm md:text-[15px] text-[#FAF9F6]/95 leading-relaxed font-light line-clamp-3 sm:line-clamp-none [text-shadow:0_1px_10px_rgba(0,0,0,0.8),0_1px_2px_rgba(0,0,0,0.9)]">
          {translatedSubtitle}
        </p>
      </div>
    );
  };

  return (
    <section
      ref={targetRef}
      id="galeria"
      className="relative md:h-[380vh] bg-[#FAF9F6] border-t border-[#1B1813]/10"
    >
      {/* ── VISTA MÓVIL (< 768px): EXPERIENCIA TÁCTIL SWIPEABLE CON IMÁGENES DE GRAN FORMATO ── */}
      <div className="md:hidden relative w-full bg-[#FAF9F6] pt-[92px] pb-7 px-3 flex flex-col gap-3.5">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(140,116,82,0.06)_0%,transparent_60%)] pointer-events-none" />

        {/* Cabecera Editorial Móvil */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[10px] text-[#75603F] tracking-[0.2em] uppercase font-semibold truncate">
              {intl.formatMessage({ id: 'gallery.kickerLeft' })}
            </span>
            <span className="text-[#1B1813]/25 text-xs font-mono" aria-hidden="true">·</span>
            <span className="font-mono text-[10px] tabular-nums text-[#8C7452] shrink-0">
              {String(activeSlideIndex + 1).padStart(2, '0')}/{String(currentSlides.length).padStart(2, '0')}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrevSlide}
              aria-label={intl.formatMessage({ id: 'gallery.prevSlide' })}
              className="w-9 h-9 rounded-full bg-white/90 border border-[#1B1813]/12 text-[#1B1813] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNextSlide}
              aria-label={intl.formatMessage({ id: 'gallery.nextSlide' })}
              className="w-9 h-9 rounded-full bg-white/90 border border-[#1B1813]/12 text-[#1B1813] flex items-center justify-center active:scale-95 transition-transform cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Marco Fotográfico Móvil Amplio (64dvh) */}
        <div className="relative z-10 w-full h-[64dvh] min-h-[420px] max-h-[640px] rounded-2xl overflow-hidden border border-[#1B1813]/10 shadow-[0_20px_48px_-12px_rgba(27,24,19,0.16)] bg-[#EFEBE0]">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeMobileSlide.id}
              initial={{ opacity: 0.25 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0.25 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
              className="w-full h-full"
            >
              <AppleCircularLoupeImage
                src={activeMobileSlide.image}
                alt={intl.formatMessage({
                  id: `gallery.slide.${activeMobileSlide.id}.title`,
                  defaultMessage: activeMobileSlide.title,
                })}
                zoomAlt={intl.formatMessage(
                  { id: 'gallery.zoomAlt' },
                  {
                    title: intl.formatMessage({
                      id: `gallery.slide.${activeMobileSlide.id}.title`,
                      defaultMessage: activeMobileSlide.title,
                    }),
                  }
                )}
                loupeHint={intl.formatMessage({ id: 'gallery.loupeHint' })}
                priority
                onSwipeLeft={handleNextSlide}
                onSwipeRight={handlePrevSlide}
              >
                {renderSlideCaption(activeMobileSlide)}
              </AppleCircularLoupeImage>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Barra de Navegación Arquitectónica Inferior Móvil (Cero Colisión) */}
        <div className="relative z-10 w-full flex justify-center">
          {renderDock(true)}
        </div>
      </div>

      {/* ── VISTA TABLET & ESCRITORIO (>= 768px): GALERÍA HORIZONTAL FULL-STAGE DE GRAN ESCALA ── */}
      <div className="hidden md:flex sticky top-0 h-[100dvh] flex-col justify-between overflow-hidden pt-[62px] lg:pt-[64px]">
        {/* Resplandor ambiental marfil cálido */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(140,116,82,0.06)_0%,transparent_60%)] pointer-events-none" />

        {/* Barra Láser de Progreso Superior */}
        <motion.div
          style={{ scaleX: scrollYProgress }}
          className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#8C7452] via-[#C9A86A] to-[#8C7452] origin-left z-30"
        />

        {/* Cabecera Editorial Fina (Siempre debajo del Header fijo, nunca tapada) */}
        <div className="relative z-20 shrink-0 w-full max-w-[1780px] mx-auto px-5 lg:px-8 pt-2.5 pb-2 flex items-center justify-between gap-4">
          <div className="flex items-center space-x-2.5 min-w-0">
            <span className="font-mono text-[10px] text-[#75603F] tracking-[0.24em] uppercase font-semibold truncate">
              {intl.formatMessage({ id: 'gallery.kickerLeft' })}
            </span>
            <span className="text-[#1B1813]/20 text-xs font-mono" aria-hidden="true">·</span>
            <span className="font-meta text-[10px] text-[#5A554A] tracking-[0.2em] uppercase truncate">
              {intl.formatMessage({ id: 'gallery.kickerRight' })}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden lg:flex items-center space-x-2 text-[10px] font-mono text-[#5A554A] tracking-widest pointer-events-none">
              <span>{intl.formatMessage({ id: 'gallery.scrollHint' })}</span>
              <span className="text-[#8C7452]">→</span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevSlide}
                aria-label={intl.formatMessage({ id: 'gallery.prevSlide' })}
                className="w-7 h-7 rounded-full bg-white/85 hover:bg-[#1B1813] text-[#1B1813] hover:text-[#FAF9F6] border border-[#1B1813]/12 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleNextSlide}
                aria-label={intl.formatMessage({ id: 'gallery.nextSlide' })}
                className="w-7 h-7 rounded-full bg-white/85 hover:bg-[#1B1813] text-[#1B1813] hover:text-[#FAF9F6] border border-[#1B1813]/12 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Escenario Horizontal de Imágenes de Gran Formato (ocupa todo el alto útil entre cabecera y dock) */}
        <div className="relative z-10 flex-1 min-h-0 w-full flex items-center overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedCategory}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: 'easeOut' }}
              style={{ x, width: `${currentSlides.length * 100}vw` }}
              className="flex h-full"
            >
              {currentSlides.map((slide, index) => {
                const translatedTitle = intl.formatMessage({
                  id: `gallery.slide.${slide.id}.title`,
                  defaultMessage: slide.title,
                });

                return (
                  <div
                    key={slide.id}
                    className="relative w-screen h-full flex items-center justify-center px-3 md:px-5 lg:px-7 py-1"
                  >
                    <div
                      className={`relative w-full h-full min-h-0 rounded-2xl lg:rounded-3xl overflow-hidden border border-[#1B1813]/10 shadow-[0_24px_60px_-15px_rgba(27,24,19,0.14)] bg-[#EFEBE0] ${
                        slide.frameAspect === 'square' ? 'max-w-[1260px]' : 'max-w-[1760px]'
                      }`}
                    >
                      <AppleCircularLoupeImage
                        src={slide.image}
                        alt={translatedTitle}
                        zoomAlt={intl.formatMessage(
                          { id: 'gallery.zoomAlt' },
                          { title: translatedTitle }
                        )}
                        loupeHint={intl.formatMessage({ id: 'gallery.loupeHint' })}
                        priority={index === activeSlideIndex || index === activeSlideIndex + 1}
                      >
                        {renderSlideCaption(slide)}
                      </AppleCircularLoupeImage>
                    </div>
                  </div>
                );
              })}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Barra de Navegación Arquitectónica Inferior (Fila independiente · Cero Colisión) */}
        <div className="relative z-30 shrink-0 w-full flex justify-center px-4 py-2.5 lg:py-3">
          {renderDock(false)}
        </div>
      </div>
    </section>
  );
};
