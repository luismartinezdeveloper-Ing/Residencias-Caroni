import { describe, expect, it } from 'vitest';
import * as THREE from '../three';
import { createArchitecturalPbrShaderController } from '../ArchitecturalPbrShaders';

function createMockThreeShader() {
  return {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: `
      #include <common>
      void main() {
        #include <begin_vertex>
        #include <worldpos_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      void main() {
        #include <color_fragment>
        #include <roughnessmap_fragment>
        #include <emissivemap_fragment>
      }
    `,
  };
}

describe('ArchitecturalPbrShaders', () => {
  it('injects world-space marble veining and roughness modulation via onBeforeCompile', () => {
    const controller = createArchitecturalPbrShaderController();
    const mat = new THREE.MeshStandardMaterial({ color: 0xe4e2dc, roughness: 0.72 });

    controller.applyMarbleShader(mat, 'travertine');

    expect(mat.customProgramCacheKey()).toBe('caroni-pbr-marble-travertine-v1');
    expect(mat.roughness).toBeLessThanOrEqual(0.56);

    const mockShader = createMockThreeShader();
    mat.onBeforeCompile(mockShader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0], {} as THREE.WebGLRenderer);

    expect(mockShader.uniforms.uSolarWarmth).toBe(controller.uniforms.uSolarWarmth);
    expect(mockShader.vertexShader).toContain('varying vec3 vCaroniWorldPos;');
    expect(mockShader.fragmentShader).toContain('primaryVein');
    expect(mockShader.fragmentShader).toContain('roughnessFactor = clamp');
  });

  it('injects Schlick Fresnel reflection and stratified interior warm glow for architectural glass', () => {
    const controller = createArchitecturalPbrShaderController();
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x6e8b98,
      transparent: true,
      opacity: 0.34,
      roughness: 0.03,
    });

    controller.applyReflectiveGlassShader(glassMat, 'curtainWall');
    expect(glassMat.customProgramCacheKey()).toBe('caroni-pbr-glass-curtainwall-v1');

    const mockShader = createMockThreeShader();
    glassMat.onBeforeCompile(
      mockShader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0],
      {} as THREE.WebGLRenderer
    );

    expect(mockShader.uniforms.uSkyZenith).toBe(controller.uniforms.uSkyZenith);
    expect(mockShader.uniforms.uInteriorGlow).toBe(controller.uniforms.uInteriorGlow);
    expect(mockShader.fragmentShader).toContain('float fresnel =');
    expect(mockShader.fragmentShader).toContain('totalEmissiveRadiance +=');
  });

  it('injects world-space exposed concrete mineral fBm, soffit shading, and roughness micro-variation', () => {
    const controller = createArchitecturalPbrShaderController();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xcec9bf, roughness: 0.8 });

    controller.applyExposedConcreteShader(concreteMat);
    expect(concreteMat.customProgramCacheKey()).toBe('caroni-pbr-concrete-obralimpia-v1');

    const mockShader = createMockThreeShader();
    concreteMat.onBeforeCompile(
      mockShader as unknown as Parameters<THREE.Material['onBeforeCompile']>[0],
      {} as THREE.WebGLRenderer
    );

    expect(mockShader.fragmentShader).toContain('macroCloud');
    expect(mockShader.fragmentShader).toContain('soffitShade');
    expect(mockShader.fragmentShader).toContain('trowelSmooth');
  });

  it('synchronizes shared solar uniforms smoothly across morning, golden, and night modes', () => {
    const controller = createArchitecturalPbrShaderController();

    controller.syncSolarMode('golden', 1.0);
    expect(controller.uniforms.uSolarWarmth.value).toBeCloseTo(0.95, 2);
    expect(controller.uniforms.uInteriorGlow.value).toBeCloseTo(0.36, 2);

    controller.syncSolarMode('night', 1.0);
    expect(controller.uniforms.uSolarWarmth.value).toBeCloseTo(-0.45, 2);
    expect(controller.uniforms.uInteriorGlow.value).toBeCloseTo(0.72, 2);

    controller.syncSolarMode('morning', 1.0);
    expect(controller.uniforms.uSolarWarmth.value).toBeCloseTo(0.15, 2);
    expect(controller.uniforms.uInteriorGlow.value).toBeCloseTo(0.14, 2);
  });
});
