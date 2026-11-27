/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — SHADERS PBR ARQUITECTÓNICOS (GLSL · onBeforeCompile)
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Extiende los materiales físicamente basados de Three.js (`MeshStandardMaterial`
 * y `MeshPhysicalMaterial`) mediante `onBeforeCompile` para preservar sombras
 * PCF, mapa de entorno PMREM (IBL) y ACESFilmicToneMapping mientras inyecta:
 *
 *  1. Mármol / Travertino Arquitectónico (`applyArchitecturalMarblePbrShader`):
 *     - Veteado mineral 3D en espacio mundo (sin repetición de mosaico)
 *     - Modulación física de rugosidad (cuerpo calcáreo pulido vs. vetas porosas)
 *     - Micro-brillo cristalino dependiente del ángulo de visión
 *
 *  2. Vidrio Arquitectónico Reflejante Low-E (`applyReflectiveGlassPbrShader`):
 *     - Reflexión física Schlick Fresnel calibrada al cielo de Caracas y El Ávila
 *     - Profundidad interior estratificada por niveles con calidez 2850K en atardecer/noche
 *     - Opacidad física dependiente de Fresnel (nítido incluso sin multi-pass transmission)
 *
 *  3. Concreto Visto en Obra Limpia (`applyExposedConcretePbrShader`):
 *     - Veladuras minerales 3D triplanares en espacio mundo + micro-agregado
 *     - Oclusión ambiental sutil en basamento y voladizos inferiores
 *     - Variación física de rugosidad mate-satinada de encofrado arquitectónico
 * ============================================================================
 */

import * as THREE from './three';
import type { SolarTimeMode } from './ArchitecturalScene';

export interface ArchitecturalPbrShaderUniforms {
  uSolarWarmth: { value: number };
  uInteriorGlow: { value: number };
  uSkyZenith: { value: THREE.Color };
  uSkyHorizon: { value: THREE.Color };
  uSunBounce: { value: THREE.Color };
  uInteriorLightColor: { value: THREE.Color };
}

export interface ArchitecturalPbrShaderController {
  uniforms: ArchitecturalPbrShaderUniforms;
  applyMarbleShader: (
    material: THREE.MeshStandardMaterial,
    variant?: 'travertine' | 'granite'
  ) => void;
  applyReflectiveGlassShader: (
    material: THREE.MeshPhysicalMaterial,
    variant?: 'curtainWall' | 'balcony'
  ) => void;
  applyExposedConcreteShader: (material: THREE.MeshStandardMaterial) => void;
  applyPoolWaterShader: (material: THREE.MeshPhysicalMaterial) => void;
  syncSolarMode: (mode: SolarTimeMode, factor: number) => void;
}

/**
 * Funciones GLSL compactas y libres de ramificaciones (hash 3D + noise + fBm 3 octavas)
 * para generar detalle mineral en espacio mundo sin artefactos de repetición UV.
 */
const GLSL_WORLD_NOISE_LIB = /* glsl */ `
float caroniHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float caroniNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = caroniHash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = caroniHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = caroniHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = caroniHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = caroniHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = caroniHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = caroniHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = caroniHash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float caroniFbm3(vec3 p) {
  float value = 0.0;
  float amp = 0.54;
  value += amp * caroniNoise3(p);
  p = p * 2.04 + vec3(17.1, 31.7, 11.3);
  amp *= 0.5;
  value += amp * caroniNoise3(p);
  p = p * 2.03 + vec3(23.4, 13.9, 29.2);
  amp *= 0.5;
  value += amp * caroniNoise3(p);
  return value;
}
`;

const VERTEX_WORLD_VARYINGS_DECL = /* glsl */ `
varying vec3 vCaroniWorldPos;
varying vec3 vCaroniWorldNormal;
`;

const VERTEX_WORLD_VARYINGS_ASSIGN = /* glsl */ `
#include <worldpos_vertex>
vec4 caroniWp = modelMatrix * vec4(transformed, 1.0);
vCaroniWorldPos = caroniWp.xyz;
vCaroniWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
`;

// Colores pre-alojados a nivel de módulo (cero GC por fotograma)
const SKY_ZENITH_MORNING = new THREE.Color(0x4b89c8);
const SKY_ZENITH_GOLDEN = new THREE.Color(0x52648c);
const SKY_ZENITH_NIGHT = new THREE.Color(0x0b1526);

const SKY_HORIZON_MORNING = new THREE.Color(0xc9dff0);
const SKY_HORIZON_GOLDEN = new THREE.Color(0xe9a068);
const SKY_HORIZON_NIGHT = new THREE.Color(0x1a2a42);

const SUN_BOUNCE_MORNING = new THREE.Color(0x5b7054); // Reflejo verde/cálido del piedemonte El Ávila
const SUN_BOUNCE_GOLDEN = new THREE.Color(0x8e5c3e);
const SUN_BOUNCE_NIGHT = new THREE.Color(0x141d28);

const INTERIOR_LIGHT_MORNING = new THREE.Color(0xfff1dc);
const INTERIOR_LIGHT_GOLDEN = new THREE.Color(0xffca82);
const INTERIOR_LIGHT_NIGHT = new THREE.Color(0xffbe6b);

function injectWorldVaryings(vertexShader: string): string {
  const withDecls = vertexShader.replace(
    '#include <common>',
    `#include <common>\n${VERTEX_WORLD_VARYINGS_DECL}`
  );
  return withDecls.replace('#include <worldpos_vertex>', VERTEX_WORLD_VARYINGS_ASSIGN);
}

/**
 * Crea el controlador de shaders PBR arquitectónicos compartido entre todos los
 * materiales de Residencias Caroní (un solo set de uniforms reactivos al sol).
 */
export function createArchitecturalPbrShaderController(): ArchitecturalPbrShaderController {
  const uniforms: ArchitecturalPbrShaderUniforms = {
    uSolarWarmth: { value: 0.15 },
    uInteriorGlow: { value: 0.16 },
    uSkyZenith: { value: SKY_ZENITH_MORNING.clone() },
    uSkyHorizon: { value: SKY_HORIZON_MORNING.clone() },
    uSunBounce: { value: SUN_BOUNCE_MORNING.clone() },
    uInteriorLightColor: { value: INTERIOR_LIGHT_MORNING.clone() },
  };

  /**
   * 1) SHADER PBR DE MÁRMOL / TRAVERTINO ARQUITECTÓNICO
   * Añade vetas minerales continuas 3D en espacio mundo, contraste de pulido
   * calcáreo vs. porosidad de veta y brillo cristalino rasante.
   */
  const applyMarbleShader = (
    material: THREE.MeshStandardMaterial,
    variant: 'travertine' | 'granite' = 'travertine'
  ): void => {
    const isTravertine = variant === 'travertine';
    const cacheKey = isTravertine
      ? 'caroni-pbr-marble-travertine-v1'
      : 'caroni-pbr-marble-granite-v1';

    if (material.userData?.caroniPbrShaderKey === cacheKey) return;
    material.userData = {
      ...(material.userData || {}),
      caroniPbrShaderKey: cacheKey,
    };

    // Calibración base de acabado mineral satinado-pulido
    material.roughness = isTravertine ? Math.min(material.roughness, 0.56) : Math.min(material.roughness, 0.48);
    material.metalness = Math.max(material.metalness, 0.04);

    material.customProgramCacheKey = () => cacheKey;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSolarWarmth = uniforms.uSolarWarmth;
      shader.uniforms.uMarbleVeinStrength = { value: isTravertine ? 0.34 : 0.24 };
      shader.uniforms.uMarblePolishDelta = { value: isTravertine ? 0.24 : 0.2 };

      shader.vertexShader = injectWorldVaryings(shader.vertexShader);

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
varying vec3 vCaroniWorldPos;
varying vec3 vCaroniWorldNormal;
uniform float uSolarWarmth;
uniform float uMarbleVeinStrength;
uniform float uMarblePolishDelta;
${GLSL_WORLD_NOISE_LIB}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // Coordenadas en espacio mundo escaladas para estratos de mármol/travertino continuo
  vec3 mPos = vCaroniWorldPos * vec3(0.42, 0.68, 0.42);
  float warp = caroniFbm3(mPos * 1.15);
  float fineNoise = caroniNoise3(vCaroniWorldPos * 3.8);

  // Veta principal orgánica (estilo Calacatta / Travertino romano)
  float veinWave = sin(mPos.x * 2.1 + mPos.z * 1.65 + mPos.y * 1.1 + warp * 6.4);
  float primaryVein = pow(1.0 - abs(veinWave), 5.5);

  // Veta capilar secundaria dorada/mineral
  float subWave = sin(mPos.x * 4.4 - mPos.z * 3.2 + warp * 9.5);
  float hairlineVein = pow(1.0 - abs(subWave), 9.0);

  // Colores de veta calibrados a la paleta institucional cálida (piedra + bronce suave)
  vec3 veinDark = mix(vec3(0.42, 0.39, 0.35), vec3(0.50, 0.41, 0.31), clamp(uSolarWarmth, 0.0, 1.0));
  vec3 veinGold = vec3(0.76, 0.66, 0.50);

  // Veladura cristalina sutil del cuerpo mineral
  float calciteCloud = (warp - 0.5) * 0.09 + (fineNoise - 0.5) * 0.04;
  diffuseColor.rgb *= (1.0 + calciteCloud);
  diffuseColor.rgb = mix(diffuseColor.rgb, veinDark, clamp(primaryVein * uMarbleVeinStrength, 0.0, 0.42));
  diffuseColor.rgb = mix(diffuseColor.rgb, veinGold, clamp(hairlineVein * uMarbleVeinStrength * 0.55, 0.0, 0.25));

  // Brillo rasante sutil de piedra pulida en ángulos oblicuos
  vec3 viewDirW = normalize(cameraPosition - vCaroniWorldPos);
  float marbleFresnel = pow(1.0 - clamp(abs(dot(normalize(vCaroniWorldNormal), viewDirW)), 0.0, 1.0), 3.5);
  diffuseColor.rgb += vec3(0.06, 0.055, 0.048) * marbleFresnel;
}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  vec3 mPosR = vCaroniWorldPos * vec3(0.42, 0.68, 0.42);
  float warpR = caroniFbm3(mPosR * 1.15);
  float veinMaskR = pow(1.0 - abs(sin(mPosR.x * 2.1 + mPosR.z * 1.65 + mPosR.y * 1.1 + warpR * 6.4)), 5.0);
  // Cuerpo calcáreo más pulido (menor rugosidad); vetas minerales ligeramente más mates
  roughnessFactor = clamp(roughnessFactor - uMarblePolishDelta * (1.0 - veinMaskR) + veinMaskR * 0.22, 0.16, 0.92);
}
`
      );
    };
    material.needsUpdate = true;
  };

  /**
   * 2) SHADER PBR DE VIDRIO ARQUITECTÓNICO REFLEJANTE LOW-E
   * Reflexión física Schlick Fresnel del cielo de Caracas y perfil de El Ávila,
   * opacidad adaptativa al ángulo de incidencia y luminosidad interior 2850K.
   */
  const applyReflectiveGlassShader = (
    material: THREE.MeshPhysicalMaterial,
    variant: 'curtainWall' | 'balcony' = 'curtainWall'
  ): void => {
    const isCurtainWall = variant === 'curtainWall';
    const cacheKey = isCurtainWall
      ? 'caroni-pbr-glass-curtainwall-v1'
      : 'caroni-pbr-glass-balcony-v1';

    if (material.userData?.caroniPbrShaderKey === cacheKey) return;
    material.userData = {
      ...(material.userData || {}),
      caroniPbrShaderKey: cacheKey,
    };

    material.customProgramCacheKey = () => cacheKey;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSolarWarmth = uniforms.uSolarWarmth;
      shader.uniforms.uInteriorGlow = uniforms.uInteriorGlow;
      shader.uniforms.uSkyZenith = uniforms.uSkyZenith;
      shader.uniforms.uSkyHorizon = uniforms.uSkyHorizon;
      shader.uniforms.uSunBounce = uniforms.uSunBounce;
      shader.uniforms.uInteriorLightColor = uniforms.uInteriorLightColor;
      shader.uniforms.uIsCurtainWall = { value: isCurtainWall ? 1.0 : 0.0 };

      shader.vertexShader = injectWorldVaryings(shader.vertexShader);

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
varying vec3 vCaroniWorldPos;
varying vec3 vCaroniWorldNormal;
uniform float uSolarWarmth;
uniform float uInteriorGlow;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSunBounce;
uniform vec3 uInteriorLightColor;
uniform float uIsCurtainWall;
${GLSL_WORLD_NOISE_LIB}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 N = normalize(vCaroniWorldNormal);
  vec3 V = normalize(cameraPosition - vCaroniWorldPos);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

  // Reflexión física Schlick Fresnel para vidrio arquitectónico Low-E (IOR ~1.52)
  float fresnel = 0.05 + 0.95 * pow(1.0 - ndotv, 4.2);

  // Vector de reflexión hacia el domo atmosférico de Altamira / El Ávila
  vec3 R = reflect(-V, N);
  float skyFactor = smoothstep(-0.08, 0.58, R.y);
  float groundFactor = smoothstep(0.05, -0.35, R.y);

  // Gradiente atmosférico reflejado + ligera ondulación óptica de vidrio templado real
  float glassWave = (caroniNoise3(vCaroniWorldPos * 0.55) - 0.5) * 0.06;
  vec3 envRefl = mix(uSkyHorizon, uSkyZenith, clamp(skyFactor + glassWave, 0.0, 1.0));
  envRefl = mix(envRefl, uSunBounce, groundFactor * 0.55);

  // Destello solar rasante sutil sobre el vidrio en ángulo oblicuo
  float horizonGlint = pow(clamp(1.0 - abs(R.y - 0.14), 0.0, 1.0), 8.0) * (0.28 + max(0.0, uSolarWarmth) * 0.35);
  envRefl += uSkyHorizon * horizonGlint;

  // Tinte Low-E verdoso-plata arquitectónico mezclado con reflexión Fresnel
  // El reflejo real lo aporta el cielo HDRI (IBL + clearcoat); el degradado solo matiza el tinte
  float reflStrength = mix(0.45, 0.92, fresnel);
  diffuseColor.rgb = mix(diffuseColor.rgb, envRefl, reflStrength * 0.32);

  // Aumento físico de opacidad aparente al mirar el cristal en ángulo rasante
  diffuseColor.a = clamp(mix(diffuseColor.a, min(0.94, diffuseColor.a + 0.36), fresnel), 0.36, 0.95);
}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 N = normalize(vCaroniWorldNormal);
  vec3 V = normalize(cameraPosition - vCaroniWorldPos);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = 0.05 + 0.95 * pow(1.0 - ndotv, 4.0);

  // Reflexión especular viva del cielo sobre el cristal
  vec3 R = reflect(-V, N);
  vec3 skyReflect = mix(uSkyHorizon, uSkyZenith, smoothstep(-0.05, 0.55, R.y));
  totalEmissiveRadiance += skyReflect * fresnel * (0.07 + uIsCurtainWall * 0.04);

  // Calidez interior arquitectónica estratificada por entrepiso (~3.8 m) visible de frente
  if (uIsCurtainWall > 0.5) {
    float floorPhase = fract((vCaroniWorldPos.y - 4.2) / 3.9);
    float ceilingBand = smoothstep(0.45, 0.92, floorPhase) * (1.0 - smoothstep(0.93, 1.0, floorPhase));
    float roomVariation = 0.55 + 0.45 * caroniNoise3(floor(vCaroniWorldPos * vec3(0.22, 0.26, 0.22)));
    float transmissionVis = (1.0 - fresnel * 0.75);
    totalEmissiveRadiance += uInteriorLightColor * (0.22 + ceilingBand * 0.78) * roomVariation * transmissionVis * uInteriorGlow;
  }
}
`
      );
    };
    material.needsUpdate = true;
  };

  /**
   * 3) SHADER PBR DE CONCRETO VISTO EN OBRA LIMPIA
   * Combina macro-veladuras minerales 3D, micro-grano de agregado, oclusión
   * arquitectónica en basamento/aleros y modulación física de rugosidad.
   */
  const applyExposedConcreteShader = (material: THREE.MeshStandardMaterial): void => {
    const cacheKey = 'caroni-pbr-concrete-obralimpia-v1';
    if (material.userData?.caroniPbrShaderKey === cacheKey) return;
    material.userData = {
      ...(material.userData || {}),
      caroniPbrShaderKey: cacheKey,
    };

    material.customProgramCacheKey = () => cacheKey;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSolarWarmth = uniforms.uSolarWarmth;

      shader.vertexShader = injectWorldVaryings(shader.vertexShader);

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
varying vec3 vCaroniWorldPos;
varying vec3 vCaroniWorldNormal;
uniform float uSolarWarmth;
${GLSL_WORLD_NOISE_LIB}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  // Veladura mineral macro en espacio mundo (evita cualquier patrón repetitivo en losas de 30m)
  float macroCloud = caroniFbm3(vCaroniWorldPos * 0.19);
  float microGrain = caroniNoise3(vCaroniWorldPos * 4.6);

  // Juntas horizontales de vaciado por colada arquitectónica (~1.35 m)
  float pourLine = 1.0 - smoothstep(0.0, 0.032, abs(fract(vCaroniWorldPos.y * 0.74) - 0.5));

  // Oclusión arquitectónica sutil cerca de cota de calle y en caras inferiores de voladizos
  float baseAo = mix(0.87, 1.0, smoothstep(3.8, 8.2, vCaroniWorldPos.y));
  float soffitShade = mix(1.0, 0.91, smoothstep(-0.2, -0.85, vCaroniWorldNormal.y));

  // Borde soleado cálido sutil en caras superiores de losas y coronas
  float topSunTint = smoothstep(0.45, 0.95, vCaroniWorldNormal.y) * (0.04 + max(0.0, uSolarWarmth) * 0.05);

  float mineralMod = 1.0 + (macroCloud - 0.5) * 0.14 + (microGrain - 0.5) * 0.06 - pourLine * 0.045;
  diffuseColor.rgb = diffuseColor.rgb * mineralMod * baseAo * soffitShade + vec3(0.96, 0.92, 0.85) * topSunTint;
}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
{
  float trowelSmooth = caroniFbm3(vCaroniWorldPos * 0.28 + vec3(4.2, 1.7, 8.9));
  float finePore = caroniNoise3(vCaroniWorldPos * 5.2);
  // Variación realista entre concreto satinado de formaleta lisa y porosidad mineral mate
  roughnessFactor = clamp(roughnessFactor + (0.5 - trowelSmooth) * 0.18 + (finePore - 0.5) * 0.10, 0.58, 0.96);
}
`
      );
    };
    material.needsUpdate = true;
  };

  /**
   * 4) SHADER PBR DE AGUA CRISTALINA DE PISCINA (FRESNEL + CÁUSTICAS + LUMINISCENCIA)
   * Aporta reflexión física Schlick Fresnel (IOR 1.333) del cielo de Caracas,
   * red de cáusticas orgánicas en espacio mundo y resplandor submarino al anochecer.
   */
  const applyPoolWaterShader = (material: THREE.MeshPhysicalMaterial): void => {
    const cacheKey = 'caroni-pbr-pool-water-v2';
    if (material.userData?.caroniPbrShaderKey === cacheKey) return;
    material.userData = {
      ...(material.userData || {}),
      caroniPbrShaderKey: cacheKey,
    };

    material.customProgramCacheKey = () => cacheKey;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uSolarWarmth = uniforms.uSolarWarmth;
      shader.uniforms.uInteriorGlow = uniforms.uInteriorGlow;
      shader.uniforms.uSkyZenith = uniforms.uSkyZenith;
      shader.uniforms.uSkyHorizon = uniforms.uSkyHorizon;

      shader.vertexShader = injectWorldVaryings(shader.vertexShader);

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        `#include <common>
varying vec3 vCaroniWorldPos;
varying vec3 vCaroniWorldNormal;
uniform float uSolarWarmth;
uniform float uInteriorGlow;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
${GLSL_WORLD_NOISE_LIB}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 N = normalize(vCaroniWorldNormal);
  vec3 V = normalize(cameraPosition - vCaroniWorldPos);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

  // Reflexión física Schlick Fresnel para agua limpia (IOR 1.333, F0 ~ 0.02)
  float fresnel = 0.02 + 0.98 * pow(1.0 - ndotv, 4.5);

  // Cáusticas y micro-ondulaciones orgánicas en espacio mundo
  float c1 = caroniFbm3(vCaroniWorldPos * vec3(1.15, 0.5, 1.15));
  float c2 = caroniFbm3(vCaroniWorldPos * vec3(1.65, 0.5, 1.65) + vec3(5.3, 0.0, 9.1));
  float causticNet = pow(clamp(1.0 - abs(c1 - c2) * 3.8, 0.0, 1.0), 3.2);

  vec3 R = reflect(-V, N);
  vec3 skyReflect = mix(uSkyHorizon, uSkyZenith, smoothstep(-0.05, 0.65, R.y));

  // Agua profunda de piscina de autor: turquesa oscuro con vetas de cáustica, sin celeste plano.
  // El reflejo de cielo lo aporta el HDRI (IBL + clearcoat); el degradado solo entra en rasante.
  // Albedo muy bajo: el sol del estudio (≈3× irradiancia) volvía celeste cualquier tinte medio
  vec3 deepAqua = vec3(0.004, 0.045, 0.062);
  vec3 brightAqua = vec3(0.014, 0.12, 0.15);
  vec3 waterTint = mix(deepAqua, brightAqua, clamp(0.25 + causticNet * 0.75, 0.0, 1.0));

  diffuseColor.rgb = mix(waterTint, skyReflect, clamp(fresnel * 0.45, 0.0, 0.5));
  // Más cuerpo: el fondo de la piscina no está modelado, así que el agua debe leerse densa
  diffuseColor.a = clamp(mix(0.78, 0.94, fresnel), 0.76, 0.95);
}
`
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  float c1 = caroniFbm3(vCaroniWorldPos * vec3(1.25, 0.5, 1.25));
  float c2 = caroniFbm3(vCaroniWorldPos * vec3(1.85, 0.5, 1.85) + vec3(3.7, 0.0, 7.4));
  float causticSpark = pow(clamp(1.0 - abs(c1 - c2) * 4.0, 0.0, 1.0), 3.5);
  // Resplandor turquesa submarino sutil (se intensifica con las luminarias LED al atardecer y noche)
  totalEmissiveRadiance += vec3(0.12, 0.72, 0.84) * (0.015 + causticSpark * 0.05 + uInteriorGlow * 0.34);
}
`
      );
    };
    material.needsUpdate = true;
  };

  const syncSolarMode = (mode: SolarTimeMode, factor: number): void => {
    const t = Math.max(0.01, Math.min(1.0, factor));

    const targetWarmth = mode === 'golden' ? 0.95 : mode === 'night' ? -0.45 : 0.15;
    const targetInteriorGlow = mode === 'night' ? 0.72 : mode === 'golden' ? 0.36 : 0.14;

    uniforms.uSolarWarmth.value = THREE.MathUtils.lerp(
      uniforms.uSolarWarmth.value,
      targetWarmth,
      t
    );
    uniforms.uInteriorGlow.value = THREE.MathUtils.lerp(
      uniforms.uInteriorGlow.value,
      targetInteriorGlow,
      t
    );

    const targetZenith =
      mode === 'golden'
        ? SKY_ZENITH_GOLDEN
        : mode === 'night'
          ? SKY_ZENITH_NIGHT
          : SKY_ZENITH_MORNING;
    const targetHorizon =
      mode === 'golden'
        ? SKY_HORIZON_GOLDEN
        : mode === 'night'
          ? SKY_HORIZON_NIGHT
          : SKY_HORIZON_MORNING;
    const targetBounce =
      mode === 'golden'
        ? SUN_BOUNCE_GOLDEN
        : mode === 'night'
          ? SUN_BOUNCE_NIGHT
          : SUN_BOUNCE_MORNING;
    const targetInterior =
      mode === 'golden'
        ? INTERIOR_LIGHT_GOLDEN
        : mode === 'night'
          ? INTERIOR_LIGHT_NIGHT
          : INTERIOR_LIGHT_MORNING;

    uniforms.uSkyZenith.value.lerp(targetZenith, t);
    uniforms.uSkyHorizon.value.lerp(targetHorizon, t);
    uniforms.uSunBounce.value.lerp(targetBounce, t);
    uniforms.uInteriorLightColor.value.lerp(targetInterior, t);
  };

  return {
    uniforms,
    applyMarbleShader,
    applyReflectiveGlassShader,
    applyExposedConcreteShader,
    applyPoolWaterShader,
    syncSolarMode,
  };
}
