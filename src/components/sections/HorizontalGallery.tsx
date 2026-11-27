import React, { useRef, useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence, useScroll, useTransform, useMotionValueEvent } from 'motion/react';
import { useIntl } from 'react-intl';
import { ZoomIn } from 'lucide-react';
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
}

const ALL_SLIDES: GallerySlide[] = [
  // 1. EXTERIORES & FACHADAS
  {
    id: 'ext-frontal',
    categoryId: 'exteriores',
    tag: 'FACHADA PRINCIPAL',
    title: 'El Ávila como Testigo',
    subtitle: 'Implantación al pie del Parque Nacional en Altamira. Ocho residencias concebidas como un solo volumen escultórico que dialoga con la tradición moderna caraqueña.',
    // Demo opción 5: versión panorámica 16:9 en alta (2560 px) ampliada con IA desde el render cuadrado 1080 px
    image: '/imagen/exterior/RC-exterior.frontal-16x9.jpeg',
    dockLabel: 'Frontal',
  },
  {
    id: 'ext-urbana',
    categoryId: 'exteriores',
    tag: 'IMPLANTACIÓN URBANA',
    title: 'Presencia en la 8va Transversal',
    subtitle: 'Relación armónica con el perfil urbano de Altamira. El edificio se retranquea generando un zócalo vegetal que aporta privacidad absoluta a las residencias de cota baja.',
    // Versión panorámica 16:9 (2560 px) ampliada con IA desde el render cuadrado 1080 px
    image: '/imagen/exterior/RC-exterior.frontal-lejos-16x9.jpeg',
    dockLabel: 'Urbana',
  },
  {
    id: 'ext-celosias',
    categoryId: 'exteriores',
    tag: 'HONESTIDAD CONSTRUCTIVA',
    title: 'Materia y Verdad',
    subtitle: 'Concreto visto en obra limpia, celosías de protección solar y perfilería arquitectónica. Materiales nobles que dialogan con el clima y envejecen con carácter.',
    image: '/imagen/exterior/RC.exterior.ventanal-p1op2.jpeg',
    dockLabel: 'Celosías',
  },
  {
    id: 'ext-lateral',
    categoryId: 'exteriores',
    tag: 'VOLUMETRÍA ESCULTÓRICA',
    title: 'Alzado Lateral y Muros Pantalla',
    subtitle: 'Muros ciegos en concreto visto intercalados con aberturas estratégicas. Una arquitectura que resguarda la privacidad entre vecinos y orienta las miradas hacia la naturaleza.',
    image: '/imagen/exterior/RC-exterior.costado.izquierdo.jpeg',
    dockLabel: 'Lateral',
  },
  {
    id: 'ext-acceso',
    categoryId: 'exteriores',
    tag: 'ACCESO & UMBRAL',
    title: 'Pórtico y Entrada Peatonal',
    subtitle: 'El umbral de ingreso está concebido como una transición de serenidad: control de acceso biométrico discreto, pavimento en granito pulido y muro vegetal de bienvenida.',
    image: '/imagen/exterior/RC-exterior.entrada-costado.jpeg',
    dockLabel: 'Acceso',
  },
  {
    id: 'ext-patio',
    categoryId: 'exteriores',
    tag: 'JARDINES & PAISAJISMO',
    title: 'Patio Ajardinado de Planta Baja',
    subtitle: 'Un microclima fresco al pie del Ávila que ofrece el confort de una casa unifamiliar aislada con la total seguridad de un conjunto privado de autor.',
    image: '/imagen/exterior/RC-exterior.PB-patio.jpeg',
    dockLabel: 'Patio',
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
  },
  {
    id: 'pbn-terraza',
    categoryId: 'pb-norte',
    tag: 'EXTERIOR DE AUTOR',
    title: 'El Jardín y la Terraza Norte',
    subtitle: 'Terrazas continuas y jardines privados protegidos del entorno urbano. Un oasis de calma diseñado para la contemplación directa de la cresta verde del Parque Nacional.',
    image: '/imagen/interior/pb-norte/01_PB_Norte_Terraza.jpeg',
    dockLabel: 'Terraza',
  },
  {
    id: 'pbn-cocina',
    categoryId: 'pb-norte',
    tag: 'ALTA COCINA DE AUTOR',
    title: 'Cocina Gourmet & Isla Social',
    subtitle: 'Isla central escultórica en cuarcita exótica con carpintería europea oculta sin tiradores. Equipada con electrodomésticos empotrados de grado profesional e iluminación cenital.',
    image: '/imagen/interior/pb-norte/03_PB_Norte_Cocina.jpeg',
    dockLabel: 'Cocina',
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
  },
  {
    id: 'pbs-terraza',
    categoryId: 'pb-sur',
    tag: 'EXPANSIÓN PRIVADA',
    title: 'Terraza y Deck Perimetral PB Sur',
    subtitle: 'Refugio al aire libre con aleros de concreto que proporcionan sombra permanente y resguardo de la lluvia tropical sin restar luminosidad al interior.',
    image: '/imagen/interior/pb-sur/04_PB_Sur_Terraza.jpeg',
    dockLabel: 'Terraza',
  },
  {
    id: 'pbs-cocina',
    categoryId: 'pb-sur',
    tag: 'ALTA COCINA DE AUTOR',
    title: 'Cocina & Desayunador PB Sur',
    subtitle: 'Concepto abierto que articula elegancia minimalista con funcionalidad gastronómica. Tonos minerales cálidos y conexión directa con el comedor formal y área de servicio.',
    image: '/imagen/interior/pb-sur/06_PB_Sur_Cocina.jpeg',
    dockLabel: 'Cocina',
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
  },
  {
    id: 'ph-doble-altura',
    categoryId: 'penthouse',
    tag: 'VOLADIZOS Y VENTANALES',
    title: 'Doble Altura y Voladizos Perimetrales',
    subtitle: 'Grandes luces estructurales con losas en voladizo continuo. Fachadas completamente acristaladas con atenuación solar y acústica de máxima especificación.',
    image: '/imagen/exterior/RC.exterior.ventanal.jpeg',
    dockLabel: 'Doble Altura',
  },
  {
    id: 'ph-transicion',
    categoryId: 'penthouse',
    tag: 'LUCES Y CELOSÍAS',
    title: 'Transición Vidriada y Luz Cenital',
    subtitle: 'La modulación de celosías regula el asoleamiento de la tarde, creando un juego dinámico de luces y sombras en los salones de doble altura.',
    image: '/imagen/exterior/RC.exterior.sala-ventanal-p1op2.jpeg',
    dockLabel: 'Ventanales',
  },
];

interface AppleCircularLoupeImageProps {
  src: string;
  alt: string;
  zoomAlt: string;
  loupeHint: string;
  priority?: boolean;
  children?: React.ReactNode;
}

const AppleCircularLoupeImage: React.FC<AppleCircularLoupeImageProps> = ({
  src,
  alt,
  zoomAlt,
  loupeHint,
  priority = false,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // La lupa se activa/desactiva con clic (o toque) sobre la imagen
  const [isLoupeActive, setIsLoupeActive] = useState(false);
  const [coords, setCoords] = useState({ x: 0, y: 0 });
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  const LENS_DIAMETER = 190; // Diámetro óptico lupa circular clásica Apple
  const LENS_RADIUS = LENS_DIAMETER / 2;
  const ZOOM_FACTOR = 2;

  const updateCoordinates = (clientX: number, clientY: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const y = Math.max(0, Math.min(clientY - rect.top, rect.height));
    setCoords({ x, y });
  };

  // Al desplazar la galería la imagen se mueve bajo el cursor: se apaga la lupa
  useEffect(() => {
    if (!isLoupeActive) return;
    const deactivate = () => setIsLoupeActive(false);
    window.addEventListener('scroll', deactivate, { passive: true, once: true });
    return () => window.removeEventListener('scroll', deactivate);
  }, [isLoupeActive]);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    setDimensions({ width: rect.width, height: rect.height });
    updateCoordinates(e.clientX, e.clientY);
    setIsLoupeActive((active) => !active);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isLoupeActive) updateCoordinates(e.clientX, e.clientY);
  };

  const handleMouseLeave = () => {
    setIsLoupeActive(false);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isLoupeActive || e.touches.length === 0) return;
    const touch = e.touches[0];
    updateCoordinates(touch.clientX, touch.clientY);
  };

  return (
    <div
      ref={containerRef}
      onClick={handleClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onTouchMove={handleTouchMove}
      className={`relative w-full h-full bg-[#1B1813] group select-none overflow-hidden ${
        isLoupeActive ? 'cursor-zoom-out' : 'cursor-zoom-in'
      }`}
    >
      {/* Fondo difuminado de la misma foto: rellena los bordes cuando la imagen no es panorámica */}
      <OptimizedPicture
        src={src}
        alt=""
        priority={priority}
        rootMargin="300px 700px"
        wrapperClassName="absolute inset-0"
        className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-2xl brightness-[0.85] saturate-[1.1]"
      />

      {/* Imagen Arquitectónica HD completa, sin recortes (IntersectionObserver + AVIF/WebP + Prefetch Horizontal) */}
      <OptimizedPicture
        src={src}
        alt={alt}
        priority={priority}
        rootMargin="300px 700px"
        wrapperClassName="relative w-full h-full"
        className="absolute inset-0 w-full h-full object-contain object-center contrast-[1.03] saturate-[1.05] brightness-[1.02]"
      />

      {/* Sutil halo interior para acabado editorial */}
      <div className="absolute inset-0 shadow-[inset_0_0_0_1px_rgba(27,24,19,0.06)] pointer-events-none" />

      {children}

      {/* Lupa Circular Clásica Estilo Apple */}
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
        {/* Renderizado Aumentado a 2x montado bajo demanda al activar la lupa */}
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
              objectFit: 'contain',
            }}
          />
        )}

        {/* Reflejo Especular Diagonal (Bisel Óptico Apple) */}
        <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-transparent via-white/[0.1] to-white/[0.3] pointer-events-none" />

        {/* Anillo Perimetral Biselado Oro Cálido */}
        <div className="absolute inset-0 rounded-full border border-[#8C7452]/40 pointer-events-none" />

        {/* Retícula de Precisión con Micro-Punto Central */}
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

      {/* Pista de la lupa: icono en cristal que despliega su etiqueta al pasar sobre la imagen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-4 right-4 sm:top-5 sm:right-5 z-20 flex items-center h-10 pl-2.5 pr-2.5 group-hover:pr-4 rounded-full bg-[#1B1813]/45 backdrop-blur-xl border border-white/25 text-[#FAF9F6] shadow-[0_10px_28px_rgba(27,24,19,0.28),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all duration-300 ease-out"
        style={{ opacity: isLoupeActive ? 0 : 1 }}
      >
        <span className="flex items-center justify-center w-5 h-5 text-[#E6D3AE]">
          <ZoomIn className="w-[18px] h-[18px]" strokeWidth={1.6} />
        </span>
        <span className="max-w-0 group-hover:max-w-[180px] group-hover:ml-2 overflow-hidden whitespace-nowrap font-meta text-[10px] transition-all duration-300 ease-out">
          {loupeHint}
        </span>
      </div>
    </div>
  );
};


export const HorizontalGallery = () => {
  const intl = useIntl();
  const targetRef = useRef<HTMLDivElement>(null);
  const [selectedCategory, setSelectedCategory] = useState<GalleryCategoryId>('exteriores');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);

  // Filtrado reactivo de diapositivas según categoría activa
  const currentSlides = useMemo(() => {
    return ALL_SLIDES.filter((slide) => slide.categoryId === selectedCategory);
  }, [selectedCategory]);

  const { scrollYProgress } = useScroll({
    target: targetRef,
  });

  // Transformación horizontal ligada al número de diapositivas de la categoría activa
  const maxTranslatePercent = useMemo(() => {
    if (currentSlides.length <= 1) return '0%';
    return `-${((currentSlides.length - 1) / currentSlides.length) * 100}%`;
  }, [currentSlides.length]);

  const x = useTransform(scrollYProgress, [0, 1], ['0%', maxTranslatePercent]);

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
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
    if (targetRef.current) {
      const rect = targetRef.current.getBoundingClientRect();
      const sectionTop = rect.top + window.pageYOffset;
      window.scrollTo({ top: sectionTop, behavior: 'smooth' });
    }
  };

  const scrollToSlide = (index: number) => {
    if (!targetRef.current) return;
    const total = currentSlides.length;
    if (total <= 1) return;
    const rect = targetRef.current.getBoundingClientRect();
    const sectionTop = rect.top + window.pageYOffset;
    const sectionHeight = targetRef.current.offsetHeight - window.innerHeight;
    const targetY = sectionTop + (index / (total - 1)) * sectionHeight;
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  };

  return (
    <section
      ref={targetRef}
      id="galeria"
      className="relative h-[450vh] bg-[#FAF9F6] border-t border-[#1B1813]/10"
    >
      <div className="sticky top-0 flex h-screen items-center overflow-hidden">
        {/* Resplandor ambiental marfil cálido */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(140,116,82,0.06)_0%,transparent_60%)] pointer-events-none" />

        {/* Identificador Superior Izquierdo Minimalista */}
        <div className="absolute top-6 left-6 sm:left-12 z-20 hidden md:flex items-center space-x-3 pointer-events-none">
          <div className="w-2 h-2 rounded-full bg-[#8C7452] shadow-[0_0_8px_rgba(140,116,82,0.35)]" />
          <span className="font-mono text-[10px] sm:text-[10px] text-[#75603F] tracking-[0.25em] uppercase font-semibold">
            {intl.formatMessage({ id: 'gallery.kickerLeft' })}
          </span>
          <span className="text-[#1B1813]/20 text-xs font-mono">·</span>
          <span className="font-meta text-[10px] sm:text-[10px] text-[#5A554A] tracking-[0.2em] uppercase">
            {intl.formatMessage({ id: 'gallery.kickerRight' })}
          </span>
        </div>

        {/* Indicador de Desplazamiento Superior Derecho */}
        <div className="absolute top-6 right-6 sm:right-12 z-20 hidden md:flex items-center space-x-2 text-[10px] font-mono text-[#5A554A] tracking-widest pointer-events-none">
          <span className="hidden lg:inline">{intl.formatMessage({ id: 'gallery.scrollHint' })}</span>
          <span className="text-[#8C7452]">→</span>
        </div>

        {/* Barra Láser de Progreso Superior */}
        <motion.div
          style={{ scaleX: scrollYProgress }}
          className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#8C7452] via-[#C9A86A] to-[#8C7452] origin-left z-30"
        />

        {/* Carrusel Horizontal de Perspectivas Filtradas */}
        <AnimatePresence mode="wait">
          <motion.div
            key={selectedCategory}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            style={{ x, width: `${currentSlides.length * 100}vw` }}
            className="flex"
          >
            {currentSlides.map((slide, index) => {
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
                <div
                  key={slide.id}
                  className="relative w-screen h-screen flex items-center justify-center px-3 sm:px-6 md:px-10 pt-14 pb-28 sm:pb-32"
                >
                  <div className="relative w-full max-w-[1600px] h-[62vh] sm:h-[70vh] md:h-[74vh] rounded-3xl overflow-hidden border border-[#1B1813]/10 shadow-[0_24px_60px_-15px_rgba(27,24,19,0.14)] bg-[#EFEBE0]">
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
                      {/* Velo inferior suave: da legibilidad al texto sin tapar la foto */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 z-10 bg-gradient-to-t from-[#1B1813]/70 via-[#1B1813]/25 to-transparent" />

                      {/* Contenido Editorial transparente sobre la imagen */}
                      <div className="pointer-events-none absolute left-4 right-4 sm:right-auto bottom-4 sm:left-8 sm:bottom-8 z-20 max-w-xl flex flex-col space-y-2 sm:space-y-2.5 [text-shadow:0_1px_12px_rgba(27,24,19,0.45)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-white/10 border border-white/30 text-[10px] font-mono tracking-[0.2em] text-[#E6D3AE] uppercase font-semibold">
                            {translatedBadge}
                          </span>
                          <span className="text-white/40 text-xs font-mono" aria-hidden="true">·</span>
                          <span className="text-[10px] font-mono tracking-widest text-white/80 uppercase font-medium">
                            {translatedTag}
                          </span>
                        </div>

                        <h2 className="font-display text-xl sm:text-3xl md:text-[2.1rem] text-[#FAF9F6] leading-[1.1] tracking-tight">
                          {translatedTitle}
                        </h2>

                        <p className="font-serif text-xs sm:text-sm text-[#FAF9F6]/85 leading-relaxed font-light">
                          {translatedSubtitle}
                        </p>
                      </div>
                    </AppleCircularLoupeImage>
                  </div>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>

        {/* Barra / Navbar Flotante Inferior Unificada de Doble Nivel (Auténtico Apple Vision / Liquid Glass) */}
        <div className="absolute bottom-4 sm:bottom-6 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 sm:gap-2 p-1.5 sm:p-2.5 rounded-2xl sm:rounded-3xl bg-white/55 backdrop-blur-3xl border border-white/80 shadow-[0_20px_50px_rgba(27,24,19,0.12),0_4px_12px_rgba(0,0,0,0.04),inset_0_1px_1.5px_rgba(255,255,255,0.9),inset_0_-1px_1px_rgba(0,0,0,0.03)] ring-1 ring-black/[0.04] max-w-[96vw]">
          {/* Nivel Superior: Selector de Categorías Principales */}
          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 max-w-full">
            {CATEGORIES.map((cat) => {
              const isCatActive = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  onClick={() => handleSelectCategory(cat.id)}
                  className={`px-3 sm:px-4 py-1 sm:py-1.5 min-h-[34px] sm:min-h-0 rounded-full text-[11px] sm:text-[10px] font-mono tracking-wider transition-all duration-200 uppercase whitespace-nowrap flex items-center space-x-1.5 cursor-pointer ${
                    isCatActive
                      ? 'bg-[#1B1813]/90 text-[#FAF9F6] shadow-[0_2px_8px_rgba(27,24,19,0.2),inset_0_1px_0.5px_rgba(255,255,255,0.25)] border border-white/20 backdrop-blur-md font-semibold'
                      : 'text-[#5A554A] hover:text-[#1B1813] hover:bg-white/60 hover:shadow-[0_2px_6px_rgba(0,0,0,0.04),inset_0_1px_1px_rgba(255,255,255,0.8)] border border-transparent hover:border-white/50'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isCatActive ? 'bg-[#C9A86A] shadow-[0_0_6px_#C9A86A]' : 'bg-[#1B1813]/25'
                    }`}
                  />
                  <span>
                    {intl.formatMessage({
                      id: `gallery.cat.${cat.id}.label`,
                      defaultMessage: cat.label,
                    })}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Línea Divisoria de Cristal Especular */}
          <div className="w-[92%] h-[1px] bg-gradient-to-r from-transparent via-[#1B1813]/10 to-transparent shadow-[0_1px_0_rgba(255,255,255,0.8)]" />

          {/* Nivel Inferior: Perspectivas de la Categoría Activa */}
          <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 max-w-full">
            {currentSlides.map((slide, idx) => {
              const isActive = activeSlideIndex === idx;
              return (
                <button
                  key={slide.id}
                  onClick={() => scrollToSlide(idx)}
                  className={`px-2.5 sm:px-3.5 py-1 min-h-[34px] sm:min-h-0 rounded-full text-[11px] sm:text-[10px] font-mono tracking-wider transition-all duration-200 uppercase whitespace-nowrap flex items-center space-x-1.5 cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#8C7452] to-[#A08255] text-white shadow-[0_2px_8px_rgba(140,116,82,0.35),inset_0_1px_0.5px_rgba(255,255,255,0.3)] border border-white/30 font-medium'
                      : 'text-[#5A554A] hover:text-[#1B1813] hover:bg-white/60 hover:shadow-[0_2px_6px_rgba(0,0,0,0.04),inset_0_1px_1px_rgba(255,255,255,0.8)] border border-transparent hover:border-white/50'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      isActive ? 'bg-white shadow-[0_0_4px_#ffffff]' : 'bg-[#1B1813]/25'
                    }`}
                  />
                  <span>
                    {intl.formatMessage({
                      id: `gallery.slide.${slide.id}.dock`,
                      defaultMessage: slide.dockLabel,
                    })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
