import { getMediaAssetUrl } from '../config/mediaConfig';

export type GalleryCategory = 'todos' | 'exterior' | 'pb-norte' | 'pb-sur' | 'penthouse';
export type GalleryFloorId = 'pb' | 'p2-p3' | 'penthouse' | 'exteriores';
export type GalleryOrientationId = 'norte' | 'sur' | 'general';

export interface GallerySpec {
  label: string;
  value: string;
}

export interface GalleryItem {
  id: string;
  category: GalleryCategory;
  categoryLabel: string;
  title: string;
  subtitle: string;
  image?: string;
  videoSrc?: string;
  videoPoster?: string;
  isVideo?: boolean;
  cota: string;
  orientation: string;
  material: string;
  superficie?: string;
  specs: GallerySpec[];
}

export interface GalleryFloorConfig {
  id: GalleryFloorId;
  hasOrientation: boolean;
  defaultLabel: string;
  defaultSubLabel: string;
}

export interface GalleryResidenceWingMeta {
  floorId: GalleryFloorId;
  orientation: GalleryOrientationId;
  unitId?: string;
  defaultName: string;
  defaultLevel: string;
  defaultOrientationLabel: string;
  totalArea?: string;
  interiorArea?: string;
  terraceArea?: string;
  gardenArea?: string;
  rooms?: string;
  defaultSummary: string;
  defaultHighlights: string[];
}

export interface GallerySlide {
  id: string;
  floorId: GalleryFloorId;
  orientation: GalleryOrientationId;
  tag: string;
  title: string;
  subtitle: string;
  image: string;
  dockLabel: string;
  cota: string;
  material: string;
  frameAspect?: 'square' | 'wide';
}

export const GALLERY_FLOORS: GalleryFloorConfig[] = [
  {
    id: 'pb',
    hasOrientation: true,
    defaultLabel: 'Planta Baja',
    defaultSubLabel: 'PB + P1 Dúplex',
  },
  {
    id: 'p2-p3',
    hasOrientation: true,
    defaultLabel: 'Pisos 2 y 3',
    defaultSubLabel: 'Plantas Tipo',
  },
  {
    id: 'penthouse',
    hasOrientation: true,
    defaultLabel: 'Penthouse',
    defaultSubLabel: 'Nivel Superior',
  },
  {
    id: 'exteriores',
    hasOrientation: false,
    defaultLabel: 'Exteriores',
    defaultSubLabel: 'Fachadas & Entorno',
  },
];

export const GALLERY_WING_META: Record<string, GalleryResidenceWingMeta> = {
  'pb:norte': {
    floorId: 'pb',
    orientation: 'norte',
    unitId: 'jardin-norte',
    defaultName: 'Jardín Norte',
    defaultLevel: 'Planta Baja Dúplex · PB + P1',
    defaultOrientationLabel: 'Norte · Frente a El Ávila',
    totalArea: '1.030,45 m²',
    interiorArea: '558,81 m²',
    terraceArea: '120,75 m²',
    gardenArea: '350,89 m²',
    rooms: '4 suites',
    defaultSummary: 'Dúplex de planta baja con el jardín privado mayor del edificio, piscina integrada y gazebo monolítico orientado hacia El Ávila.',
    defaultHighlights: [
      'Salón social a doble altura con mezzanine acristalado',
      'Jardín privado continuo de 350,89 m² con piscina y gazebo',
      'Ascensor privado directo y 5 puestos de estacionamiento',
    ],
  },
  'pb:sur': {
    floorId: 'pb',
    orientation: 'sur',
    unitId: 'jardin-sur',
    defaultName: 'Jardín Sur',
    defaultLevel: 'Planta Baja Dúplex · PB + P1',
    defaultOrientationLabel: 'Sur · Valle de Caracas',
    totalArea: '931,00 m²',
    interiorArea: '540,10 m²',
    terraceArea: '110,50 m²',
    gardenArea: '280,40 m²',
    rooms: '4 suites',
    defaultSummary: 'Residencia dúplex orientada al sur con salón a doble altura, terraza techada en madera, piscina privada y pabellón exterior.',
    defaultHighlights: [
      'Terraza techada de 110,50 m² y jardín privado de 280,40 m²',
      'Piscina privada rodeada de piedra natural y pabellón de parrillera',
      '4 habitaciones en suite en planta alta con baño en travertino y nogal',
    ],
  },
  'p2-p3:norte': {
    floorId: 'p2-p3',
    orientation: 'norte',
    unitId: 'residencia-02-norte',
    defaultName: 'Residencias 02 y 03 Norte',
    defaultLevel: 'Pisos 2 y 3 · Planta Única',
    defaultOrientationLabel: 'Norte · Frente a El Ávila',
    totalArea: '415,45 m²',
    interiorArea: '323,44 m²',
    terraceArea: '92,01 m²',
    rooms: '3 suites',
    defaultSummary: 'Plantas tipo de un solo nivel con 24 metros lineales de fachada acristalada y terraza panorámica corrida frente al Parque Nacional El Ávila.',
    defaultHighlights: [
      'Fachada frontal de 24 metros con ventanales de piso a techo',
      'Terraza panorámica continua de 92,01 m² hacia la montaña',
      'Ascensor privado directo, 3 habitaciones en suite y 4 puestos',
    ],
  },
  'p2-p3:sur': {
    floorId: 'p2-p3',
    orientation: 'sur',
    unitId: 'residencia-02-sur',
    defaultName: 'Residencias 02 y 03 Sur',
    defaultLevel: 'Pisos 2 y 3 · Planta Única',
    defaultOrientationLabel: 'Sur · Altamira y El Valle',
    totalArea: '415,80 m²',
    interiorArea: '323,79 m²',
    terraceArea: '92,01 m²',
    rooms: '3 suites',
    defaultSummary: 'Plantas tipo orientadas al sur con área social integrada de más de 110 m², ventilación cruzada y vista despejada a las copas arboladas de Altamira.',
    defaultHighlights: [
      'Salón y comedor integrados con iluminación natural constante',
      'Terraza panorámica sur de 92,01 m² protegida por celosías',
      'Suite principal con doble vestier, 2 suites auxiliares y estar familiar',
    ],
  },
  'penthouse:norte': {
    floorId: 'penthouse',
    orientation: 'norte',
    unitId: 'mirador-norte',
    defaultName: 'Mirador Norte',
    defaultLevel: 'Penthouse Dúplex · Nivel Superior',
    defaultOrientationLabel: 'Norte · Panorámica 180° El Ávila',
    totalArea: '590,70 m²',
    interiorArea: '410,20 m²',
    terraceArea: '180,50 m²',
    rooms: '3 suites',
    defaultSummary: 'Penthouse dúplex en coronación con salón de recepción a doble altura, columnas cilíndricas en concreto visto y terraza panorámica de 180,50 m².',
    defaultHighlights: [
      'Salón a doble altura con vista directa a la ladera de El Ávila',
      'Terraza-mirador en curva de 180,50 m² con iluminación lineal',
      'Ascensor privado en ambos niveles y 5 puestos de estacionamiento',
    ],
  },
  'penthouse:sur': {
    floorId: 'penthouse',
    orientation: 'sur',
    unitId: 'mirador-sur',
    defaultName: 'Mirador Sur',
    defaultLevel: 'Penthouse Dúplex · Nivel Superior',
    defaultOrientationLabel: 'Sur · Panorámica Valle de Caracas',
    totalArea: '585,50 m²',
    interiorArea: '410,20 m²',
    terraceArea: '175,30 m²',
    rooms: '3 suites',
    defaultSummary: 'Penthouse dúplex de doble altura orientado al sur con terraza perimetral de 175,30 m² y perspectivas abiertas sobre el valle metropolitano.',
    defaultHighlights: [
      'Gran salón a doble altura vinculado directamente a la terraza sur',
      'Terraza panorámica de 175,30 m² diseñada para recepciones privadas',
      'Suite principal de gran formato, 2 suites adicionales y 5 puestos',
    ],
  },
  'exteriores:general': {
    floorId: 'exteriores',
    orientation: 'general',
    defaultName: 'Arquitectura & Fachadas',
    defaultLevel: '8va Transversal · Altamira, Caracas',
    defaultOrientationLabel: 'Volumetría Exterior y Entorno',
    totalArea: '8 Residencias',
    interiorArea: '4 Niveles + PH',
    defaultSummary: 'Un solo volumen escultórico en concreto visto en obra limpia, celosías verticales de control solar y zócalos vegetales al pie de El Ávila.',
    defaultHighlights: [
      'Concreto armado en obra limpia con encofrado de precisión',
      'Celosías verticales y balcones curvos continuos en voladizo',
      'Pórtico de acceso peatonal y vehicular con privacidad perimetral',
    ],
  },
};

export const GALLERY_SLIDES: GallerySlide[] = [
  // ── 1. PLANTA BAJA · NORTE (5 renders finales) ─────────────────────────────
  {
    id: 'pbn-salon',
    floorId: 'pb',
    orientation: 'norte',
    tag: 'PB NORTE · DOBLE ALTURA',
    title: 'Salón Principal Doble Altura PB Norte',
    subtitle: 'Doble altura en concreto visto con columnas cilíndricas, palco de mezzanine acristalado, estudio integrado en nogal y ventanales de piso a techo abiertos hacia el jardín norte.',
    image: '/assets/aistudio/PB_Sala_Apto_Norte_d1933330.jpg',
    dockLabel: 'Salón',
    cota: '+921,00 m s.n.m.',
    material: 'Concreto visto · Mármol claro · Nogal',
    frameAspect: 'wide',
  },
  {
    id: 'pbn-terraza',
    floorId: 'pb',
    orientation: 'norte',
    tag: 'EXTERIOR DE AUTOR · PB NORTE',
    title: 'Terraza Techada y Jardín PB Norte',
    subtitle: 'Terraza de 120,75 m² bajo un voladizo curvo revestido en madera, columnas cilíndricas de concreto y esquina acristalada a doble altura en continuidad con el comedor y la grama.',
    image: '/assets/aistudio/PB_Norte_Terraza_4b03d1f3.jpeg',
    dockLabel: 'Terraza',
    cota: '+921,00 m s.n.m.',
    material: 'Cielo raso en madera · Piedra natural',
    frameAspect: 'wide',
  },
  {
    id: 'pbn-gazebo',
    floorId: 'pb',
    orientation: 'norte',
    tag: 'JARDÍN & GAZEBO · EL ÁVILA',
    title: 'Piscina Privada y Gazebo PB Norte',
    subtitle: 'Jardín privado de 350,89 m² con piscina revestida en piedra natural y gazebo monolítico de concreto con parrillera y comedor exterior al pie de la ladera de El Ávila.',
    image: '/assets/aistudio/PB_NORTE_GAZEBO_0b0e0f3b.jpg',
    dockLabel: 'Gazebo',
    cota: '+921,00 m s.n.m.',
    material: 'Concreto obra limpia · Piedra natural',
    frameAspect: 'wide',
  },
  {
    id: 'pbn-cocina',
    floorId: 'pb',
    orientation: 'norte',
    tag: 'COCINA & ESTAR DIARIO',
    title: 'Cocina Gourmet y Estar PB Norte',
    subtitle: 'Isla monolítica en mármol claro con campana suspendida, carpintería integral en nogal y tonos hueso, desayunador circular y estar diario bañado en luz natural tamizada.',
    image: '/assets/aistudio/PB_Norte_Cocina.jpg_0916b555.jpg',
    dockLabel: 'Cocina',
    cota: '+921,00 m s.n.m.',
    material: 'Mármol veteado · Nogal · Laca mate',
    frameAspect: 'wide',
  },
  {
    id: 'pbn-masterbed',
    floorId: 'pb',
    orientation: 'norte',
    tag: 'SUITE PRINCIPAL · PB NORTE',
    title: 'Habitación Principal PB Norte',
    subtitle: 'Respaldo arquitectónico en nogal acanalado con iluminación lineal empotrada, pavimento en mármol claro y ventanal con celosías verticales pivotantes hacia el follaje tropical.',
    image: '/assets/aistudio/PB_Norte_Masterbed.jpg_aac43608.jpg',
    dockLabel: 'Suite',
    cota: '+924,80 m s.n.m.',
    material: 'Nogal acanalado · Mármol claro',
    frameAspect: 'wide',
  },

  // ── 2. PLANTA BAJA · SUR (6 renders: 5 finales + cocina) ───────────────────
  {
    id: 'pbs-salon',
    floorId: 'pb',
    orientation: 'sur',
    tag: 'PB SUR · DOBLE ALTURA',
    title: 'Salón Principal Doble Altura PB Sur',
    subtitle: 'Estar y comedor a doble altura con columnas cilíndricas en concreto visto, baranda curva acristalada sobre la escalera escultórica y apertura franca hacia el jardín.',
    image: '/assets/aistudio/PB_Sur_Salon_0ae0ae40.jpeg',
    dockLabel: 'Salón',
    cota: '+921,00 m s.n.m.',
    material: 'Mármol veteado · Concreto visto',
    frameAspect: 'wide',
  },
  {
    id: 'pbs-terraza',
    floorId: 'pb',
    orientation: 'sur',
    tag: 'EXPANSIÓN PRIVADA · PB SUR',
    title: 'Terraza Techada y Jardín PB Sur',
    subtitle: 'Terraza a doble altura con cielo raso en madera, columnas cilíndricas de concreto y celosías verticales en tono terracota en transición directa con el jardín privado.',
    image: '/assets/aistudio/PB_Sur_Terraza_2143b155.jpg',
    dockLabel: 'Terraza',
    cota: '+921,00 m s.n.m.',
    material: 'Madera · Concreto · Celosías terracota',
    frameAspect: 'wide',
  },
  {
    id: 'pbs-terraza-2',
    floorId: 'pb',
    orientation: 'sur',
    tag: 'TERRAZA EXTERIOR · PB SUR',
    title: 'Comedor Exterior y Galería PB Sur',
    subtitle: 'Galería cubierta con comedor al aire libre, voladizo curvo revestido en madera, celosías verticales rítmicas y perspectiva continua hacia el jardín y la piscina.',
    image: '/assets/aistudio/PB_Sur_Terraza_2_ff54df85.jpg',
    dockLabel: 'Comedor Ext.',
    cota: '+921,00 m s.n.m.',
    material: 'Piedra natural · Madera · Concreto',
    frameAspect: 'wide',
  },
  {
    id: 'pbs-piscina',
    floorId: 'pb',
    orientation: 'sur',
    tag: 'JARDÍN & LÁMINA DE AGUA',
    title: 'Piscina Privada y Pabellón PB Sur',
    subtitle: 'Piscina privada rodeada de grama y piedra natural junto al pabellón techado de parrillera y estar exterior, bajo las terrazas curvas ajardinadas y la silueta de El Ávila.',
    image: '/assets/aistudio/PB_Sur_Piscina_49950e80.jpg',
    dockLabel: 'Piscina',
    cota: '+921,00 m s.n.m.',
    material: 'Piedra natural · Gramado · Concreto',
    frameAspect: 'wide',
  },
  {
    id: 'pbs-cocina',
    floorId: 'pb',
    orientation: 'sur',
    tag: 'ALTA COCINA DE AUTOR',
    title: 'Cocina & Desayunador PB Sur',
    subtitle: 'Concepto abierto que articula elegancia minimalista con funcionalidad gastronómica. Tonos minerales cálidos y conexión directa con el comedor formal y área de servicio.',
    image: '/imagen/interior/pb-sur/06_PB_Sur_Cocina.jpeg',
    dockLabel: 'Cocina',
    cota: '+921,00 m s.n.m.',
    material: 'Piedra sinterizada · Roble ahumado',
    frameAspect: 'wide',
  },
  {
    id: 'pbs-bano',
    floorId: 'pb',
    orientation: 'sur',
    tag: 'SUITE PRINCIPAL · PB & PH',
    title: 'Baño Principal en Piedra y Nogal',
    subtitle: 'Revestimiento integral en travertino natural y mármol claro, mueble suspendido en nogal con doble lavamanos, espejo retroiluminado y vestier a toda altura.',
    image: '/assets/aistudio/PB_Sur_Ba_o_PB_PH_f62cf60c.jpg',
    dockLabel: 'Baño',
    cota: 'Nivel privado · PB & PH',
    material: 'Travertino natural · Mármol · Nogal',
    frameAspect: 'square',
  },

  // ── 3. PISOS 2 Y 3 · NORTE (2 renders oficiales planta tipo) ───────────────
  {
    id: 'p23n-terraza-salon',
    floorId: 'p2-p3',
    orientation: 'norte',
    tag: 'PISOS 2 Y 3 NORTE · TERRAZA & SALÓN',
    title: 'Terraza Panorámica y Salón · Pisos 2 y 3 Norte',
    subtitle: 'Terraza corrida de 92,01 m² con cielo raso en madera, columnas cilíndricas en concreto visto, estar y comedor exterior integrados mediante ventanales de piso a techo al salón y estudio.',
    image: '/imagen/exterior/RC.exterior.sala-ventanal-p1op2.jpeg',
    dockLabel: 'Terraza & Salón',
    cota: '+926,80 m s.n.m.',
    material: 'Cielo raso en madera · Granito · Concreto visto',
    frameAspect: 'wide',
  },
  {
    id: 'p23n-terraza-suite',
    floorId: 'p2-p3',
    orientation: 'norte',
    tag: 'PISOS 2 Y 3 NORTE · ESTAR & SUITE',
    title: 'Estar Familiar y Suite Principal · Pisos 2 y 3 Norte',
    subtitle: 'Extensión frontal acristalada de 24 metros hacia El Ávila con jardineras tropicales perimetrales, comedor exterior y relación directa con el estar familiar y la habitación principal.',
    image: '/imagen/exterior/RC.exterior.ventanal-p1op2.jpeg',
    dockLabel: 'Estar & Suite',
    cota: '+926,80 m s.n.m.',
    material: 'Madera · Vidrio DVH · Jardineras perimetrales',
    frameAspect: 'wide',
  },

  // ── 4. PISOS 2 Y 3 · SUR (2 renders oficiales planta tipo) ─────────────────
  {
    id: 'p23s-terraza-salon',
    floorId: 'p2-p3',
    orientation: 'sur',
    tag: 'PISOS 2 Y 3 SUR · TERRAZA & SALÓN',
    title: 'Terraza Panorámica y Salón · Pisos 2 y 3 Sur',
    subtitle: 'Planta tipo orientada al sur con terraza techada de 92,01 m² en cielo raso de madera, jardineras perimetrales y salones diáfanos abiertos a las copas arboladas de Altamira.',
    image: '/imagen/exterior/RC.exterior.sala-ventanal-p1op2.jpeg',
    dockLabel: 'Terraza & Salón',
    cota: '+926,80 m s.n.m.',
    material: 'Cielo raso en madera · Granito · Concreto visto',
    frameAspect: 'wide',
  },
  {
    id: 'p23s-terraza-suite',
    floorId: 'p2-p3',
    orientation: 'sur',
    tag: 'PISOS 2 Y 3 SUR · ESTAR & SUITE',
    title: 'Estar Familiar y Suite Principal · Pisos 2 y 3 Sur',
    subtitle: 'Vista de la terraza panorámica sur integrando comedor exterior, sala familiar con paneles acanalados de madera y suite principal con iluminación natural constante.',
    image: '/imagen/exterior/RC.exterior.ventanal-p1op2.jpeg',
    dockLabel: 'Estar & Suite',
    cota: '+926,80 m s.n.m.',
    material: 'Madera · Vidrio DVH · Jardineras perimetrales',
    frameAspect: 'wide',
  },

  // ── 5. PENTHOUSE · NORTE (4 renders) ───────────────────────────────────────
  {
    id: 'ph-norte-salon',
    floorId: 'penthouse',
    orientation: 'norte',
    tag: 'PH NORTE · DOBLE ALTURA',
    title: 'Salón Principal PH Norte',
    subtitle: 'Doble altura en concreto visto con columnas cilíndricas, celosías verticales en tono bronce y ventanales de piso a techo abiertos directamente hacia El Ávila.',
    image: '/assets/aistudio/PH_Norte_Salonia_8210017d.jpg',
    dockLabel: 'Salón PH',
    cota: '+933,20 m s.n.m.',
    material: 'Concreto visto · Mármol claro · Bronce',
    frameAspect: 'wide',
  },
  {
    id: 'ph-norte-terraza',
    floorId: 'penthouse',
    orientation: 'norte',
    tag: 'PH NORTE · TERRAZA',
    title: 'Terraza Panorámica PH Norte',
    subtitle: 'Terraza techada a doble altura con iluminación lineal empotrada, comedor y estar exterior rodeado de vegetación tropical y conexión franca con el salón.',
    image: '/assets/aistudio/PH_Norte_Terraza_5b529a9e.jpg',
    dockLabel: 'Terraza PH',
    cota: '+933,20 m s.n.m.',
    material: 'Concreto visto · Piedra natural',
    frameAspect: 'square',
  },
  {
    id: 'ph-norte-bano',
    floorId: 'penthouse',
    orientation: 'norte',
    tag: 'ACABADO SUITE PRINCIPAL · PB & PH',
    title: 'Baño Principal en Travertino y Nogal',
    subtitle: 'Especificación de baño principal compartida entre las suites de Planta Baja y Penthouse: travertino de gran formato, doble lavamanos en nogal y espejo retroiluminado.',
    image: '/assets/aistudio/PB_Sur_Ba_o_PB_PH_f62cf60c.jpg',
    dockLabel: 'Baño PH',
    cota: '+936,80 m s.n.m.',
    material: 'Travertino natural · Mármol · Nogal',
    frameAspect: 'square',
  },
  {
    id: 'ph-cima',
    floorId: 'penthouse',
    orientation: 'norte',
    tag: 'MIRADOR SUPERIOR',
    title: 'La Cima Panorámica',
    subtitle: 'Perspectivas de 180° sobre el valle de Caracas y la cresta verde del Ávila, con terrazas perimetrales en voladizo y privacidad absoluta.',
    image: '/imagen/exterior/RC-exterior.ventanal-PH.jpeg',
    dockLabel: 'Mirador',
    cota: '+933,20 m s.n.m.',
    material: 'Vidrio laminado · Concreto en voladizo',
    frameAspect: 'square',
  },

  // ── 4. EXTERIORES & FACHADAS (8 vistas oficiales) ──────────────────────────
  {
    id: 'ext-frontal',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'FACHADA PRINCIPAL',
    title: 'El Ávila como Testigo',
    subtitle: 'Implantación al pie del Parque Nacional en Altamira. Ocho residencias concebidas como un solo volumen escultórico que dialoga con la tradición moderna caraqueña.',
    image: '/imagen/exterior/RC-exterior.frontal.jpeg',
    dockLabel: 'Frontal',
    cota: '+920,00 m s.n.m.',
    material: 'Concreto en obra limpia · Celosías',
    frameAspect: 'square',
  },
  {
    id: 'ext-urbana',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'IMPLANTACIÓN URBANA',
    title: 'Presencia en la 8va Transversal',
    subtitle: 'Relación armónica con el perfil urbano de Altamira. El edificio se retranquea generando un zócalo vegetal que aporta privacidad absoluta a las residencias de cota baja.',
    image: '/imagen/exterior/RC-exterior.frontal-lejos.jpeg',
    dockLabel: 'Urbana',
    cota: '+920,00 m s.n.m.',
    material: 'Concreto visto · Zócalo vegetal',
    frameAspect: 'square',
  },
  {
    id: 'ext-celosias',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'HONESTIDAD CONSTRUCTIVA',
    title: 'Materia y Verdad',
    subtitle: 'Concreto visto en obra limpia, celosías de protección solar y perfilería arquitectónica. Materiales nobles que dialogan con el clima y envejecen con carácter.',
    image: '/imagen/exterior/RC.exterior.ventanal-p1op2.jpeg',
    dockLabel: 'Celosías',
    cota: '+926,80 m s.n.m.',
    material: 'Concreto vaciado · Perfilería bronce',
    frameAspect: 'wide',
  },
  {
    id: 'ext-ventanal-sala',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'NIVELES INTERMEDIOS · FACHADA',
    title: 'Ventanal de Salón y Terrazas',
    subtitle: 'Relación entre la piel acristalada continua, los aleros curvos en voladizo y el tamiz vegetal que regula la luz en los salones intermedios.',
    image: '/imagen/exterior/RC.exterior.sala-ventanal-p1op2.jpeg',
    dockLabel: 'Ventanal',
    cota: '+926,80 m s.n.m.',
    material: 'Vidrio DVH · Concreto armado',
    frameAspect: 'wide',
  },
  {
    id: 'ext-ventanal-detalle',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'ENVOLVENTE & CARPINTERÍA',
    title: 'Detalle de Envolvente Acristalada',
    subtitle: 'Encuentro preciso entre losas de concreto, perfilería mínima anodizada y protección solar vertical calibrada para el asoleamiento de Caracas.',
    image: '/imagen/exterior/RC.exterior.ventanal.jpeg',
    dockLabel: 'Detalle',
    cota: '+926,80 m s.n.m.',
    material: 'Perfilería anodizada · Concreto visto',
    frameAspect: 'wide',
  },
  {
    id: 'ext-lateral',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'VOLUMETRÍA ESCULTÓRICA',
    title: 'Alzado Lateral y Muros Pantalla',
    subtitle: 'Muros ciegos en concreto visto intercalados con aberturas estratégicas. Una arquitectura que resguarda la privacidad entre vecinos y orienta las miradas hacia la naturaleza.',
    image: '/imagen/exterior/RC-exterior.costado.izquierdo.jpeg',
    dockLabel: 'Lateral',
    cota: '+924,50 m s.n.m.',
    material: 'Muros pantalla en concreto armado',
    frameAspect: 'square',
  },
  {
    id: 'ext-acceso',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'ACCESO & UMBRAL',
    title: 'Pórtico y Entrada Peatonal',
    subtitle: 'El umbral de ingreso está concebido como una transición de serenidad: control de acceso biométrico discreto, pavimento en granito pulido y muro vegetal de bienvenida.',
    image: '/imagen/exterior/RC-exterior.entrada-costado.jpeg',
    dockLabel: 'Acceso',
    cota: '+920,50 m s.n.m.',
    material: 'Granito pulido · Cerramiento metálico',
    frameAspect: 'square',
  },
  {
    id: 'ext-patio',
    floorId: 'exteriores',
    orientation: 'general',
    tag: 'JARDINES & PAISAJISMO',
    title: 'Patio Ajardinado de Planta Baja',
    subtitle: 'Un microclima fresco al pie del Ávila que ofrece el confort de una casa unifamiliar aislada con la total seguridad de un conjunto privado de autor.',
    image: '/imagen/exterior/RC-exterior.PB-patio.jpeg',
    dockLabel: 'Patio',
    cota: '+921,20 m s.n.m.',
    material: 'Concreto vaciado · Piedra · Gramado',
    frameAspect: 'wide',
  },
];

export const getSlidesForWing = (
  floorId: GalleryFloorId,
  orientation: GalleryOrientationId
): GallerySlide[] => {
  const effectiveOrientation: GalleryOrientationId =
    floorId === 'exteriores' ? 'general' : orientation;
  return GALLERY_SLIDES.filter(
    (slide) => slide.floorId === floorId && slide.orientation === effectiveOrientation
  );
};

export const getWingMeta = (
  floorId: GalleryFloorId,
  orientation: GalleryOrientationId
): GalleryResidenceWingMeta => {
  const effectiveOrientation: GalleryOrientationId =
    floorId === 'exteriores' ? 'general' : orientation;
  return (
    GALLERY_WING_META[`${floorId}:${effectiveOrientation}`] ||
    GALLERY_WING_META['pb:norte']
  );
};

export const getAllUniqueGallerySlides = (): GallerySlide[] => {
  const seen = new Set<string>();
  const unique: GallerySlide[] = [];
  for (const slide of GALLERY_SLIDES) {
    if (!seen.has(slide.image)) {
      seen.add(slide.image);
      unique.push(slide);
    }
  }
  return unique;
};

// ── Compatibilidad con fichas técnicas existentes (GALLERY_CATEGORIES / GALLERY_ITEMS) ──

export const GALLERY_CATEGORIES: { id: GalleryCategory; label: string; count?: number }[] = [
  { id: 'todos', label: 'Colección Completa' },
  { id: 'exterior', label: 'Fachada & Exteriores' },
  { id: 'pb-norte', label: 'PB Norte · El Ávila' },
  { id: 'pb-sur', label: 'PB Sur · El Valle' },
  { id: 'penthouse', label: 'Penthouses & Terrazas' },
];

export const GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'ext-fachada-frontal',
    category: 'exterior',
    categoryLabel: 'IMPLANTACIÓN URBANA',
    title: 'Fachada Principal sobre la 8va Transversal',
    subtitle: 'Volumen monolítico en concreto visto en obra limpia. Su ritmo de llenos y vacíos dialoga con la herencia moderna caraqueña y tamiza la luz tropical con celosías arquitectónicas.',
    image: getMediaAssetUrl('/imagen/exterior/RC-exterior.frontal.jpeg'),
    cota: 'COTA ACCESO: +920.00 M.S.N.M.',
    orientation: 'Fachada Principal · Orientación Norte',
    material: 'Concreto Visto & Perfilería Anodizada Bronce',
    specs: [
      { label: 'Estructura Portante', value: 'Concreto Armado en Obra Limpia' },
      { label: 'Protección Solar', value: 'Celosías Horizontales Reguladas' },
      { label: 'Niveles', value: '4 Niveles + Terrazas Penthouse' },
      { label: 'Arquitectura', value: 'Añil Arquitectura — Arq. J.C. Láncara' },
    ],
  },
  {
    id: 'int-pb-norte-salon',
    category: 'pb-norte',
    categoryLabel: 'PB NORTE · DOBLE ALTURA',
    title: 'Salón Principal Doble Altura PB Norte',
    subtitle: 'Doble altura en concreto visto con columnas cilíndricas, palco de mezzanine acristalado, estudio integrado en nogal y ventanales de piso a techo abiertos hacia el jardín norte.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Sala_Apto_Norte_d1933330.jpg'),
    cota: 'NIVEL PB NORTE: +921.00 M.S.N.M.',
    orientation: 'Norte Franco · Vista El Ávila',
    material: 'Concreto Visto, Mármol Claro & Madera de Nogal',
    superficie: '1.030,45 m² Totales',
    specs: [
      { label: 'Superficie Total', value: '1.030,45 m² (558,81 m² Int. + Ext.)' },
      { label: 'Espacialidad', value: 'Salón a Doble Altura con Mezzanine' },
      { label: 'Estudio Integrado', value: 'Biblioteca y Oficina en Nogal Natural' },
      { label: 'Vidriado', value: 'Ventanales de Doble Altura hacia Jardín Norte' },
    ],
  },
  {
    id: 'int-pb-norte-terraza',
    category: 'pb-norte',
    categoryLabel: 'EXTERIOR DE AUTOR · PB NORTE',
    title: 'Terraza Techada y Jardín PB Norte',
    subtitle: 'Terraza de 120,75 m² bajo un voladizo curvo revestido en madera, columnas cilíndricas de concreto y esquina acristalada a doble altura en continuidad con el comedor y la grama.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Norte_Terraza_4b03d1f3.jpeg'),
    cota: 'NIVEL JARDÍN: +921.00 M.S.N.M.',
    orientation: 'Norte · Jardín Privado Perimetral',
    material: 'Cielo Raso de Madera, Concreto & Piedra Natural',
    superficie: '120,75 m² de Terraza',
    specs: [
      { label: 'Superficie Terraza', value: '120,75 m² Techados a Doble Altura' },
      { label: 'Estructura', value: 'Columnas Cilíndricas y Voladizo Curvo' },
      { label: 'Iluminación', value: 'Rieles Arquitectónicos Empotrados en Madera' },
      { label: 'Integración', value: 'Transición Continua con Comedor y Jardín' },
    ],
  },
  {
    id: 'int-pb-norte-gazebo',
    category: 'pb-norte',
    categoryLabel: 'JARDÍN & GAZEBO · EL ÁVILA',
    title: 'Piscina Privada y Gazebo PB Norte',
    subtitle: 'Jardín privado de 350,89 m² con piscina revestida en piedra natural y gazebo monolítico de concreto con parrillera y comedor exterior al pie de la ladera de El Ávila.',
    image: getMediaAssetUrl('/assets/aistudio/PB_NORTE_GAZEBO_0b0e0f3b.jpg'),
    cota: 'NIVEL JARDÍN: +921.00 M.S.N.M.',
    orientation: 'Norte Franco · Ladera Parque Nacional El Ávila',
    material: 'Concreto en Obra Limpia, Piedra Natural & Gramado',
    superficie: '350,89 m² de Jardín Privado',
    specs: [
      { label: 'Jardín Privado', value: '350,89 m² Continuos (Mayor del Edificio)' },
      { label: 'Gazebo Social', value: 'Pabellón de Concreto con Parrillera y Comedor' },
      { label: 'Piscina', value: 'Lámina de Agua Privada con Borde en Piedra' },
      { label: 'Entorno', value: 'Vista Directa a la Ladera de El Ávila' },
    ],
  },
  {
    id: 'int-pb-norte-cocina',
    category: 'pb-norte',
    categoryLabel: 'COCINA & ESTAR DIARIO',
    title: 'Cocina Gourmet y Estar PB Norte',
    subtitle: 'Isla monolítica en mármol claro con campana suspendida, carpintería integral en nogal y tonos hueso, desayunador circular y estar diario bañado en luz natural tamizada.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Norte_Cocina.jpg_0916b555.jpg'),
    cota: 'NIVEL PB NORTE: +921.00 M.S.N.M.',
    orientation: 'Nororiente · Luz Natural Tamizada',
    material: 'Mármol Claro Veteado, Nogal & Laca Mate Hueso',
    specs: [
      { label: 'Isla Central', value: 'Monolito en Mármol Claro con Campana Inox' },
      { label: 'Carpintería', value: 'Nogal Natural y Despensa a Toda Altura' },
      { label: 'Distribución', value: 'Cocina Integrada con Desayunador y Estar' },
      { label: 'Iluminación', value: 'Líneas Empotradas y Luz Indirecta Perimetral' },
    ],
  },
  {
    id: 'int-pb-norte-masterbed',
    category: 'pb-norte',
    categoryLabel: 'SUITE PRINCIPAL · PB NORTE',
    title: 'Habitación Principal PB Norte',
    subtitle: 'Respaldo arquitectónico en nogal acanalado con iluminación lineal empotrada, pavimento en mármol claro y ventanal con celosías verticales pivotantes hacia el follaje tropical.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Norte_Masterbed.jpg_aac43608.jpg'),
    cota: 'PLANTA ALTA PB NORTE: +924.80 M.S.N.M.',
    orientation: 'Norte · Follaje & Brisa de El Ávila',
    material: 'Nogal Acanalado, Mármol Claro & Celosías Verticales',
    specs: [
      { label: 'Revestimiento', value: 'Paneles Acanalados de Nogal con Luz Lineal' },
      { label: 'Control Solar', value: 'Celosías Verticales Pivotantes Exteriores' },
      { label: 'Pavimento', value: 'Mármol Natural Claro en Gran Formato' },
      { label: 'Privacidad', value: 'Suite en Nivel Superior con Vestier y Baño' },
    ],
  },
  {
    id: 'int-pb-sur-salon',
    category: 'pb-sur',
    categoryLabel: 'PB SUR · DOBLE ALTURA',
    title: 'Salón Principal Doble Altura PB Sur',
    subtitle: 'Estar y comedor a doble altura con columnas cilíndricas en concreto visto, baranda curva acristalada sobre la escalera escultórica y apertura franca hacia el jardín.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Sur_Salon_0ae0ae40.jpeg'),
    cota: 'NIVEL PB SUR: +921.00 M.S.N.M.',
    orientation: 'Sur · Jardín Privado & Valle',
    material: 'Mármol Claro Veteado, Concreto Visto & Madera',
    superficie: '931,00 m² Totales',
    specs: [
      { label: 'Superficie Total', value: '931,00 m² (540,10 m² Int. + Ext.)' },
      { label: 'Espacialidad', value: 'Salón y Comedor a Doble Altura' },
      { label: 'Circulación', value: 'Escalera Escultórica con Baranda Curva' },
      { label: 'Visual', value: 'Integración Directa con Terraza y Jardín' },
    ],
  },
  {
    id: 'int-pb-sur-terraza',
    category: 'pb-sur',
    categoryLabel: 'EXPANSIÓN PRIVADA · PB SUR',
    title: 'Terraza Techada y Jardín PB Sur',
    subtitle: 'Terraza a doble altura con cielo raso en madera, columnas cilíndricas de concreto y celosías verticales en tono terracota en transición directa con el jardín privado.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Sur_Terraza_2143b155.jpg'),
    cota: 'NIVEL JARDÍN: +921.00 M.S.N.M.',
    orientation: 'Sur · Jardín Privado',
    material: 'Cielo Raso de Madera, Concreto & Celosías Terracota',
    superficie: '110,50 m² de Terraza',
    specs: [
      { label: 'Superficie Terraza', value: '110,50 m² Techados a Doble Altura' },
      { label: 'Protección Solar', value: 'Celosías Verticales en Tono Terracota' },
      { label: 'Estructura', value: 'Columnas Cilíndricas en Obra Limpia' },
      { label: 'Integración', value: 'Apertura Total hacia el Jardín de 280,40 m²' },
    ],
  },
  {
    id: 'int-pb-sur-terraza-2',
    category: 'pb-sur',
    categoryLabel: 'TERRAZA EXTERIOR · PB SUR',
    title: 'Comedor Exterior y Galería PB Sur',
    subtitle: 'Galería cubierta con comedor al aire libre, voladizo curvo revestido en madera, celosías verticales rítmicas y perspectiva continua hacia el jardín y la piscina.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Sur_Terraza_2_ff54df85.jpg'),
    cota: 'NIVEL JARDÍN: +921.00 M.S.N.M.',
    orientation: 'Sur / Poniente · Vista Piscina',
    material: 'Piedra Natural, Madera & Concreto Visto',
    superficie: '110,50 m² de Terraza',
    specs: [
      { label: 'Ambiente', value: 'Comedor Exterior Bajo Voladizo Curvo' },
      { label: 'Cielo Raso', value: 'Listones de Madera Cálida Continua' },
      { label: 'Relación Exterior', value: 'Conexión Visual Directa con Piscina' },
      { label: 'Iluminación', value: 'Empotrada Arquitectónica de Bajo Deslumbramiento' },
    ],
  },
  {
    id: 'int-pb-sur-piscina',
    category: 'pb-sur',
    categoryLabel: 'JARDÍN & LÁMINA DE AGUA',
    title: 'Piscina Privada y Pabellón PB Sur',
    subtitle: 'Piscina privada rodeada de grama y piedra natural junto al pabellón techado de parrillera y estar exterior, bajo las terrazas curvas ajardinadas y la silueta de El Ávila.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Sur_Piscina_49950e80.jpg'),
    cota: 'NIVEL JARDÍN: +921.00 M.S.N.M.',
    orientation: 'Jardín Privado · Eje Ávila',
    material: 'Piedra Natural, Gramado & Concreto Visto',
    superficie: '280,40 m² de Jardín Privado',
    specs: [
      { label: 'Jardín Privado', value: '280,40 m² con Piscina Integrada' },
      { label: 'Pabellón Social', value: 'Área Techada de Parrillera y Estar Exterior' },
      { label: 'Paisajismo', value: 'Vegetación Tropical y Terrazas Ajardinadas' },
      { label: 'Privacidad', value: 'Cerramiento Vegetal Perimetral de Altura' },
    ],
  },
  {
    id: 'int-pb-sur-cocina',
    category: 'pb-sur',
    categoryLabel: 'ALTA COCINA DE AUTOR',
    title: 'Cocina & Desayunador PB Sur',
    subtitle: 'Concepto abierto que articula elegancia minimalista con funcionalidad gastronómica. Tonos minerales cálidos y conexión directa con el comedor formal y área de servicio.',
    image: getMediaAssetUrl('/imagen/interior/pb-sur/06_PB_Sur_Cocina.jpeg'),
    cota: 'NIVEL PB: +921.00 M.S.N.M.',
    orientation: 'Sur / Poniente',
    material: 'Piedra Sinterizada & Roble Ahumado',
    specs: [
      { label: 'Mobiliario', value: 'Columnas de Almacenamiento a Techo' },
      { label: 'Cava de Vinos', value: 'Área Climatizada para Colección' },
      { label: 'Iluminación', value: 'Riel Magnético Regulable DALI' },
      { label: 'Superficies', value: 'Antihuella y Antibacterianas' },
    ],
  },
  {
    id: 'int-pb-sur-bano',
    category: 'pb-sur',
    categoryLabel: 'SUITE PRINCIPAL · PB & PH',
    title: 'Baño Principal en Piedra y Nogal',
    subtitle: 'Revestimiento integral en travertino natural y mármol claro, mueble suspendido en nogal con doble lavamanos, espejo retroiluminado y vestier a toda altura.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Sur_Ba_o_PB_PH_f62cf60c.jpg'),
    cota: 'NIVEL PRIVADO · PB & PH',
    orientation: 'Suite Principal · Acabado Estándar PB y PH',
    material: 'Travertino Natural, Mármol Claro & Nogal',
    specs: [
      { label: 'Revestimientos', value: 'Travertino en Placas de Gran Formato' },
      { label: 'Carpintería', value: 'Mueble Suspendido y Vestier en Nogal' },
      { label: 'Grifería', value: 'Doble Lavamanos con Grifería Empotrada' },
      { label: 'Iluminación', value: 'Espejo con Luz Perimetral Indirecta 2700K' },
    ],
  },
  {
    id: 'int-ph-norte-salon',
    category: 'penthouse',
    categoryLabel: 'PH NORTE · DOBLE ALTURA',
    title: 'Salón Principal PH Norte',
    subtitle: 'Doble altura en concreto visto con columnas cilíndricas, celosías verticales en tono bronce y ventanales de piso a techo abiertos directamente hacia El Ávila.',
    image: getMediaAssetUrl('/assets/aistudio/PH_Norte_Salonia_8210017d.jpg'),
    cota: 'COTA PH NORTE: +933.20 M.S.N.M.',
    orientation: 'Norte Franco · Vista El Ávila',
    material: 'Concreto Visto, Mármol Claro & Celosías Bronce',
    superficie: '590,70 m² Totales',
    specs: [
      { label: 'Espacialidad', value: 'Salón de Recepción a Doble Altura' },
      { label: 'Superficie Total', value: '590,70 m² (410,20 m² Int. + 180,50 m² Terr.)' },
      { label: 'Protección Solar', value: 'Celosías Verticales en Tono Bronce' },
      { label: 'Vistas', value: 'Ladera del Parque Nacional El Ávila' },
    ],
  },
  {
    id: 'int-ph-norte-terraza',
    category: 'penthouse',
    categoryLabel: 'PH NORTE · TERRAZA',
    title: 'Terraza Panorámica PH Norte',
    subtitle: 'Terraza techada a doble altura con iluminación lineal empotrada, comedor y estar exterior rodeado de vegetación tropical y conexión franca con el salón.',
    image: getMediaAssetUrl('/assets/aistudio/PH_Norte_Terraza_5b529a9e.jpg'),
    cota: 'COTA PH NORTE: +933.20 M.S.N.M.',
    orientation: 'Norte / Valle · Terraza Perimetral',
    material: 'Concreto Visto, Piedra Natural & Jardinería Tropical',
    superficie: '180,50 m² de Terraza',
    specs: [
      { label: 'Superficie Terraza', value: '180,50 m² en Curva Panorámica' },
      { label: 'Cubierta', value: 'Losa en Voladizo con Iluminación Lineal' },
      { label: 'Integración', value: 'Cerramiento Acristalado de Doble Altura' },
      { label: 'Paisajismo', value: 'Jardineras Perimetrales Integradas' },
    ],
  },
  {
    id: 'int-ph-norte-bano',
    category: 'penthouse',
    categoryLabel: 'ACABADO SUITE PRINCIPAL · PB & PH',
    title: 'Baño Principal en Travertino y Nogal',
    subtitle: 'Especificación de baño principal compartida entre las suites de Planta Baja y Penthouse: travertino de gran formato, doble lavamanos en nogal y espejo retroiluminado.',
    image: getMediaAssetUrl('/assets/aistudio/PB_Sur_Ba_o_PB_PH_f62cf60c.jpg'),
    cota: 'COTA PH SUPERIOR: +936.80 M.S.N.M.',
    orientation: 'Suite Principal · Acabado Común PB y PH',
    material: 'Travertino Natural, Mármol Claro & Nogal',
    specs: [
      { label: 'Revestimientos', value: 'Travertino Natural de Gran Formato' },
      { label: 'Carpintería', value: 'Mueble Doble y Vestier en Nogal' },
      { label: 'Grifería', value: 'Empotrada Arquitectónica Doble' },
      { label: 'Iluminación', value: 'Perimetral Indirecta 2700K' },
    ],
  },
  {
    id: 'ext-ph-ventanal',
    category: 'penthouse',
    categoryLabel: 'EL PENTHOUSE',
    title: 'La Cima Panorámica del Penthouse',
    subtitle: 'Perspectivas dominantes en el último nivel sobre el valle de Caracas y la cresta verde del Ávila. Terrazas perimetrales en voladizo, dobles alturas y privacidad absoluta.',
    image: getMediaAssetUrl('/imagen/exterior/RC-exterior.ventanal-PH.jpeg'),
    cota: 'COTA CIMA: +933.20 M.S.N.M.',
    orientation: 'Norte / Sur · Panorámica Integral',
    material: 'Vidrio Laminado Estructural & Acero Inoxidable',
    superficie: '585,50 m² a 590,70 m²',
    specs: [
      { label: 'Superficie', value: 'Hasta 590,70 m²' },
      { label: 'Acceso Privado', value: 'Ascensor Privado con Código Biométrico' },
      { label: 'Terrazas', value: 'Balcones Corridos en Voladizo' },
      { label: 'Vistas', value: 'Eje Ávila & Valle Metropolitano' },
    ],
  },
  {
    id: 'ext-ventanal-p1p2',
    category: 'exterior',
    categoryLabel: 'HONESTIDAD CONSTRUCTIVA',
    title: 'Ventanales y Celosías en Niveles Intermedios',
    subtitle: 'Detalle de la carpintería arquitectónica en los Pisos 2 y 3. Modulación rigurosa que optimiza la relación entre luz cenital, intimidad familiar y eficiencia térmica.',
    image: getMediaAssetUrl('/imagen/exterior/RC.exterior.ventanal-p1op2.jpeg'),
    cota: 'COTA NIVEL 2/3: +926.80 M.S.N.M.',
    orientation: 'Fachada Norte · Altamira',
    material: 'Concreto Vaciado & Perfilería Minimalista',
    specs: [
      { label: 'Ventanería', value: 'Perfilería Oculta Embebida' },
      { label: 'Aislamiento Acústico', value: 'Reducción de Ruido de 42 dB' },
      { label: 'Mantenimiento', value: 'Materiales Nobles sin Pinturas Sintéticas' },
      { label: 'Protección', value: 'Aleros en Voladizo de Hormigón' },
    ],
  },
  {
    id: 'ext-ventanal-sala',
    category: 'exterior',
    categoryLabel: 'NIVELES INTERMEDIOS · FACHADA',
    title: 'Ventanal de Salón y Terrazas',
    subtitle: 'Relación entre la piel acristalada continua, los aleros curvos en voladizo y el tamiz vegetal que regula la luz en los salones intermedios.',
    image: getMediaAssetUrl('/imagen/exterior/RC.exterior.sala-ventanal-p1op2.jpeg'),
    cota: 'COTA NIVEL 2/3: +926.80 M.S.N.M.',
    orientation: 'Fachada Norte · Altamira',
    material: 'Vidrio DVH & Concreto Armado',
    specs: [
      { label: 'Acristalamiento', value: 'Doble Vidriado Hermético de Piso a Techo' },
      { label: 'Voladizo', value: 'Losa Curva Continua en Concreto Visto' },
      { label: 'Asoleamiento', value: 'Sombra Natural Controlada por Alero' },
      { label: 'Visual', value: 'Transparencia hacia Copa Arbolada' },
    ],
  },
  {
    id: 'ext-ventanal-detalle',
    category: 'exterior',
    categoryLabel: 'ENVOLVENTE & CARPINTERÍA',
    title: 'Detalle de Envolvente Acristalada',
    subtitle: 'Encuentro preciso entre losas de concreto, perfilería mínima anodizada y protección solar vertical calibrada para el asoleamiento de Caracas.',
    image: getMediaAssetUrl('/imagen/exterior/RC.exterior.ventanal.jpeg'),
    cota: 'COTA NIVEL 2/3: +926.80 M.S.N.M.',
    orientation: 'Envolvente Arquitectónica',
    material: 'Perfilería Anodizada & Concreto Visto',
    specs: [
      { label: 'Perfilería', value: 'Aluminio Arquitectónico Anodizado' },
      { label: 'Estructura', value: 'Encofrado Limpio con Juntas Reguladas' },
      { label: 'Clima', value: 'Ventilación Natural y Filtro Solar' },
      { label: 'Durabilidad', value: 'Materiales de Bajo Mantenimiento' },
    ],
  },
  {
    id: 'ext-costado-izquierdo',
    category: 'exterior',
    categoryLabel: 'VOLUMETRÍA ESCULTÓRICA',
    title: 'Alzado Lateral y Geometría de Pantallas',
    subtitle: 'Muros ciegos en concreto visto intercalados con aberturas estratégicas. Una arquitectura que resguarda la privacidad entre vecinos y orienta las miradas hacia la vegetación.',
    image: getMediaAssetUrl('/imagen/exterior/RC-exterior.costado.izquierdo.jpeg'),
    cota: 'COTA LATERAL: +924.50 M.S.N.M.',
    orientation: 'Lateral Poniente',
    material: 'Muros Pantalla de Concreto Armado',
    specs: [
      { label: 'Control Térmico', value: 'Protección Frente al Sol de Poniente' },
      { label: 'Acústica', value: 'Absorción por Masa de Hormigón' },
      { label: 'Geometría', value: 'Retranqueos Escalonados de Autor' },
      { label: 'Ejecución', value: 'Encofrado de Tabla Fina Texturizada' },
    ],
  },
  {
    id: 'ext-acceso-costado',
    category: 'exterior',
    categoryLabel: 'ACCESO & UMBRAL',
    title: 'Pórtico de Acceso Peatonal y Garita',
    subtitle: 'El umbral de ingreso está concebido como una experiencia de serenidad gradual: control biométrico discreto, pavimento en granito pulido y muro vegetal de bienvenida.',
    image: getMediaAssetUrl('/imagen/exterior/RC-exterior.entrada-costado.jpeg'),
    cota: 'COTA ACCESO: +920.50 M.S.N.M.',
    orientation: 'Acceso Sur · 8va Transversal',
    material: 'Granito Pulido & Cerramiento Metálico de Autor',
    specs: [
      { label: 'Control de Acceso', value: 'Garita de Máxima Seguridad 24/7' },
      { label: 'Circulación', value: 'Separación Peatonal y Vehicular' },
      { label: 'Umbral', value: 'Techo Volado con Iluminación Indirecta' },
      { label: 'Vegetación', value: 'Especies Tropicales de Bajo Consumo' },
    ],
  },
  {
    id: 'ext-pb-patio',
    category: 'exterior',
    categoryLabel: 'JARDINES & PAISAJISMO',
    title: 'Patio y Jardín Privado de Planta Baja',
    subtitle: 'Las residencias de Planta Baja cuentan con un patio ajardinado de uso privado. Un microclima fresco al pie del Ávila que ofrece el confort de una casa con la seguridad de un edificio.',
    image: getMediaAssetUrl('/imagen/exterior/RC-exterior.PB-patio.jpeg'),
    cota: 'COTA JARDÍN: +921.20 M.S.N.M.',
    orientation: 'Jardín Privado · Orientación Norte',
    material: 'Concreto Vaciado, Piedra Ávila & Gramado',
    specs: [
      { label: 'Sensación Espacial', value: 'Sensación de Casa Unifamiliar Aislada' },
      { label: 'Muros Límite', value: 'Encofrado Limpio con Enredaderas' },
      { label: 'Drenaje', value: 'Capa Drenante y Retención Hídrica' },
      { label: 'Seguridad', value: 'Circuito Cerrado y Sensores Perimetrales' },
    ],
  },
];
