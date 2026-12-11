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
import {
  DEFAULT_CALIBRATION,
  computeCalibratedModelPosition,
  computeEntryFocusCameras,
} from '../maps3dSiteData';
import {
  CONSTRUCTION_FINISHING_MS,
  CONSTRUCTION_LEVELS,
  CONSTRUCTION_SITE_PREP_MS,
  CONSTRUCTION_STRUCTURE_MS,
  buildConstructionPlumbLines,
  buildConstructionSlabPolygon,
  computeConstructionSnapshot,
} from '../maps3dConstruction';
import { Maps3DConstructionOverlay } from '../Maps3DConstructionOverlay';
import { ALTAMIRA_EXACT_COORDS } from '../../../../hooks/useMaps3DGeodeticConfig';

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

  it('computeCalibratedModelPosition aplica desplazamientos N/S y E/O sobre las coordenadas de Altamira', () => {
    const basePos = computeCalibratedModelPosition(DEFAULT_CALIBRATION, ALTAMIRA_EXACT_COORDS);
    expect(basePos.lat).toBeCloseTo(ALTAMIRA_EXACT_COORDS.lat, 7);
    expect(basePos.lng).toBeCloseTo(ALTAMIRA_EXACT_COORDS.lng, 7);
    expect(basePos.altitude).toBe(DEFAULT_CALIBRATION.altitudeOffset);

    const nudged = computeCalibratedModelPosition(
      { offsetNorthMeters: 15, offsetEastMeters: -10, altitudeOffset: -3.5 },
      ALTAMIRA_EXACT_COORDS
    );
    expect(nudged.lat).toBeGreaterThan(ALTAMIRA_EXACT_COORDS.lat);
    expect(nudged.lng).toBeLessThan(ALTAMIRA_EXACT_COORDS.lng);
    expect(nudged.altitude).toBe(-3.5);
  });

  it('computeEntryFocusCameras genera aproximación elevada y enfoque final centrado en el modelo', () => {
    const pos = computeCalibratedModelPosition(
      { offsetNorthMeters: 8, offsetEastMeters: 4, altitudeOffset: -4.15 },
      ALTAMIRA_EXACT_COORDS
    );
    const plan = computeEntryFocusCameras(pos, 944.6);

    expect(plan.approachCamera.center).toEqual({ lat: pos.lat, lng: pos.lng, altitude: 944.6 });
    expect(plan.focusCamera.center).toEqual({ lat: pos.lat, lng: pos.lng, altitude: 944.6 });
    expect(plan.approachCamera.range).toBeGreaterThan(plan.focusCamera.range);
    expect(plan.approachCamera.tilt).toBeLessThan(plan.focusCamera.tilt);
    expect(plan.durationMillis).toBeGreaterThanOrEqual(1500);
  });

  it('computeConstructionSnapshot recorre replanteo, 5 niveles, espera elástica, acabados y entrega', () => {
    const prep = computeConstructionSnapshot(350, null, false, 26.8);
    expect(prep.stage).toBe('site_prep');
    expect(prep.visibleLevelsCount).toBe(0);
    expect(prep.waitingForModel).toBe(false);

    const midStructure = computeConstructionSnapshot(
      CONSTRUCTION_SITE_PREP_MS + CONSTRUCTION_STRUCTURE_MS * 0.55,
      null,
      false,
      26.8
    );
    expect(midStructure.stage).toBe('structure');
    expect(midStructure.visibleLevelsCount).toBeGreaterThanOrEqual(2);
    expect(midStructure.visibleLevelsCount).toBeLessThanOrEqual(CONSTRUCTION_LEVELS.length);

    // Si el .glb aún está descargando al completar las 5 plantas, sostiene suavemente la coronación
    const hold = computeConstructionSnapshot(
      CONSTRUCTION_SITE_PREP_MS + CONSTRUCTION_STRUCTURE_MS + 1200,
      null,
      false,
      26.8
    );
    expect(hold.stage).toBe('structure');
    expect(hold.visibleLevelsCount).toBe(CONSTRUCTION_LEVELS.length);
    expect(hold.waitingForModel).toBe(true);

    const finishing = computeConstructionSnapshot(
      CONSTRUCTION_SITE_PREP_MS + CONSTRUCTION_STRUCTURE_MS + 600,
      CONSTRUCTION_FINISHING_MS * 0.5,
      true,
      26.8
    );
    expect(finishing.stage).toBe('finishing');
    expect(finishing.finishingRatio).toBeGreaterThan(0.5);
    expect(finishing.finishingRatio).toBeLessThan(1);

    const completed = computeConstructionSnapshot(
      CONSTRUCTION_SITE_PREP_MS + CONSTRUCTION_STRUCTURE_MS + CONSTRUCTION_FINISHING_MS,
      CONSTRUCTION_FINISHING_MS,
      true,
      26.8
    );
    expect(completed.stage).toBe('completed');
    expect(completed.progressPercent).toBe(100);
    expect(completed.currentElevationM).toBe(26.8);
  });

  it('buildConstructionSlabPolygon y buildConstructionPlumbLines generan geometría cerrada y 4 plomadas verticales', () => {
    const slab = buildConstructionSlabPolygon(
      ALTAMIRA_EXACT_COORDS.lat,
      ALTAMIRA_EXACT_COORDS.lng,
      0.86,
      15,
      0.74,
      13.2
    );
    expect(slab.length).toBeGreaterThan(4);
    expect(slab[0]).toEqual(slab[slab.length - 1]);
    expect(slab.every((pt) => pt.altitude === 13.2)).toBe(true);

    const plumbs = buildConstructionPlumbLines(
      ALTAMIRA_EXACT_COORDS.lat,
      ALTAMIRA_EXACT_COORDS.lng,
      0.86,
      15,
      0.78,
      24
    );
    expect(plumbs).toHaveLength(4);
    for (const line of plumbs) {
      expect(line).toHaveLength(2);
      expect(line[0].altitude).toBeCloseTo(0.2, 2);
      expect(line[1].altitude).toBe(24);
      expect(line[0].lat).toBe(line[1].lat);
      expect(line[0].lng).toBe(line[1].lng);
    }
  });

  it('Maps3DConstructionOverlay muestra fase, cota y dispara onSkip en ES y EN', () => {
    const onSkip = vi.fn();
    const { getByText, rerender } = renderWithIntl(
      'es',
      <Maps3DConstructionOverlay
        stage="structure"
        visibleLevelsCount={3}
        currentElevationM={13.2}
        progressPercent={54}
        waitingForModel={false}
        showCompletedNotice={false}
        onSkip={onSkip}
      />
    );

    expect(getByText(/Alzado estructural por niveles/i)).toBeTruthy();
    expect(getByText(/\+13\.2 m/)).toBeTruthy();
    fireEvent.click(getByText('Omitir'));
    expect(onSkip).toHaveBeenCalledTimes(1);

    rerender(
      <IntlProvider locale="en" messages={MESSAGES.en}>
        <Maps3DConstructionOverlay
          stage="completed"
          visibleLevelsCount={5}
          currentElevationM={26.8}
          progressPercent={100}
          waitingForModel={false}
          showCompletedNotice={true}
          onSkip={onSkip}
        />
      </IntlProvider>
    );
    expect(getByText(/Construction complete/i)).toBeTruthy();
  });
});

