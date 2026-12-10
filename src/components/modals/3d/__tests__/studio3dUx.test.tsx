// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import { MESSAGES } from '../../../../i18n/messages';
import { UNITS_DATA } from '../../../../data/brandData';
import { StudioUnitInspectorCard } from '../StudioUnitInspectorCard';
import { Studio3DHeader } from '../Studio3DHeader';
import { Studio2DFloorPlanOverlay } from '../Studio3DOverlays';
import { FloorPlanSchema } from '../../../ui/drawings/FloorPlanSchema';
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

  it('StudioUnitInspectorCard expone las 8 residencias y dispara foco, aislamiento, plano y visita', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    const onSelectUnitAndFocus = vi.fn();
    const onToggleIsolateLevel = vi.fn();
    const onSwitchToFloorPlan = vi.fn();
    const onRequestVisit = vi.fn();

    const { getAllByRole, getByText } = renderWithIntl(
      'es',
      <StudioUnitInspectorCard
        selectedUnit={UNITS_DATA[0]}
        activeFloorFilter="ALL"
        onSelectUnitAndFocus={onSelectUnitAndFocus}
        onToggleIsolateLevel={onToggleIsolateLevel}
        onSwitchToFloorPlan={onSwitchToFloorPlan}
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

    fireEvent.click(getByText('Plano 2D'));
    expect(onSwitchToFloorPlan).toHaveBeenCalled();

    fireEvent.click(getByText('Agendar visita'));
    expect(onRequestVisit).toHaveBeenCalledWith(UNITS_DATA[0]);
  });

  it('Studio3DHeader traduce pestañas a EN y no renderiza controles solares en la barra superior', () => {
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
    expect(queryByText('By Levels')).toBeTruthy();
    expect(queryByText('2D Plans')).toBeTruthy();
    expect(queryByText('3D Surroundings')).toBeTruthy();
    expect(queryByText('DAY')).toBeNull();

    rerender(
      <IntlProvider locale="en" messages={MESSAGES.en}>
        <Studio3DHeader viewMode="floorplan" {...baseProps} />
      </IntlProvider>
    );
    expect(queryByText('DAY')).toBeNull();

    rerender(
      <IntlProvider locale="en" messages={MESSAGES.en}>
        <Studio3DHeader viewMode="maps3d" {...baseProps} />
      </IntlProvider>
    );
    expect(queryByText('SUNSET')).toBeNull();

    rerender(
      <IntlProvider locale="en" messages={MESSAGES.en}>
        <Studio3DHeader viewMode="maps3d" onlyMaps3D {...baseProps} />
      </IntlProvider>
    );
    expect(queryByText('3D Surroundings')).toBeTruthy();
    expect(queryByText('Overview')).toBeNull();
    expect(queryByText('By Levels')).toBeNull();
    expect(queryByText('2D Plans')).toBeNull();
  });

  it('Studio2DFloorPlanOverlay permite cambiar entre las 8 residencias y localiza FloorPlanSchema', () => {
    const onSelectUnit = vi.fn();
    const onChangePlanType = vi.fn();
    const jardinNorte = UNITS_DATA.find((u) => u.id === 'jardin-norte')!;

    const { getByText } = renderWithIntl(
      'en',
      <Studio2DFloorPlanOverlay
        selectedUnit={jardinNorte}
        onSelectUnit={onSelectUnit}
        planType="Social"
        onChangePlanType={onChangePlanType}
      />
    );

    fireEvent.click(getByText('Mirador Norte'));
    expect(onSelectUnit).toHaveBeenCalledWith(expect.objectContaining({ id: 'mirador-norte' }));
    expect(onChangePlanType).toHaveBeenCalledWith('Social');
    expect(getByText(/Ground Floor \(North\)/i)).toBeTruthy();
  });

  it('FloorPlanSchema renderiza correctamente en ES y EN', () => {
    const { getByText, rerender } = renderWithIntl(
      'es',
      <FloorPlanSchema typology="Mirador" orientation="Sur" planType="Social" />
    );
    expect(getByText(/Planta Principal de Coronación \(Sur\)/i)).toBeTruthy();

    rerender(
      <IntlProvider locale="en" messages={MESSAGES.en}>
        <FloorPlanSchema typology="Mirador" orientation="Sur" planType="Social" />
      </IntlProvider>
    );
    expect(getByText(/Crown Social Level \(South\)/i)).toBeTruthy();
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
