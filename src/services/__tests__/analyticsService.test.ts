// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  trackConversionEvent,
  trackResidenceStep,
  getFunnelSummary,
  clearLocalAnalyticsFunnel,
} from '../analyticsService';

describe('analyticsService', () => {
  beforeEach(() => {
    clearLocalAnalyticsFunnel();
    window.gtag = undefined;
    window.plausible = undefined;
  });

  it('registra eventos del embudo en localStorage y calcula el resumen', () => {
    trackConversionEvent('page_view', { locale: 'es' });
    trackConversionEvent('lead_gate_open', { unitId: 'jardin-norte', mode: 'assembled' });
    trackConversionEvent('lead_gate_submit', { typology: 'Jardín' });

    const summary = getFunnelSummary();
    expect(summary.page_view).toBe(1);
    expect(summary.lead_gate_open).toBe(1);
    expect(summary.lead_gate_submit).toBe(1);
  });

  it('elimina campos PII (email, phone, name, token) de las propiedades almacenadas', () => {
    trackConversionEvent('lead_gate_submit', {
      typology: 'Mirador',
      email: 'secreto@correo.com',
      phone: '+584121234567',
      fullName: 'Persona Privada',
      vipCode: 'CARONI-VIP-1',
    });

    const raw = window.localStorage.getItem('caroni_analytics_funnel') || '';
    expect(raw).toContain('Mirador');
    expect(raw).not.toContain('secreto@correo.com');
    expect(raw).not.toContain('+584121234567');
    expect(raw).not.toContain('Persona Privada');
    expect(raw).not.toContain('CARONI-VIP-1');
  });

  it('cuenta cada paso una vez por página aunque se comparen fichas o cambie el idioma', () => {
    window.plausible = vi.fn();
    trackResidenceStep('residence_engaged', 'es', 'jardin-norte');
    trackResidenceStep('catalog_view', 'es');
    trackResidenceStep('residence_engaged', 'es', 'mirador-sur');
    trackResidenceStep('residence_visit_open', 'en', 'mirador-sur');
    trackResidenceStep('residence_visit_open', 'en', 'mirador-sur');
    trackResidenceStep('residence_visit_requested', 'en', 'mirador-sur');
    expect(getFunnelSummary()).toEqual({
      catalog_view: 1, residence_engaged: 1, residence_visit_open: 1, residence_visit_requested: 1,
    });
    expect(window.plausible).toHaveBeenCalledTimes(4);
    expect(window.plausible).toHaveBeenLastCalledWith('residence_visit_requested', {
      props: { locale: 'en', unitId: 'mirador-sur' },
    });
  });

  it('el bloqueo del almacenamiento local no impide completar el recorrido', () => {
    const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage disabled', 'SecurityError');
    });
    try {
      window.plausible = vi.fn();
      trackResidenceStep('catalog_view', 'es');
      expect(window.plausible).toHaveBeenCalledOnce();
      expect(getFunnelSummary()).toEqual({});
    } finally {
      storage.mockRestore();
    }
  });

  it('respeta navigator.doNotTrack cuando está activo en "1"', () => {
    Object.defineProperty(navigator, 'doNotTrack', {
      value: '1',
      configurable: true,
    });

    window.plausible = vi.fn();
    trackResidenceStep('residence_visit_open', 'es', 'mirador-sur');
    trackConversionEvent('cta_schedule_click', { location: 'cta_section' });
    expect(window.plausible).not.toHaveBeenCalled();
    expect(getFunnelSummary()).toEqual({});

    Object.defineProperty(navigator, 'doNotTrack', {
      value: null,
      configurable: true,
    });
  });
});
