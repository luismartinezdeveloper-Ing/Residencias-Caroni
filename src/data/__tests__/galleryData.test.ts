import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { UNITS_DATA } from '../brandData';
import { GALLERY_TOUR, RESIDENCE_VIEWS } from '../curatedViews';
import { MESSAGES } from '../../i18n/messages';
import {
  GALLERY_CATEGORIES,
  GALLERY_ITEMS,
  GALLERY_FLOORS,
  GALLERY_SLIDES,
  getGalleryThumbnail,
  getSlidesForWing,
  getWingMeta,
} from '../galleryData';

describe('Gallery Data Model & Assets Integrity', () => {
  it('el recorrido presenta ocho imágenes distintas con narración en ambos idiomas', () => {
    expect(new Set(GALLERY_TOUR.map(slide => slide.image)).size).toBe(8);
    for (const slide of GALLERY_TOUR) {
      for (const messages of Object.values(MESSAGES)) {
        expect(messages['gallery.story.' + slide.id]).toBeTruthy();
      }
    }
  });

  it.each(UNITS_DATA)('la ficha $code usa sus propias áreas, nivel, orientación y traducciones', unit => {
    const views = RESIDENCE_VIEWS[unit.code];
    expect(new Set(views.map(slide => slide.image)).size).toBe(3);
    expect(unit.interiorArea + unit.terraceArea + (unit.gardenArea ?? 0)).toBeCloseTo(unit.totalArea);
    for (const view of views) {
      expect(view.orientation).toBe(unit.orientation.toLowerCase());
      expect(view.floorId).toBe({ Jardín: 'pb', Residencia: 'p2-p3', Mirador: 'penthouse' }[unit.typology]);
    }
    for (const messages of Object.values(MESSAGES)) {
      expect(messages['catalog.name.' + unit.code]).toBeTruthy();
      expect(messages['catalog.story.' + unit.code]).toBeTruthy();
      expect(messages['catalog.level.' + unit.level]).toBeTruthy();
    }
  });

  it('cada render de la galería tiene su miniatura ligera (.jpg + .webp) generada con npm run thumbs', () => {
    const publicDir = path.resolve(__dirname, '../../../public');
    const missing = GALLERY_SLIDES.flatMap((slide) => {
      const thumb = getGalleryThumbnail(slide.image);
      return [thumb, thumb.replace(/\.jpg$/, '.webp')].filter(
        (file) => !fs.existsSync(path.join(publicDir, file))
      );
    });
    expect(missing).toEqual([]);
    expect(getGalleryThumbnail('/imagen/a/b.jpeg?v=2')).toBe('/imagen/a/b-thumb.jpg');
  });

  it('debe contener todas las categorías institucionales definidas', () => {
    const categoryIds = GALLERY_CATEGORIES.map((c) => c.id);
    expect(categoryIds).toContain('todos');
    expect(categoryIds).toContain('exterior');
    expect(categoryIds).toContain('pb-norte');
    expect(categoryIds).toContain('pb-sur');
    expect(categoryIds).toContain('penthouse');
  });

  it('debe incluir los renders exteriores oficiales', () => {
    const exteriorItems = GALLERY_ITEMS.filter((item) => item.category === 'exterior');
    expect(exteriorItems.length).toBeGreaterThanOrEqual(6);
    expect(exteriorItems[0].image).toContain('RC-exterior.frontal-hd.jpeg');
  });

  it('debe incluir los renders interiores oficiales de PB Norte y PB Sur', () => {
    const pbNorteItems = GALLERY_ITEMS.filter((item) => item.category === 'pb-norte');
    const pbSurItems = GALLERY_ITEMS.filter((item) => item.category === 'pb-sur');

    expect(pbNorteItems.length).toBeGreaterThanOrEqual(5);
    expect(pbSurItems.length).toBeGreaterThanOrEqual(5);

    // Salón, terraza, gazebo, cocina y suite principal de PB Norte
    const norteImages = pbNorteItems.map((i) => i.image);
    expect(norteImages.some((img) => img?.includes('PB_Sala_Apto_Norte_d1933330.jpg'))).toBe(true);
    expect(norteImages.some((img) => img?.includes('PB_Norte_Terraza_4b03d1f3.jpeg'))).toBe(true);
    expect(norteImages.some((img) => img?.includes('PB_NORTE_GAZEBO_0b0e0f3b.jpg'))).toBe(true);
    expect(norteImages.some((img) => img?.includes('PB_Norte_Cocina.jpg_0916b555.jpg'))).toBe(true);
    expect(norteImages.some((img) => img?.includes('PB_Norte_Masterbed.jpg_aac43608.jpg'))).toBe(true);

    // Salón, terrazas, piscina, cocina y baño de PB Sur
    const surImages = pbSurItems.map((i) => i.image);
    expect(surImages.some((img) => img?.includes('PB_Sur_Salon_0ae0ae40.jpeg'))).toBe(true);
    expect(surImages.some((img) => img?.includes('PB_Sur_Terraza_2143b155.jpg'))).toBe(true);
    expect(surImages.some((img) => img?.includes('PB_Sur_Terraza_2_ff54df85.jpg'))).toBe(true);
    expect(surImages.some((img) => img?.includes('PB_Sur_Piscina_49950e80.jpg'))).toBe(true);
    expect(surImages.some((img) => img?.includes('PB_Sur_Ba_o_PB_PH_f62cf60c.jpg'))).toBe(true);
  });

  it('debe organizar el catálogo por piso y orientación Norte/Sur con estados Próximamente', () => {
    expect(GALLERY_FLOORS.map((f) => f.id)).toEqual(['pb', 'p2-p3', 'penthouse', 'exteriores']);
    expect(getSlidesForWing('pb', 'norte')).toHaveLength(5);
    expect(getSlidesForWing('pb', 'sur')).toHaveLength(7);
    expect(getSlidesForWing('p2-p3', 'norte')).toHaveLength(5);
    expect(getSlidesForWing('p2-p3', 'sur')).toHaveLength(6);
    expect(getSlidesForWing('penthouse', 'norte')).toHaveLength(5);
    expect(getSlidesForWing('penthouse', 'sur')).toHaveLength(8);
    expect(getSlidesForWing('exteriores', 'general')).toHaveLength(9);
    expect(GALLERY_SLIDES.length).toBe(45);

    expect(getWingMeta('p2-p3', 'norte').totalArea).toBe('415,45 m²');
    expect(getWingMeta('penthouse', 'sur').totalArea).toBe('585,50 m²');
  });

  it('solo las imágenes generadas con IA van marcadas como ilustrativas', () => {
    const illustrative = GALLERY_SLIDES.filter((s) => s.illustrative).map((s) => s.id);
    expect(illustrative).toEqual([
      'pbs-cocina',
      'pbs-dormitorio',
      'ph-norte-cocina',
      'ph-norte-dormitorio',
      'ph-sur-cocina',
      'ph-sur-dormitorio',
    ]);
  });

  it('cada elemento de la galería debe contar con ficha técnica estructurada', () => {
    GALLERY_ITEMS.forEach((item) => {
      expect(item.id).toBeTruthy();
      expect(item.title).toBeTruthy();
      expect(item.subtitle).toBeTruthy();
      expect(item.cota).toBeTruthy();
      expect(item.orientation).toBeTruthy();
      expect(item.specs.length).toBeGreaterThanOrEqual(3);
    });
  });

  it('todos los renders de GALLERY_SLIDES y sus variantes .webp deben existir físicamente en public/', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const publicRoot = path.resolve(process.cwd(), 'public');

    for (const slide of GALLERY_SLIDES) {
      const rel = slide.image.replace(/^\/+/, '');
      const origPath = path.join(publicRoot, rel);
      const webpPath = origPath.replace(/\.(jpe?g|png)$/i, '.webp');
      expect(fs.existsSync(origPath), `Falta archivo original: ${slide.image}`).toBe(true);
      expect(fs.existsSync(webpPath), `Falta archivo WebP: ${webpPath}`).toBe(true);
    }
  });
});
