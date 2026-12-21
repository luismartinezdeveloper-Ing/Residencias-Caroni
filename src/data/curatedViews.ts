import { GALLERY_SLIDES } from './galleryData';

function views(...ids: string[]) {
  return ids.map(id => {
    const slide = GALLERY_SLIDES.find(item => item.id === id);
    if (!slide) throw new Error('Unknown gallery slide: ' + id);
    return slide;
  });
}

export const GALLERY_TOUR = views(
  'ext-frontal', 'ext-acceso', 'pbn-salon', 'pbs-terraza',
  'p23n-terraza-comedor', 'p23s-suite', 'ph-norte-salon', 'ph-sur-terraza',
);

// Floors 2 and 3 share the architectural renders for each orientation.
export const RESIDENCE_VIEWS: Record<string, ReturnType<typeof views>> = {
  JN: views('pbn-terraza', 'pbn-salon', 'pbn-gazebo'),
  JS: views('pbs-salon', 'pbs-terraza', 'pbs-piscina'),
  R02N: views('p23n-salon', 'p23n-terraza-comedor', 'p23n-cocina'),
  R02S: views('p23s-sala-comedor', 'p23s-terraza-comedor', 'p23s-cocina'),
  R03N: views('p23n-terraza', 'p23n-salon', 'p23n-dormitorio'),
  R03S: views('p23s-terraza-estar', 'p23s-family-room', 'p23s-suite'),
  MN: views('ph-norte-salon', 'ph-norte-terraza', 'ph-norte-dormitorio'),
  MS: views('ph-sur-terraza', 'ph-sur-salon', 'ph-sur-doble-altura'),
};
