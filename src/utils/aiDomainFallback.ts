import { BRAND_INFO, UNITS_DATA } from '../data/brandData';
import type { UnitData } from '../types/brand';
import { MESSAGES, type SupportedLocale } from '../i18n/messages';

/**
 * Asistente de Dominio Local (Offline PWA & Fallback Bilingüe) - Residencias Caroní
 * Consulta los datos descriptivos del catálogo (UNITS_DATA y BRAND_INFO)
 * sin requerir conectividad con la nube.
 * Ingeniería de Software: Ing. Luis Martinez
 */

function normalizeText(input: string): string {
  return (input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function findMatchingUnit(normalizedQuery: string, contextUnit?: string): UnitData | undefined {
  const byQuery = UNITS_DATA.find((u) => {
    const nName = normalizeText(u.name);
    const nCode = normalizeText(u.code);
    const nId = normalizeText(u.id);
    return (
      normalizedQuery.includes(nName) ||
      normalizedQuery.includes(normalizeText(localizedName(u, 'en'))) ||
      normalizedQuery.includes(nId) ||
      new RegExp(`\\b${nCode}\\b`, 'i').test(normalizedQuery)
    );
  });
  if (byQuery) return byQuery;

  if (contextUnit) {
    const nCtx = normalizeText(contextUnit);
    return UNITS_DATA.find(
      (u) => normalizeText(u.name) === nCtx || normalizeText(u.id) === nCtx
    );
  }
  return undefined;
}

function localizedName(unit: UnitData, locale: SupportedLocale) {
  return MESSAGES[locale]['catalog.name.' + unit.code] ?? unit.name;
}

function formatUnitSummary(unit: UnitData, locale: SupportedLocale): string {
  const name = localizedName(unit, locale);
  const level = MESSAGES[locale]['catalog.level.' + unit.level];
  const view = MESSAGES[locale]['catalog.view.' + unit.orientation];
  const heading = `${name} (${level} · ${view})`;
  if (locale === 'en') {
    const garden = unit.gardenArea ? ` · Private Garden: ${unit.gardenArea} m²` : '';
    return `${heading} — Total Area: ${unit.totalArea} m² (Interior: ${unit.interiorArea} m² · Terrace: ${unit.terraceArea} m²${garden}), ${unit.rooms} en-suite bedrooms, ${unit.parkingSpots} covered parking spaces and ${unit.storageUnits} storage unit(s).`;
  }

  const garden = unit.gardenArea ? ` · Jardín privado: ${unit.gardenArea} m²` : '';
  return `${heading} — Superficie total: ${unit.totalArea} m² (Interior: ${unit.interiorArea} m² · Terraza: ${unit.terraceArea} m²${garden}), ${unit.rooms} habitaciones en suite, ${unit.parkingSpots} puestos de estacionamiento y ${unit.storageUnits} maletero(s).`;
}

export function isCommercialQuestion(message: string) {
  const query = normalizeText(message);
  const money = /\p{Sc}|\b(?:usd|eur|dollars?|dolar(?:es)?|euros?|budget|presupuesto|afford|millions?|millon(?:es)?)\b|\d\s*ves\b|\bves\s*\d/u;
  const terms = /disponib|availab|inventar|inventory|precio|cuesta|valor|costo|pago|financ|reserva|\bloi\b|price|pricing|cost|escrow|invest|payment|deposit|\bper (?:m²|square)/;
  const charges = /\b(?:fees?|dues|charges?|instalments?|installments?|cuotas?|mensualidades|tarifas?|gastos|expensas|honorarios|impuestos?|taxes)\b/;
  if (money.test(query) || terms.test(query) || charges.test(query)) return true;
  if (/\b(?:buy|comprar)\b/.test(query) && !/\b(?:how many|cuantos?|cuantas?)\b/.test(query)) return true;
  const areaQuestion = /^\s*(?:(?:(?:total|living|floor|interior|exterior|indoor|outdoor|covered|uncovered|terrace|garden|usable|private|storage|parking)\s+)*(?:space|area|square footage)|of (?:the |its )?terrace is (?:un)?covered)\b/;
  return query.split(/\bhow much\b/).slice(1).some(subject => !areaQuestion.test(subject));
}

export function getDomainFallbackReply(
  userMessage: string,
  contextUnit?: string,
  locale: SupportedLocale = 'es'
): string {
  const query = normalizeText(userMessage);
  const matchedUnit = findMatchingUnit(query, contextUnit);

  if (isCommercialQuestion(query)) {
    const subject = matchedUnit ? localizedName(matchedUnit, locale) : BRAND_INFO.name;
    const areas = UNITS_DATA.map(home => home.totalArea);
    const area = matchedUnit ? ` (${matchedUnit.totalArea} m²)` : ` (${Math.min(...areas)}–${Math.max(...areas)} m²)`;
    return locale === 'en'
      ? `${subject}${area}: the catalog does not show live availability or approved prices. Please contact Añil Arquitectura at ${BRAND_INFO.contactEmail} to confirm terms.`
      : `${subject}${area}: el catálogo no indica disponibilidad en tiempo real ni precios aprobados. Consulte las condiciones con Añil Arquitectura en ${BRAND_INFO.contactEmail}.`;
  }

  if (/\b(?:visits?|visitar|visitas?|citas?|agendar|appointments?|contacto|reunion)\b/.test(query)) {
    return locale === 'en'
      ? `To arrange a private visit, contact Añil Arquitectura at ${BRAND_INFO.contactEmail}.`
      : `Para coordinar una visita privada, escriba a Añil Arquitectura a ${BRAND_INFO.contactEmail}.`;
  }

  if (/unidades|units|listado|catalog/.test(query)) {
    return UNITS_DATA.map(unit => `${localizedName(unit, locale)} (${unit.totalArea} m²)`).join(', ');
  }

  const asksAboutCover = /\b(?:(?:un)?covered|(?:des)?cubiert[oa]s?|techad[oa]s?)\b/.test(query)
    && /terrac|terraza|outdoor|exterior/.test(query);
  if (matchedUnit && (
    asksAboutCover ||
    query.includes(normalizeText(matchedUnit.name)) ||
    query.includes(normalizeText(localizedName(matchedUnit, 'en'))) ||
    /unidad|unit|ficha|spec|habitaci|dormitorio|cuarto|bedroom|room|suite|puesto|parking|terraza|terrace|metro|m2|m²|tamano|superficie|area|size|square/.test(query)
  )) {
    const summary = formatUnitSummary(matchedUnit, locale);
    if (asksAboutCover) {
      return summary + (locale === 'en'
        ? ' The terrace figure is the total; the catalog does not specify the covered portion.'
        : ' La terraza se indica en total; el catálogo no especifica la parte cubierta.');
    }
    return summary;
  }

  // 3. Metrajes, Superficies y Áreas
  if (
    query.includes('metro') ||
    query.includes('m2') ||
    query.includes('tamano') ||
    query.includes('superficie') ||
    query.includes('area') ||
    query.includes('size') ||
    query.includes('square')
  ) {
    if (locale === 'en') {
      return 'Residencias Caroní comprises 8 full-scale residences: Ground-Floor Garden Duplexes from 931 m² to 1,030 m² with private landscaped gardens, Level 2 & 3 Residences of 415 m² with continuous terraces, and Summit Penthouses from 586 m² to 591 m².';
    }
    return 'El proyecto contempla 8 residencias de gran escala: Dúplex Jardín en planta baja desde 931 m² hasta 1.030 m² con jardines privados, Residencias en Niveles 2 y 3 de 415 m² con terrazas continuas, y Penthouses Mirador en nivel superior de 586 m² a 591 m².';
  }

  // 4. Habitaciones, Distribución y Suites
  if (
    query.includes('habitaci') ||
    query.includes('cuarto') ||
    query.includes('dormitorio') ||
    query.includes('bano') ||
    query.includes('suite') ||
    query.includes('distribuci') ||
    query.includes('bedroom') ||
    query.includes('layout') ||
    query.includes('room')
  ) {
    if (locale === 'en') {
      return 'Each residence offers 3 to 4 full en-suite bedrooms with independent walk-in closets, a column-free main living pavilion with 3.20m clear ceiling heights and floor-to-ceiling glazing, full service quarters, and direct private elevator foyer access.';
    }
    return 'Cada residencia cuenta con configuraciones de 3 a 4 habitaciones completas en suite con vestier independiente, salón principal con ventanales de piso a techo, área de servicio completa, lavandería y ascensor privado con acceso directo.';
  }

  // 5. Penthouses y Miradores
  if (
    query.includes('penthouse') ||
    query.includes('mirador') ||
    query.includes('ph') ||
    query.includes('cima') ||
    query.includes('summit')
  ) {
    if (locale === 'en') {
      return 'Mirador Norte (591 m²) and Mirador Sur (586 m²) Penthouses crown the building with panoramic wraparound terraces up to 180 m², 180° views of El Ávila National Park and the Caracas valley, plus 5 private subterranean parking spaces.';
    }
    return 'Los Penthouses Mirador Norte (591 m²) y Mirador Sur (586 m²) ocupan la cumbre del edificio, ofreciendo terrazas panorámicas de hasta 180 m² con vistas de 180° hacia el Parque Nacional El Ávila y 5 puestos de estacionamiento privado.';
  }

  // 6. Jardines y Plantas Bajas
  if (
    query.includes('jardin') ||
    query.includes('planta baja') ||
    query.includes('pb') ||
    query.includes('garden') ||
    query.includes('ground')
  ) {
    if (locale === 'en') {
      return 'Jardín Norte (1,030 m²) and Jardín Sur (931 m²) are ground-level duplex residences featuring up to 350 m² of private landscaped garden and private lap pool overlooking El Ávila.';
    }
    return 'Las residencias Jardín Norte y Jardín Sur son dúplex con áreas totales de 1.030 m² y 931 m², respectivamente, que incorporan hasta 350 m² de jardín privado continuo al aire libre y piscina privada con vista a la montaña.';
  }

  // 7. Infraestructura, Respaldo y Estacionamiento
  if (
    query.includes('planta') ||
    query.includes('electr') ||
    query.includes('agua') ||
    query.includes('pozo') ||
    query.includes('estacion') ||
    query.includes('puesto') ||
    query.includes('parque') ||
    query.includes('ascensor') ||
    query.includes('seguridad') ||
    query.includes('parking') ||
    query.includes('water') ||
    query.includes('power') ||
    query.includes('security') ||
    query.includes('elevator')
  ) {
    if (locale === 'en') {
      return 'Residencias Caroní integrates 100% backup power generation, a dedicated deep water well with filtration plant, 36 covered underground parking spaces (4 to 5 per residence), dual private/service elevators, and 24/7 armored gatehouse security.';
    }
    return 'Residencias Caroní cuenta con respaldo eléctrico del 100%, pozo de agua profundo propio con planta de filtración, 36 puestos de estacionamiento subterráneo techado (4 a 5 por residencia), doble ascensor (privado y servicio) y garita blindada 24/7.';
  }

  // 8. Ubicación y Entorno
  if (
    query.includes('donde') ||
    query.includes('ubic') ||
    query.includes('altamira') ||
    query.includes('avila') ||
    query.includes('direccion') ||
    query.includes('where') ||
    query.includes('location') ||
    query.includes('address')
  ) {
    if (locale === 'en') {
      return `The project sits on ${BRAND_INFO.location} (${BRAND_INFO.coordinates}), along the northern residential edge directly at the foot of El Ávila National Park.`;
    }
    return `El proyecto se implanta en ${BRAND_INFO.location} (${BRAND_INFO.coordinates}), en el último cuadro urbanístico al pie del Parque Nacional El Ávila.`;
  }

  // 9. Arquitectura y Autoría
  if (
    query.includes('arquitect') ||
    query.includes('disen') ||
    query.includes('autor') ||
    query.includes('anil') ||
    query.includes('lancara') ||
    query.includes('martinez') ||
    query.includes('architect') ||
    query.includes('design')
  ) {
    if (locale === 'en') {
      return `Architectural direction and massing are by ${BRAND_INFO.architect}. Software architecture and interactive digital experience are engineered by ${BRAND_INFO.leadDeveloper}.`;
    }
    return `La arquitectura y volumetría es de ${BRAND_INFO.architect}. La ingeniería de software y experiencia interactiva es desarrollada por el ${BRAND_INFO.leadDeveloper}.`;
  }

  // 10. Citas y Visitas
  if (
    query.includes('cita') ||
    query.includes('visita') ||
    query.includes('contacto') ||
    query.includes('reunion') ||
    query.includes('ver') ||
    query.includes('visit') ||
    query.includes('appointment') ||
    query.includes('schedule')
  ) {
    if (locale === 'en') {
      return `Private advisory is conducted under strict confidentiality by appointment only (${BRAND_INFO.contactEmail}). You may request accreditation directly through this portal.`;
    }
    return `La atención se brinda bajo estricto protocolo de confidencialidad y bajo la modalidad de visitas con cita (${BRAND_INFO.contactEmail}). Puede solicitar su acreditación privada a través de nuestro portal.`;
  }

  // 11. Saludos
  if (
    query.includes('hola') ||
    query.includes('buenos') ||
    query.includes('buenas') ||
    query.includes('saludos') ||
    query.includes('tarde') ||
    query.includes('dia') ||
    query.includes('hello') ||
    query.includes('hi') ||
    query.includes('good morning')
  ) {
    if (locale === 'en') {
      return 'Welcome to Residencias Caroní · Altamira. I can share technical specs, floor areas and private viewing details even offline. How may I assist you?';
    }
    return 'Bienvenido a Residencias Caroní · Altamira. Estoy a su disposición para detallar las ocho residencias, memorias técnicas, planos arquitectónicos y condiciones de preventa. Visitas con cita.';
  }

  // 12. Respuesta sobria contextual
  if (matchedUnit) {
    return formatUnitSummary(matchedUnit, locale);
  }

  if (locale === 'en') {
    return 'Residencias Caroní: eight residences at the foot of El Ávila in Altamira, Caracas. Ask about floor areas, finishes or private appointments.';
  }
  return 'Residencias Caroní: ocho residencias de autor al pie del Ávila en Altamira, Caracas. Puede consultar metrajes, acabados o visitas privadas.';
}
