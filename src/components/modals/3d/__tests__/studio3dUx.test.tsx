// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MESSAGES } from '../../../../i18n/messages';
import { UNITS_DATA } from '../../../../data/brandData';
import { StudioUnitInspectorCard } from '../StudioUnitInspectorCard';
import { Studio3DHeader } from '../Studio3DHeader';
import { STUDIO_GUIDED_TOUR_STOPS } from '../studioWorkspace';

function renderWithIntl(locale: 'es' | 'en', ui: React.ReactElement) {
  return render(
    <IntlProvider locale={locale} messages={MESSAGES[locale]}>
      {ui}
    </IntlProvider>
  );
}

describe('Studio 3D P0/P1/P2 UX & i18n', () => {
  afterEach(() => {
    cleanup();
  });

  it('StudioUnitInspectorCard expone las 8 residencias y dispara foco, aislamiento y visita, sin Plano 2D', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    const onSelectUnitAndFocus = vi.fn();
    const onToggleIsolateLevel = vi.fn();
    const onRequestVisit = vi.fn();

    const { getAllByRole, getByText, queryByText } = renderWithIntl(
      'es',
      <StudioUnitInspectorCard
        selectedUnit={UNITS_DATA[0]}
        activeFloorFilter="ALL"
        onSelectUnitAndFocus={onSelectUnitAndFocus}
        onToggleIsolateLevel={onToggleIsolateLevel}
        onRequestVisit={onRequestVisit}
      />
    );

    const northButtons = getAllByRole('button', { name: 'Norte' });
    const southButtons = getAllByRole('button', { name: 'Sur' });
    expect(northButtons).toHaveLength(4);
    expect(southButtons).toHaveLength(4);

    fireEvent.click(southButtons[0]); // mirador-sur (top row)
    expect(onSelectUnitAndFocus).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mirador-sur' })
    );

    fireEvent.click(getByText('Aislar nivel'));
    expect(onToggleIsolateLevel).toHaveBeenCalledWith(UNITS_DATA[0]);

    expect(queryByText('Plano 2D')).toBeNull();

    fireEvent.click(getByText('Agendar visita'));
    expect(onRequestVisit).toHaveBeenCalledWith(UNITS_DATA[0]);
  });

  it('Studio3DHeader traduce pestañas a EN, sin Por niveles ni Planos 2D, y sin controles solares arriba', () => {
    const baseProps = {
      onSelectViewMode: vi.fn(),
      isVoiceListening: false,
      isVoiceSupported: false,
      voiceFeedback: null,
      lastVoiceCommand: null,
      onToggleVoiceControl: vi.fn(),
      isAvilaDebug: false,
      onToggleAvilaDebug: vi.fn(),
      isFullscreen: false,
      onToggleFullscreen: vi.fn(),
      onClose: vi.fn(),
    };

    const { queryByText, rerender } = renderWithIntl(
      'en',
      <Studio3DHeader viewMode="assembled" {...baseProps} />
    );
    expect(queryByText('Overview')).toBeTruthy();
    expect(queryByText('By Levels')).toBeNull();
    expect(queryByText('2D Plans')).toBeNull();
    expect(queryByText('3D Surroundings')).toBeTruthy();
    expect(queryByText('DAY')).toBeNull();

    rerender(
      <IntlProvider locale="en" messages={MESSAGES.en}>
        <Studio3DHeader viewMode="maps3d" {...baseProps} />
      </IntlProvider>
    );
    expect(queryByText('SUNSET')).toBeNull();
  });

  it('STUDIO_GUIDED_TOUR_STOPS mantiene 4 paradas válidas y coherentes', () => {
    expect(STUDIO_GUIDED_TOUR_STOPS).toHaveLength(4);
    for (const stop of STUDIO_GUIDED_TOUR_STOPS) {
      const titleKey = `studio3d.tour.stop.${stop.id}.title` as keyof typeof MESSAGES.es;
      const subKey = `studio3d.tour.stop.${stop.id}.sub` as keyof typeof MESSAGES.es;
      const descKey = `studio3d.tour.stop.${stop.id}.desc` as keyof typeof MESSAGES.es;
      expect(MESSAGES.es[titleKey]).toBeTruthy();
      expect(MESSAGES.en[titleKey]).toBeTruthy();
      expect(MESSAGES.es[subKey]).toBeTruthy();
      expect(MESSAGES.en[subKey]).toBeTruthy();
      expect(MESSAGES.es[descKey]).toBeTruthy();
      expect(MESSAGES.en[descKey]).toBeTruthy();
      if (stop.unitId) {
        expect(UNITS_DATA.some((u) => u.id === stop.unitId)).toBe(true);
      }
    }
  });
});
