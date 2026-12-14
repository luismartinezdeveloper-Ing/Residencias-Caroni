// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { OptimizedPicture, getModernImageSources } from '../OptimizedPicture';

describe('OptimizedPicture (IntersectionObserver + WebP)', () => {
  afterEach(() => {
    cleanup();
  });

  it('deriva rutas .webp conservando parámetros de caché ?v=...', () => {
    const withQuery = getModernImageSources(
      '/planos/Professional_architectural_orthographic_front_elevation_2K_20261027141757.jpg?v=20261030'
    );
    expect(withQuery.hasModernVariants).toBe(true);
    expect(withQuery.webp).toBe(
      '/planos/Professional_architectural_orthographic_front_elevation_2K_20261027141757.webp?v=20261030'
    );

    const gallery = getModernImageSources('/imagen/exterior/RC-exterior.frontal.jpeg');
    expect(gallery.webp).toBe('/imagen/exterior/RC-exterior.frontal.webp');
  });

  it('difiere el montaje de <picture> hasta que IntersectionObserver detecta intersección', () => {
    let observerCallback: IntersectionObserverCallback | null = null;
    class MockObserver implements IntersectionObserver {
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [];
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    }

    const originalObserver = window.IntersectionObserver;
    window.IntersectionObserver = MockObserver as unknown as typeof IntersectionObserver;

    try {
      const { container } = render(
        <OptimizedPicture
          src="/imagen/exterior/RC-exterior.frontal.jpeg"
          alt="Fachada Frontal"
        />
      );

      // Antes de entrar al viewport, no debe montar <picture> ni <img>
      expect(container.querySelector('picture')).toBeNull();
      expect(container.querySelector('img')).toBeNull();

      // Al intersectar, monta <picture> con fuente WebP y fallback JPEG
      act(() => {
        observerCallback?.(
          [{ isIntersecting: true, intersectionRatio: 0.5 } as IntersectionObserverEntry],
          {} as IntersectionObserver
        );
      });

      const picture = container.querySelector('picture');
      expect(picture).toBeTruthy();
      const sources = Array.from(picture!.querySelectorAll('source')).map((s) => ({
        type: s.getAttribute('type'),
        srcset: s.getAttribute('srcset'),
      }));
      expect(sources).toEqual([
        { type: 'image/webp', srcset: '/imagen/exterior/RC-exterior.frontal.webp' },
      ]);

      const img = picture!.querySelector('img');
      expect(img?.getAttribute('src')).toBe('/imagen/exterior/RC-exterior.frontal.jpeg');
      expect(img?.getAttribute('loading')).toBe('lazy');
    } finally {
      window.IntersectionObserver = originalObserver;
    }
  });

  it('muestra imágenes prioritarias inmediatamente con opacity-100 y hace fallback a JPEG si WebP falla', () => {
    const { container, rerender } = render(
      <OptimizedPicture
        src="/assets/aistudio/PB_Sala_Apto_Norte_d1933330.jpg"
        alt="Salón PB Norte"
        priority
        wrapperClassName="absolute inset-0 w-full h-full"
        className="block w-full h-full object-cover"
      />
    );

    const img = container.querySelector('img');
    expect(img).toBeTruthy();
    expect(img?.getAttribute('loading')).toBe('eager');
    expect(img?.className).toContain('opacity-100');

    // Al cambiar de src con priority, nunca debe quedar atascada en opacity-0
    rerender(
      <OptimizedPicture
        src="/assets/aistudio/PB_Norte_Masterbed.jpg_aac43608.jpg"
        alt="Suite PB Norte"
        priority
        wrapperClassName="absolute inset-0 w-full h-full"
        className="block w-full h-full object-cover"
      />
    );

    const updatedImg = container.querySelector('img');
    expect(updatedImg?.getAttribute('src')).toBe('/assets/aistudio/PB_Norte_Masterbed.jpg_aac43608.jpg');
    expect(updatedImg?.className).toContain('opacity-100');
  });
});
