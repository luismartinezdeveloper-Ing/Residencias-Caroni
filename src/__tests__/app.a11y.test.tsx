// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent, screen } from '@testing-library/react';
import axe from 'axe-core';
import App from '../App';
import { useModalA11y } from '../hooks/useModalA11y';

/**
 * Auditoría de accesibilidad del diseño actual con axe-core (WCAG 2.2 AA y buenas prácticas).
 * axe no calcula contraste en jsdom, así que ese criterio se revisa aparte. El objetivo es que
 * las correcciones sean invisibles: etiquetas, roles y estructura, no cambios de aspecto.
 */

beforeAll(() => {
  class FakeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  (window as unknown as { IntersectionObserver: unknown }).IntersectionObserver = FakeObserver;
  (window as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeObserver;
  window.matchMedia =
    window.matchMedia ||
    ((query: string) =>
      ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) as unknown as MediaQueryList);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
  HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
  HTMLMediaElement.prototype.pause = vi.fn();
  HTMLMediaElement.prototype.load = vi.fn();
});

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  localStorage.clear();
  vi.unstubAllEnvs();
});

const OPTIONS = {
  runOnly: { type: 'tag' as const, values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  rules: { 'color-contrast': { enabled: false } },
};

function summarize(results: axe.AxeResults) {
  return results.violations.map((v) => ({
    id: v.id,
    impacto: v.impact,
    nodos: v.nodes.length,
    ejemplos: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' → ' + (n.html || '').slice(0, 110)),
  }));
}

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 60));
  });
}

describe('diseño actual · axe-core', () => {
  it('contacto abre una visita con etiquetas y sin código de invitación', async () => {
    const { container, findByRole, getByLabelText } = render(<App />);
    fireEvent.click(container.querySelector<HTMLElement>('#contacto button')!);
    const panel = await findByRole('dialog', { name: 'Solicitar visita privada' });
    for (const label of ['Nombre y apellido', 'Correo electrónico', 'Prefijo', 'Teléfono']) {
      expect(panel.contains(getByLabelText(label))).toBe(true);
    }
    expect(panel.querySelector('[name="code"]')).toBeNull();
    expect(summarize(await axe.run(panel, OPTIONS))).toEqual([]);
  });

  it.each(['', '000000000', '123?text=falso'])('omite WhatsApp con destino inválido: %s', (value) => {
    vi.stubEnv('VITE_WHATSAPP_NUMBER', value);
    const { container } = render(<App />);
    expect(container.querySelector('a[href*="wa.me"]')).toBeNull();
  });

  it.each([
    [undefined, '584143325493'],
    ['+12025550123', '12025550123'],
  ])('dirige WhatsApp al número comercial o su sustituto %s en el idioma activo', (value, expected) => {
    vi.stubEnv('VITE_WHATSAPP_NUMBER', value);
    const { container, getByText } = render(<App />);
    const link = container.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!;
    expect(link.pathname).toBe('/' + expected);
    expect(new URL(link.href).searchParams.get('text')).toContain('Hola');
    fireEvent.click(getByText('EN'));
    expect(new URL(link.href).searchParams.get('text')).toContain('Hello');
  });

  it('página principal', async () => {
    const { container } = render(<App />);
    await settle();
    const results = await axe.run(container, OPTIONS);
    // eslint-disable-next-line no-console
    console.log('AXE_PAGINA ' + JSON.stringify(summarize(results), null, 1));
    expect(summarize(results)).toEqual([]);
  }, 20000);

  it('puerta de acceso abierta (Maqueta 3D sin acreditar)', async () => {
    const { container } = render(<App />);
    await settle();
    const open = container.querySelector<HTMLElement>('button[title="Abrir Maqueta 3D Interactiva"]');
    expect(open).toBeTruthy();
    fireEvent.click(open!);
    await screen.findByRole('dialog', {}, { timeout: 5000 });
    const results = await axe.run(document.body, OPTIONS);
    // eslint-disable-next-line no-console
    console.log('AXE_PUERTA ' + JSON.stringify(summarize(results), null, 1));
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    expect(summarize(results)).toEqual([]);
  }, 20000);

  it('la puerta de acceso se cierra con Escape, devuelve el foco y libera el scroll', async () => {
    const { container } = render(<App />);
    await settle();
    const open = container.querySelector<HTMLElement>('button[title="Abrir Maqueta 3D Interactiva"]')!;
    open.focus();
    fireEvent.click(open);
    await screen.findByRole('dialog', {}, { timeout: 5000 });
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(document, { key: 'Escape' });
    await settle();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(open);
  });

  it('Tab y Mayús+Tab ignoran los controles de la vista inerte', () => {
    function Viewer() {
      const ref = useModalA11y<HTMLDivElement>(true, vi.fn());
      return <div ref={ref}>
        <button>Vista general</button>
        <button>Entorno 3D</button>
        <div inert><button>Girar</button></div>
      </div>;
    }
    render(<Viewer />);
    const [first, last] = screen.getAllByRole('button');
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('asesor (chat) abierto', async () => {
    const { container } = render(<App />);
    await settle();
    const open = container.querySelector<HTMLElement>('button[aria-label="Abrir Asesor"]');
    expect(open).toBeTruthy();
    fireEvent.click(open!);
    await screen.findByRole('dialog', {}, { timeout: 5000 });
    const results = await axe.run(document.body, OPTIONS);
    // eslint-disable-next-line no-console
    console.log('AXE_CHAT ' + JSON.stringify(summarize(results), null, 1));
    expect(summarize(results)).toEqual([]);
  });
});
