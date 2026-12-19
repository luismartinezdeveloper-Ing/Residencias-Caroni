import { type SupportedLocale } from './messages';
import { BRAND_INFO } from '../data/brandData';

export const paths = { es: '/', en: '/en' };
const origin = 'https://residencias-caroni.vercel.app';
export const urls = { es: origin + paths.es, en: origin + paths.en };

export function pageLocale(path: string): SupportedLocale {
  return /^\/en(?:\/|\.html)?$/.test(path) ? 'en' : 'es';
}

export function metadata(locale: SupportedLocale) {
  const es = locale === 'es';
  const url = urls[locale];
  const title = es
    ? 'Residencias Caroní · 8 residencias de autor en Altamira, Caracas | Añil Arquitectura'
    : 'Residencias Caroní · 8 distinctive homes in Altamira, Caracas | Añil Arquitectura';
  const description = es
    ? 'Ocho residencias de Añil Arquitectura al pie de El Ávila, en Altamira, Caracas. Descubra los jardines privados, terrazas y planos, y solicite una visita privada.'
    : 'Eight homes by Añil Arquitectura at the foot of El Ávila in Altamira, Caracas. Explore private gardens, terraces and floor plans, and request a private visit.';
  const amenities = es ? [
    'Vistas panorámicas al Parque Nacional El Ávila', 'Ascensores privados',
    'Planta eléctrica de respaldo y pozo de agua', 'Seguridad perimetral 24/7',
    'Estacionamiento privado subterráneo con 36 puestos',
  ] : [
    'Panoramic views of El Ávila National Park', 'Private elevators',
    'Backup generator and water well', '24/7 perimeter security',
    'Private underground parking with 36 spaces',
  ];
  const image = origin + '/videos/residencias_caroni_master_film_poster.jpg';
  const alt = es ? 'Residencias Caroní en Altamira, Caracas' : 'Residencias Caroní in Altamira, Caracas';
  return {
    title, url,
    meta: {
      title, description,
      author: BRAND_INFO.architect + ' | ' + (es ? 'Desarrollo web' : 'Web development') + ': ' + BRAND_INFO.leadDeveloper,
      'og:type': 'website', 'og:site_name': BRAND_INFO.name, 'og:url': url, 'og:title': title,
      'og:description': description, 'og:locale': es ? 'es_VE' : 'en_US',
      'og:locale:alternate': es ? 'en_US' : 'es_VE',
      'og:image': image, 'og:image:alt': alt, 'og:image:width': '1920', 'og:image:height': '1080',
      'twitter:card': 'summary_large_image', 'twitter:url': url, 'twitter:title': title,
      'twitter:description': description, 'twitter:image': image, 'twitter:image:alt': alt,
    },
    schema: {
      '@context': 'https://schema.org', '@type': 'ApartmentComplex',
      name: BRAND_INFO.name, description, url, image,
      address: {
        '@type': 'PostalAddress', streetAddress: 'Transversal 8, entre 2da y 3ra Avenida, Altamira',
        addressLocality: 'Chacao, Caracas', addressRegion: 'Miranda', postalCode: '1060', addressCountry: 'VE',
      },
      geo: { '@type': 'GeoCoordinates', latitude: 10.5077296, longitude: -66.8548157 },
      numberOfAccommodationUnits: BRAND_INFO.unitsCount,
      developer: { '@type': 'Organization', name: BRAND_INFO.architectShort, founder: 'Arq. Juan Carlos Láncara' },
      amenityFeature: amenities.map(name => ({ '@type': 'LocationFeatureSpecification', name, value: true })),
    },
  };
}
