// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  ALTAMIRA_EXACT_COORDS,
  ALTAMIRA_GROUND_ELEVATION_MSL,
  GLB_TRUE_NORTH_CORRECTION_DEG,
  calculateMapCameraFromStudioAngles,
  normalizeDeg360,
  useMaps3DGeodeticConfig,
} from '../useMaps3DGeodeticConfig';

describe('useMaps3DGeodeticConfig', () => {
  it('normalizes arbitrary angles strictly into [0, 360)', () => {
    expect(normalizeDeg360(0)).toBe(0);
    expect(normalizeDeg360(-90)).toBe(270);
    expect(normalizeDeg360(-0.8)).toBe(359.2);
    expect(normalizeDeg360(360)).toBe(0);
    expect(normalizeDeg360(450)).toBe(90);
    expect(normalizeDeg360(Number.NaN)).toBe(0);
  });

  it('computes base map heading and tilt from Three.js Studio 3D spherical angles', () => {
    // Frontal South camera (rY = 0) looks straight toward Geographic North (-Z -> El Ávila)
    const lookingNorth = calculateMapCameraFromStudioAngles({
      rotationX: 0.2,
      rotationY: 0,
      zoom: 114,
    });
    expect(lookingNorth.heading).toBe(normalizeDeg360(GLB_TRUE_NORTH_CORRECTION_DEG));
    expect(lookingNorth.tilt).toBeGreaterThan(60);
    expect(lookingNorth.tilt).toBeLessThanOrEqual(76);

    // Top-down Studio view maps cleanly to 0° cenital tilt
    const cenital = calculateMapCameraFromStudioAngles({
      rotationX: 1.48,
      rotationY: 0,
      zoom: 135,
    });
    expect(cenital.tilt).toBe(0);
  });

  it('synchronizes GLB Y-up axes to Google Maps 3D ENU Z-up and True Geographic North', () => {
    const { result } = renderHook(() =>
      useMaps3DGeodeticConfig({
        cameraView: 'north',
        parcelCoords: ALTAMIRA_EXACT_COORDS,
      })
    );

    const { glbAxisSync, baseMapCamera, recommendedPreset } = result.current;

    expect(glbAxisSync.uprightTiltDeg).toBe(270);
    expect(glbAxisSync.baseModelOrientation).toEqual({
      heading: 359.2,
      tilt: 270,
      roll: 0,
    });
    expect(recommendedPreset).toBe('avila');
    expect(baseMapCamera.center).toEqual(ALTAMIRA_EXACT_COORDS);
    expect(baseMapCamera.heading).toBeGreaterThanOrEqual(0);
    expect(baseMapCamera.heading).toBeLessThan(360);
    expect(baseMapCamera.tilt).toBeGreaterThan(0);
    expect(baseMapCamera.tilt).toBeLessThanOrEqual(76);
  });

  it('switches cleanly to 0° cenital tilt and true north heading when cameraView is top', () => {
    const { result } = renderHook(() =>
      useMaps3DGeodeticConfig({
        cameraView: 'top',
      })
    );

    expect(result.current.recommendedPreset).toBe('top');
    expect(result.current.baseMapCamera.heading).toBe(0);
    expect(result.current.baseMapCamera.tilt).toBe(0);
  });

  it('anchors 3D camera presets to Altamira real MSL elevation and oblique 3D tilt', () => {
    const { result } = renderHook(() =>
      useMaps3DGeodeticConfig({
        cameraView: 'iso',
      })
    );

    expect(result.current.groundElevationMsl).toBe(ALTAMIRA_GROUND_ELEVATION_MSL);
    expect(result.current.buildingFocusAltitudeMsl).toBeCloseTo(944.6, 1);

    const avilaPreset = result.current.getPresetCameraTarget('avila');
    expect(avilaPreset.center.altitude).toBeGreaterThanOrEqual(ALTAMIRA_GROUND_ELEVATION_MSL);
    expect(avilaPreset.tilt).toBeGreaterThan(50);

    const penthousePreset = result.current.getPresetCameraTarget('penthouse');
    expect(penthousePreset.center.altitude).toBeGreaterThan(avilaPreset.center.altitude);
    expect(penthousePreset.tilt).toBeGreaterThan(50);
  });
});
