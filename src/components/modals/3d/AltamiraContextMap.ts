/**
 * ============================================================================
 * RESIDENCIAS CARONÍ — TERRENO TOPOGRÁFICO REAL DE ALTAMIRA & CORDILLERA EL ÁVILA
 * ============================================================================
 * Arquitectura & Diseño: Añil Arquitectura — Arq. Juan Carlos Láncara
 * Ingeniería de Software & Experiencia Interactiva: Ing. Luis Martinez
 *
 * Emplazamiento topográfico arquitectónico calibrado a escala real 1:1 para el
 * modelo maestro GLB (`residencias_caroni_model.glb`, huella limpia 52.54 m × 46.19 m,
 * cota de apoyo exacta Y = 0.00 m):
 * - Topografía continua en pendiente Norte→Sur (~5.8%) propia del piedemonte de
 *   Altamira entre 2da Avenida, 3ra Avenida, Transversal 8 y Cota Mil (Av. Boyacá).
 * - Plataforma de parcela excavada y nivelada en Y = 0.00 m con muros de contención
 *   en piedra caliza y taludes ajardinados sin colisiones ni z-fighting.
 * - Calzadas con pendiente real siguiendo la topografía del terreno, aceras,
 *   arbolado tropical (Caobas, Jabillos, Araguaneyes) y volúmenes de contexto urbano.
 * - Cordillera volumétrica 3D de El Ávila (Waraira Repano) detrás de la Cota Mil
 *   (Z = -62 m a -235 m) con shader de bruma atmosférica y faro del Hotel Humboldt.
 * ============================================================================
 */

import * as THREE from './three';
import { SolarTimeMode } from './ArchitecturalScene';

export interface AltamiraContextController {
  rootGroup: THREE.Group;
  updateContextSolarMode: (
    mode: SolarTimeMode,
    deltaFactor?: number,
    cameraPosition?: THREE.Vector3
  ) => void;
  setAvilaDebugMode: (enabled: boolean) => void;
  getAvilaFurthestPointDistance: (cameraPosition: THREE.Vector3) => number;
  avilaMesh: THREE.Mesh;
  updateCameraPosition: (cameraPos: THREE.Vector3) => void;
}

// Límites reales de la parcela nivelada para Residencias Caroní (modelo centrado 52.54m × 46.19m)
const PAD_HALF_X = 27.6;
const PAD_HALF_Z = 24.4;
const PAD_TRANSITION = 7.5;

/**
 * Función smoothstep determinista para transiciones topográficas sin saltos.
 */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Muestrea la elevación topográfica real (en metros relativos a la cota Y=0.00 del edificio)
 * del piedemonte de Altamira:
 * - Pendiente descendente Norte (-Z) → Sur (+Z) de ~5.8% hacia el valle de Caracas.
 * - Suave ondulación transversal Este-Oeste propia de las quebradas de Altamira.
 * - Nivelación arquitectónica exacta a Y = 0.00 dentro de la parcela de Residencias Caroní.
 */
export function sampleSiteElevation(x: number, z: number): number {
  // Pendiente natural Norte→Sur del piedemonte de Altamira (~5.8% de gradiente)
  const clampedZ = Math.max(-68, Math.min(115, z));
  const northSouthSlope = -clampedZ * 0.056;

  // Relieve suave orgánico del valle (suave en la zona urbana, un poco más marcado hacia Cota Mil)
  const microRelief =
    Math.sin(x * 0.026 + 0.4) * 0.35 +
    Math.cos(clampedZ * 0.032 - 0.2) * 0.25 +
    Math.sin((x + clampedZ) * 0.018) * 0.22;

  // Aumento gradual de la falda al cruzar Transversal 9 hacia la Cota Mil (Z < -36m)
  const foothillLift = z < -36 ? Math.pow((-z - 36) / 26, 1.55) * 4.2 : 0;

  const naturalElev = northSouthSlope + microRelief + foothillLift;

  // Distancia rectangular fuera de la plataforma nivelada de la parcela
  const dx = Math.max(0, Math.abs(x) - PAD_HALF_X);
  const dz = Math.max(0, Math.abs(z) - PAD_HALF_Z);
  const distOutsidePad = Math.hypot(dx, dz);

  // Mezcla suave entre Y = 0.00 dentro de la parcela y la topografía natural exterior
  const blend = smoothstep(0, PAD_TRANSITION, distOutsidePad);
  return naturalElev * blend;
}

/**
 * Elevación volumétrica realista de la Cordillera de El Ávila (Waraira Repano)
 * comenzando detrás de la Cota Mil (Z = -62m hasta -235m) para nunca interferir con la parcela.
 */
function sampleAvilaElevation(x: number, z: number): number {
  const footZ = -62.0;
  const backZ = -235.0;
  const distNorm = Math.max(0, Math.min(1, (footZ - z) / (footZ - backZ)));
  if (distNorm <= 0) return sampleSiteElevation(x, footZ);

  const ridgeEnvelope = Math.pow(Math.sin(distNorm * Math.PI * 0.62), 0.72);
  const peakFactor = Math.sin(distNorm * Math.PI * 0.85);

  const picoAvila = 86.0 * Math.exp(-Math.pow((x + 68) / 56, 2)) * peakFactor;
  const sillaCaracas = 104.0 * Math.exp(-Math.pow((x - 16) / 62, 2)) * peakFactor;
  const picoOriental = 114.0 * Math.exp(-Math.pow((x - 98) / 54, 2)) * peakFactor;
  const filaMaestra = 66.0 * Math.exp(-Math.pow((x + 8) / 145, 2)) * ridgeEnvelope;

  const spurs =
    Math.sin(x * 0.055 + z * 0.032) * 7.2 * distNorm +
    Math.cos(x * 0.11 - z * 0.048) * 3.8 * distNorm +
    Math.sin(x * 0.21 + z * 0.095) * 1.9 * distNorm;

  const quebradaChacaito =
    -13.0 *
    Math.exp(-Math.pow((x + 30) / 16, 2)) *
    Math.exp(-Math.pow((z + 110) / 36, 2));
  const quebradaPajaritos =
    -11.0 *
    Math.exp(-Math.pow((x - 58) / 15, 2)) *
    Math.exp(-Math.pow((z + 118) / 36, 2));

  const lateralFade = Math.max(0.28, 1.0 - Math.pow(x / 250, 2) * 0.72);
  const footElev = sampleSiteElevation(x, footZ);
  const mountainHeight = Math.max(
    0,
    (Math.max(filaMaestra, picoAvila, sillaCaracas, picoOriental) +
      spurs +
      quebradaChacaito +
      quebradaPajaritos) *
      lateralFade
  );

  return footElev + mountainHeight * smoothstep(0, 0.14, distNorm);
}

/**
 * Crea un rótulo urbano sobrio sobre el pavimento de Altamira.
 */
function createStreetLabelMesh(
  title: string,
  subtitle: string,
  width: number,
  depth: number,
  maxAnisotropy: number
): THREE.Mesh {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = 'rgba(20, 18, 15, 0.80)';
    ctx.beginPath();
    ctx.roundRect(14, 14, 484, 100, 10);
    ctx.fill();

    ctx.strokeStyle = 'rgba(201, 168, 106, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#EFEBE0';
    ctx.font = '600 25px "Inter", system-ui, sans-serif';
    ctx.fillText(title, 256, 62);

    ctx.fillStyle = '#C9A86A';
    ctx.font = '500 17px "Inter", system-ui, sans-serif';
    ctx.fillText(subtitle, 256, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const geo = new THREE.PlaneGeometry(width, depth);
  geo.rotateX(-Math.PI * 0.5);
  return new THREE.Mesh(geo, mat);
}

/**
 * Construye una franja vial que se adapta exactamente a la pendiente topográfica real del terreno.
 */
function createTerrainConformingRibbon(
  centerX: number,
  centerZ: number,
  widthX: number,
  lengthZ: number,
  segX: number,
  segZ: number,
  yOffset: number
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(widthX, lengthZ, segX, segZ);
  geo.rotateX(-Math.PI * 0.5);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = centerX + lx;
    const wz = centerZ + lz;
    pos.setY(i, sampleSiteElevation(wx, wz) + yOffset);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crea textura radial suave para los halos cálidos de luminarias viales en ocaso/noche.
 */
function createStreetLightPoolTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 124);
    grad.addColorStop(0.0, 'rgba(255, 206, 128, 0.92)');
    grad.addColorStop(0.4, 'rgba(255, 168, 76, 0.45)');
    grad.addColorStop(0.75, 'rgba(235, 125, 38, 0.14)');
    grad.addColorStop(1.0, 'rgba(235, 125, 38, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Construye el entorno topográfico real de Altamira + Cordillera Volumétrica de El Ávila
 * calibrado exactamente a la cota Y = 0.00 y huella 52.54 m × 46.19 m de Residencias Caroní.
 */
export function createAltamiraUrbanMapAndAvilaBackdrop(
  maxAnisotropy: number = 16
): AltamiraContextController {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'AltamiraRealSiteTopographyAndAvila';

  // ==========================================================================
  // 1. TOPOGRAFÍA CONTINUA ESCULPIDA DEL PIEDEMONTE DE ALTAMIRA (280m × 220m)
  // ==========================================================================
  const terrainW = 280;
  const terrainD = 200;
  const terrainCenterZ = 18;
  const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainD, 112, 88);
  terrainGeo.rotateX(-Math.PI * 0.5);

  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);

  const grassLow = new THREE.Color(0x4b6340);
  const grassHigh = new THREE.Color(0x3a5434);
  const urbanEarth = new THREE.Color(0x6e6a60);
  const parcelPadStone = new THREE.Color(0xbdb5a6);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i) + terrainCenterZ;
    const elev = sampleSiteElevation(x, z);
    tPos.setXYZ(i, x, elev, z);

    const dx = Math.max(0, Math.abs(x) - PAD_HALF_X);
    const dz = Math.max(0, Math.abs(z) - PAD_HALF_Z);
    const distFromPad = Math.hypot(dx, dz);

    // Transición natural de vegetación de piedemonte a pavimento de parcela
    const elevMix = smoothstep(-5, 6, elev);
    tmpColor.copy(grassLow).lerp(grassHigh, elevMix);

    // Variación sutil de textura orgánica por posición
    const noise =
      Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.06 +
      Math.sin((x - z) * 0.07) * 0.04;
    tmpColor.offsetHSL(0, 0, noise);

    // Suave aclarado urbano en manzanas interiores y transición hacia el talud de la parcela
    if (distFromPad < 5.5) {
      const padFactor = 1.0 - smoothstep(0.0, 5.5, distFromPad);
      tmpColor.lerp(parcelPadStone, padFactor * 0.82);
    } else if (Math.abs(x) < 92 && z > -46 && z < 76) {
      tmpColor.lerp(urbanEarth, 0.16);
    }

    tColors[i * 3] = tmpColor.r;
    tColors[i * 3 + 1] = tmpColor.g;
    tColors[i * 3 + 2] = tmpColor.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  tPos.needsUpdate = true;
  terrainGeo.computeVertexNormals();

  const terrainMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMaterial);
  terrainMesh.receiveShadow = true;
  terrainMesh.renderOrder = 1;
  rootGroup.add(terrainMesh);

  // ==========================================================================
  // 2. PLATAFORMA ARQUITECTÓNICA NIVELADA DE LA PARCELA (Y = 0.00 m) Y MUROS DE CONTENCIÓN
  // ==========================================================================
  const sidewalkStoneMat = new THREE.MeshStandardMaterial({
    color: 0xc9c1b3,
    roughness: 0.78,
    metalness: 0.03,
  });

  const retainingWallMat = new THREE.MeshStandardMaterial({
    color: 0x9b9385,
    roughness: 0.82,
    metalness: 0.04,
  });

  const curbTrimMat = new THREE.MeshStandardMaterial({
    color: 0x8c7452,
    roughness: 0.45,
    metalness: 0.48,
  });

  // Losa de nivelación exterior exactamente debajo del edificio (cota superior = -0.02 m para cero z-fighting)
  const parcelPadMesh = new THREE.Mesh(
    new THREE.BoxGeometry(PAD_HALF_X * 2, 1.4, PAD_HALF_Z * 2),
    sidewalkStoneMat
  );
  parcelPadMesh.position.set(0, -0.72, 0);
  parcelPadMesh.receiveShadow = true;
  rootGroup.add(parcelPadMesh);

  // Brocal / contención perimetral en piedra natural adaptada al desnivel Norte→Sur
  const northRetainingWall = new THREE.Mesh(
    new THREE.BoxGeometry(PAD_HALF_X * 2 + 1.2, 2.6, 0.9),
    retainingWallMat
  );
  northRetainingWall.position.set(0, 0.75, -PAD_HALF_Z - 0.35);
  northRetainingWall.castShadow = true;
  northRetainingWall.receiveShadow = true;
  rootGroup.add(northRetainingWall);

  const southRetainingWall = new THREE.Mesh(
    new THREE.BoxGeometry(PAD_HALF_X * 2 + 1.2, 2.2, 0.8),
    retainingWallMat
  );
  southRetainingWall.position.set(0, -1.1, PAD_HALF_Z + 0.3);
  southRetainingWall.receiveShadow = true;
  rootGroup.add(southRetainingWall);

  // Filete perimetral sobrio en bronce mate marcando el lindero de la parcela
  const perimeterLinePts = [
    new THREE.Vector3(-PAD_HALF_X, 0.03, -PAD_HALF_Z),
    new THREE.Vector3(PAD_HALF_X, 0.03, -PAD_HALF_Z),
    new THREE.Vector3(PAD_HALF_X, 0.03, PAD_HALF_Z),
    new THREE.Vector3(-PAD_HALF_X, 0.03, PAD_HALF_Z),
    new THREE.Vector3(-PAD_HALF_X, 0.03, -PAD_HALF_Z),
  ];
  const parcelBoundaryLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(perimeterLinePts),
    new THREE.LineBasicMaterial({ color: 0x8c7452, transparent: true, opacity: 0.75 })
  );
  rootGroup.add(parcelBoundaryLine);

  // ==========================================================================
  // 3. TRAZADO VIAL DE ALTAMIRA CONFORMADO A LA PENDIENTE REAL
  //    - Transversal 8 al Sur (Z = +32.5 m)
  //    - Transversal 9 al Norte (Z = -34.0 m)
  //    - 2da Avenida al Oeste (X = -38.5 m)
  //    - 3ra Avenida al Este (X = +38.5 m)
  //    - Cota Mil / Av. Boyacá al Piedemonte Norte (Z = -56.0 m)
  // ==========================================================================
  const roadAsphaltMat = new THREE.MeshStandardMaterial({
    color: 0x343331,
    roughness: 0.84,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const roadLineMat = new THREE.MeshBasicMaterial({
    color: 0xe6dcc8,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  // Calzadas principales conformadas a la topografía
  const roadSpecs = [
    // Transversal 8 (frente Sur)
    { cx: 0, cz: 32.5, wx: 220, lz: 8.8, sx: 48, sz: 4, yOff: 0.08 },
    // Transversal 9 (límite Norte residencial)
    { cx: 0, cz: -34.0, wx: 210, lz: 7.4, sx: 44, sz: 4, yOff: 0.08 },
    // 2da Avenida de Altamira (eje Sur→Norte al Oeste)
    { cx: -38.5, cz: 10.0, wx: 10.4, lz: 158, sx: 4, sz: 44, yOff: 0.1 },
    // 3ra Avenida de Altamira (eje Sur→Norte al Este — acceso vehicular)
    { cx: 38.5, cz: 10.0, wx: 9.6, lz: 158, sx: 4, sz: 44, yOff: 0.1 },
    // Cota Mil / Av. Boyacá (eje rápido al pie de El Ávila)
    { cx: 0, cz: -56.0, wx: 260, lz: 11.0, sx: 56, sz: 4, yOff: 0.12 },
  ];

  roadSpecs.forEach((r) => {
    const geo = createTerrainConformingRibbon(r.cx, r.cz, r.wx, r.lz, r.sx, r.sz, r.yOff);
    const mesh = new THREE.Mesh(geo, roadAsphaltMat);
    mesh.position.set(r.cx, 0, r.cz);
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
  });

  // Rampa de acceso vehicular suave desde la 3ra Avenida (X=+33.7m) hacia el nivel de la parcela (X=+27.6m)
  const accessApronGeo = createTerrainConformingRibbon(30.8, 12.0, 7.6, 8.4, 6, 4, 0.12);
  const accessApron = new THREE.Mesh(accessApronGeo, sidewalkStoneMat);
  accessApron.position.set(30.8, 0, 12.0);
  accessApron.receiveShadow = true;
  rootGroup.add(accessApron);

  // Aceras laterales conformadas a lo largo de Transversal 8, 2da Av. y 3ra Av.
  const sidewalkSpecs = [
    { cx: 0, cz: 26.8, wx: 64.0, lz: 2.6, sx: 20, sz: 2, yOff: 0.16 },
    { cx: 0, cz: 38.2, wx: 210.0, lz: 2.6, sx: 44, sz: 2, yOff: 0.16 },
    { cx: -32.0, cz: 0.0, wx: 2.6, lz: 56.0, sx: 2, sz: 20, yOff: 0.16 },
    { cx: 32.4, cz: 0.0, wx: 2.6, lz: 56.0, sx: 2, sz: 20, yOff: 0.16 },
  ];
  sidewalkSpecs.forEach((sw) => {
    const geo = createTerrainConformingRibbon(sw.cx, sw.cz, sw.wx, sw.lz, sw.sx, sw.sz, sw.yOff);
    const mesh = new THREE.Mesh(geo, sidewalkStoneMat);
    mesh.position.set(sw.cx, 0, sw.cz);
    mesh.receiveShadow = true;
    rootGroup.add(mesh);
  });

  // Demarcación vial discontinua sobre Transversal 8 y Cota Mil
  const dashGeoEW = new THREE.PlaneGeometry(2.6, 0.16);
  dashGeoEW.rotateX(-Math.PI * 0.5);
  for (let x = -96; x <= 96; x += 6.0) {
    if (Math.abs(x + 38.5) < 6.5 || Math.abs(x - 38.5) < 6.5) continue;
    const dashT8 = new THREE.Mesh(dashGeoEW, roadLineMat);
    dashT8.position.set(x, sampleSiteElevation(x, 32.5) + 0.14, 32.5);
    rootGroup.add(dashT8);

    const dashCota = new THREE.Mesh(dashGeoEW, roadLineMat);
    dashCota.position.set(x, sampleSiteElevation(x, -56.0) + 0.18, -56.0);
    rootGroup.add(dashCota);
  }

  // Isla central verde de la 2da Avenida de Altamira (siguiendo la pendiente real)
  const medianMat = new THREE.MeshStandardMaterial({ color: 0x3b5936, roughness: 0.88 });
  [-12, 10, 52].forEach((mz) => {
    const mGeo = createTerrainConformingRibbon(-38.5, mz, 1.4, 18.0, 2, 10, 0.22);
    const mMesh = new THREE.Mesh(mGeo, medianMat);
    mMesh.position.set(-38.5, 0, mz);
    mMesh.receiveShadow = true;
    rootGroup.add(mMesh);
  });

  // ==========================================================================
  // 4. RÓTULOS CARTOGRÁFICOS SOBRIOS SOBRE LAS VÍAS REALES
  // ==========================================================================
  const labelT8 = createStreetLabelMesh(
    'TRANSVERSAL 8 · ALTAMIRA',
    'CHACAO · CARACAS',
    18.5,
    3.4,
    maxAnisotropy
  );
  labelT8.position.set(0, sampleSiteElevation(0, 32.5) + 0.2, 32.5);
  rootGroup.add(labelT8);

  const labelAv2 = createStreetLabelMesh(
    '2DA AVENIDA DE ALTAMIRA',
    'SENTIDO SUR — NORTE',
    19.0,
    3.2,
    maxAnisotropy
  );
  labelAv2.rotation.y = Math.PI * 0.5;
  labelAv2.position.set(-38.5, sampleSiteElevation(-38.5, 0) + 0.28, 0);
  rootGroup.add(labelAv2);

  const labelAv3 = createStreetLabelMesh(
    '3RA AVENIDA DE ALTAMIRA',
    'ACCESO RESIDENCIAS CARONÍ',
    19.0,
    3.2,
    maxAnisotropy
  );
  labelAv3.rotation.y = -Math.PI * 0.5;
  labelAv3.position.set(38.5, sampleSiteElevation(38.5, 0) + 0.22, 0);
  rootGroup.add(labelAv3);

  const labelCotaMil = createStreetLabelMesh(
    'AV. BOYACÁ (COTA MIL)',
    'PIEDEMONTE PARQUE NACIONAL EL ÁVILA',
    24.0,
    3.6,
    maxAnisotropy
  );
  labelCotaMil.position.set(0, sampleSiteElevation(0, -56.0) + 0.24, -56.0);
  rootGroup.add(labelCotaMil);

  // ==========================================================================
  // 5. VOLÚMENES ARQUITECTÓNICOS DE CONTEXTO (QUINTAS Y EDIFICIOS BAJOS DE ALTAMIRA)
  //    Ubicados con holgura fuera del cuadrante [-38.5..+38.5, -34..+32.5]
  // ==========================================================================
  const massingMat = new THREE.MeshStandardMaterial({
    color: 0xd5cec2,
    roughness: 0.78,
    metalness: 0.04,
    transparent: true,
    opacity: 0.9,
  });

  const massingRoofMat = new THREE.MeshStandardMaterial({
    color: 0xbcb4a6,
    roughness: 0.72,
    metalness: 0.06,
  });

  const massingEdgeMat = new THREE.LineBasicMaterial({
    color: 0x8c7452,
    transparent: true,
    opacity: 0.22,
  });

  const neighborWindowMat = new THREE.MeshStandardMaterial({
    color: 0x4b5c69,
    emissive: new THREE.Color(0xffb45c),
    emissiveIntensity: 0.04,
    roughness: 0.3,
    metalness: 0.35,
  });

  const neighborBuildingsSpec = [
    // Oeste de 2da Avenida
    { x: -58.0, z: 12.0, w: 14.0, h: 10.5, d: 13.0, floors: 3 },
    { x: -59.5, z: -12.0, w: 13.5, h: 7.5, d: 12.5, floors: 2 },
    { x: -80.0, z: 2.0, w: 15.0, h: 13.0, d: 19.0, floors: 4 },
    // Este de 3ra Avenida
    { x: 58.0, z: 11.0, w: 13.5, h: 9.8, d: 13.0, floors: 3 },
    { x: 59.5, z: -12.5, w: 13.0, h: 7.4, d: 12.0, floors: 2 },
    { x: 80.5, z: -1.0, w: 15.0, h: 12.6, d: 18.0, floors: 4 },
    // Sur de Transversal 8 (quintas y residencias de baja altura para no tapar la fachada frontal)
    { x: -57.0, z: 54.0, w: 15.0, h: 7.2, d: 13.0, floors: 2 },
    { x: -16.0, z: 54.5, w: 14.5, h: 6.4, d: 12.0, floors: 2 },
    { x: 16.0, z: 54.5, w: 14.5, h: 6.2, d: 12.0, floors: 2 },
    { x: 57.5, z: 54.0, w: 15.0, h: 7.5, d: 13.0, floors: 2 },
    // Norte de Transversal 9 (quintas al pie de la Cota Mil)
    { x: -56.0, z: -44.5, w: 13.0, h: 6.4, d: 8.5, floors: 2 },
    { x: -15.5, z: -44.5, w: 13.5, h: 6.0, d: 8.2, floors: 2 },
    { x: 15.5, z: -44.5, w: 13.5, h: 6.0, d: 8.2, floors: 2 },
    { x: 56.0, z: -44.5, w: 13.0, h: 6.6, d: 8.5, floors: 2 },
  ];

  neighborBuildingsSpec.forEach((nb) => {
    const bGroup = new THREE.Group();
    const groundY = sampleSiteElevation(nb.x, nb.z);
    // Empotramos 1.4m la base en el terreno inclinado para que ningún edificio vecino flote en pendiente
    bGroup.position.set(nb.x, groundY - 1.2, nb.z);

    const totalH = nb.h + 1.2;
    const mainGeo = new THREE.BoxGeometry(nb.w, totalH, nb.d);
    const mainMesh = new THREE.Mesh(mainGeo, massingMat);
    mainMesh.position.y = totalH * 0.5;
    mainMesh.castShadow = true;
    mainMesh.receiveShadow = true;
    bGroup.add(mainMesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mainGeo), massingEdgeMat);
    edges.position.y = totalH * 0.5;
    bGroup.add(edges);

    // Volumen superior retranqueado
    const phW = nb.w * 0.62;
    const phH = 1.9;
    const phD = nb.d * 0.6;
    const phGeo = new THREE.BoxGeometry(phW, phH, phD);
    const phMesh = new THREE.Mesh(phGeo, massingRoofMat);
    phMesh.position.set(nb.w * 0.06, totalH + phH * 0.5, -nb.d * 0.05);
    phMesh.castShadow = true;
    phMesh.receiveShadow = true;
    bGroup.add(phMesh);

    for (let f = 1; f <= nb.floors; f++) {
      const fy = 1.2 + (f - 0.45) * (nb.h / nb.floors);
      const winBand = new THREE.Mesh(
        new THREE.BoxGeometry(nb.w + 0.08, 0.55, nb.d + 0.08),
        neighborWindowMat
      );
      winBand.position.y = fy;
      bGroup.add(winBand);
    }

    rootGroup.add(bGroup);
  });

  // ==========================================================================
  // 6. ARBOLADO TROPICAL DE ALTAMIRA (CAOBAS, JABILLOS Y ARAGUANEYES)
  //    Plantados sobre la elevación real `sampleSiteElevation(x, z)`
  // ==========================================================================
  const urbanTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3a2b, roughness: 0.9 });
  const canopyEmeraldMat = new THREE.MeshStandardMaterial({ color: 0x2f5433, roughness: 0.8 });
  const canopyOliveMat = new THREE.MeshStandardMaterial({ color: 0x40683c, roughness: 0.78 });
  const canopyAraguaneyMat = new THREE.MeshStandardMaterial({ color: 0xd4a432, roughness: 0.74 });

  const urbanTreeCoords: { x: number; z: number; scale: number; isAraguaney?: boolean }[] = [
    // Isla central y aceras de la 2da Avenida
    { x: -38.5, z: -20.0, scale: 1.25, isAraguaney: true },
    { x: -38.5, z: -6.0, scale: 1.35 },
    { x: -38.5, z: 8.0, scale: 1.28 },
    { x: -38.5, z: 20.0, scale: 1.22 },
    { x: -38.5, z: 48.0, scale: 1.32, isAraguaney: true },
    { x: -31.5, z: -18.0, scale: 1.15 },
    { x: -31.5, z: 16.0, scale: 1.18 },
    // Aceras de la 3ra Avenida
    { x: 45.5, z: -18.0, scale: 1.25 },
    { x: 45.5, z: 2.0, scale: 1.2 },
    { x: 45.5, z: 22.0, scale: 1.3, isAraguaney: true },
    { x: 45.5, z: 44.0, scale: 1.22 },
    { x: 31.8, z: -16.0, scale: 1.12 },
    // Aceras de la Transversal 8 (frente Sur)
    { x: -56.0, z: 38.5, scale: 1.22 },
    { x: -24.0, z: 38.5, scale: 1.15 },
    { x: 0.0, z: 39.0, scale: 1.1 },
    { x: 24.0, z: 38.5, scale: 1.18, isAraguaney: true },
    { x: 56.0, z: 38.5, scale: 1.24 },
    // Perímetro verde Norte hacia Transversal 9 y Cota Mil
    { x: -48.0, z: -29.0, scale: 1.35 },
    { x: -22.0, z: -28.0, scale: 1.22, isAraguaney: true },
    { x: 0.0, z: -28.5, scale: 1.28 },
    { x: 22.0, z: -28.0, scale: 1.24 },
    { x: 48.0, z: -29.0, scale: 1.35 },
    { x: -64.0, z: -50.0, scale: 1.45 },
    { x: -28.0, z: -50.0, scale: 1.4 },
    { x: 28.0, z: -50.0, scale: 1.42, isAraguaney: true },
    { x: 64.0, z: -50.0, scale: 1.45 },
  ];

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.8, 7);
  const foliageGeoMain = new THREE.DodecahedronGeometry(1.7, 1);
  const foliageGeoSub = new THREE.DodecahedronGeometry(1.2, 1);

  urbanTreeCoords.forEach((tc, i) => {
    const tGroup = new THREE.Group();
    const gy = sampleSiteElevation(tc.x, tc.z);
    tGroup.position.set(tc.x, gy - 0.15, tc.z);
    tGroup.scale.setScalar(tc.scale);

    const trunk = new THREE.Mesh(trunkGeo, urbanTrunkMat);
    trunk.position.y = 1.4;
    trunk.castShadow = true;
    tGroup.add(trunk);

    const primaryMat = tc.isAraguaney
      ? canopyAraguaneyMat
      : i % 2 === 0
      ? canopyEmeraldMat
      : canopyOliveMat;

    const crownMain = new THREE.Mesh(foliageGeoMain, primaryMat);
    crownMain.scale.set(1.25, 0.78, 1.2);
    crownMain.position.set(0, 3.25, 0);
    crownMain.castShadow = true;
    crownMain.receiveShadow = true;
    tGroup.add(crownMain);

    const crownLeft = new THREE.Mesh(foliageGeoSub, primaryMat);
    crownLeft.scale.set(1.1, 0.72, 1.05);
    crownLeft.position.set(-0.95, 2.9, 0.42);
    tGroup.add(crownLeft);

    const crownRight = new THREE.Mesh(foliageGeoSub, primaryMat);
    crownRight.scale.set(1.05, 0.75, 1.1);
    crownRight.position.set(0.92, 2.95, -0.38);
    tGroup.add(crownRight);

    rootGroup.add(tGroup);
  });

  // ==========================================================================
  // 7. ILUMINACIÓN VIAL DE ALTAMIRA (OCASO / HORA DORADA Y NOCHE)
  // ==========================================================================
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xffe4b5,
    emissive: new THREE.Color(0xffaa38),
    emissiveIntensity: 0.05,
    roughness: 0.18,
  });

  const lightPoolTex = createStreetLightPoolTexture();
  const lightPoolMat = new THREE.MeshBasicMaterial({
    map: lightPoolTex,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });

  const lampPostCoords = [
    { x: -24.0, z: 27.6, rotY: 0 },
    { x: 0.0, z: 27.6, rotY: 0 },
    { x: 24.0, z: 27.6, rotY: 0 },
    { x: -32.6, z: -12.0, rotY: -Math.PI * 0.5 },
    { x: -32.6, z: 12.0, rotY: -Math.PI * 0.5 },
    { x: 32.8, z: -12.0, rotY: Math.PI * 0.5 },
    { x: 32.8, z: 12.0, rotY: Math.PI * 0.5 },
  ];

  const poleGeo = new THREE.CylinderGeometry(0.06, 0.09, 3.6, 8);
  const armGeo = new THREE.BoxGeometry(0.06, 0.06, 1.0);
  const headGeo = new THREE.BoxGeometry(0.28, 0.08, 0.42);
  const poolPlaneGeo = new THREE.PlaneGeometry(9.5, 9.5);
  poolPlaneGeo.rotateX(-Math.PI * 0.5);

  lampPostCoords.forEach((lp) => {
    const postGroup = new THREE.Group();
    const gy = sampleSiteElevation(lp.x, lp.z);
    postGroup.position.set(lp.x, gy + 0.12, lp.z);
    postGroup.rotation.y = lp.rotY;

    const pole = new THREE.Mesh(poleGeo, curbTrimMat);
    pole.position.y = 1.8;
    pole.castShadow = true;
    postGroup.add(pole);

    const arm = new THREE.Mesh(armGeo, curbTrimMat);
    arm.position.set(0, 3.55, 0.48);
    postGroup.add(arm);

    const bulb = new THREE.Mesh(headGeo, lampBulbMat);
    bulb.position.set(0, 3.5, 0.88);
    postGroup.add(bulb);

    const groundHalo = new THREE.Mesh(poolPlaneGeo, lightPoolMat);
    groundHalo.position.set(0, 0.08, 1.8);
    postGroup.add(groundHalo);

    rootGroup.add(postGroup);
  });

  // ==========================================================================
  // 8. CORDILLERA VOLUMÉTRICA 3D DE EL ÁVILA (DETRÁS DE COTA MIL: Z = -62m a -235m)
  // ==========================================================================
  const avilaGroup = new THREE.Group();
  avilaGroup.name = 'AvilaMountainVolumetricRange';

  const segX = 180;
  const segZ = 64;
  const minX = -220.0;
  const maxX = 220.0;
  const minZ = -235.0;
  const maxZ = -62.0;

  const vertexCount = (segX + 1) * (segZ + 1);
  const positions = new Float32Array(vertexCount * 3);
  const indices: number[] = [];

  let vIdx = 0;
  for (let iz = 0; iz <= segZ; iz++) {
    const z = minZ + (iz / segZ) * (maxZ - minZ);
    for (let ix = 0; ix <= segX; ix++) {
      const x = minX + (ix / segX) * (maxX - minX);
      const arcZOffset = Math.pow(x / 220.0, 2.0) * 26.0;
      const worldZ = z + arcZOffset;
      const elev = sampleAvilaElevation(x, z);

      positions[vIdx * 3] = x;
      positions[vIdx * 3 + 1] = elev;
      positions[vIdx * 3 + 2] = worldZ;
      vIdx++;
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = iz * (segX + 1) + (ix + 1);
      const c = (iz + 1) * (segX + 1) + ix;
      const d = (iz + 1) * (segX + 1) + (ix + 1);

      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const avilaTerrainGeo = new THREE.BufferGeometry();
  avilaTerrainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  avilaTerrainGeo.setIndex(indices);
  avilaTerrainGeo.computeVertexNormals();
  avilaTerrainGeo.computeBoundingBox();
  avilaTerrainGeo.computeBoundingSphere();

  const avilaVertexShader = `
    varying vec3 vWorldPosition;
    varying vec3 vViewPosition;
    varying vec3 vNormal;
    varying float vElevation;

    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;
      vElevation = position.y;
      vNormal = normalize(mat3(modelMatrix) * normal);

      vec4 mvPosition = viewMatrix * worldPos;
      vViewPosition = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
    }
  `;

  const avilaFragmentShader = `
    uniform vec3 uCameraPos;
    uniform float uFogNear;
    uniform float uFogFar;
    uniform float uFogDensity;
    uniform float uMaxFogFactor;
    uniform vec3 uFogColor;
    uniform vec3 uTerrainBaseColor;
    uniform vec3 uTerrainPeakColor;
    uniform vec3 uSunDirection;
    uniform vec3 uSunColor;
    uniform vec3 uAmbientColor;

    varying vec3 vWorldPosition;
    varying vec3 vViewPosition;
    varying vec3 vNormal;
    varying float vElevation;

    void main() {
      float viewDepth = vViewPosition.z;
      float distToCamera = length(vWorldPosition - uCameraPos);
      float effectiveDepth = max(viewDepth, distToCamera);

      float depthFog = smoothstep(uFogNear, uFogFar, effectiveDepth);
      depthFog = pow(depthFog, uFogDensity);
      depthFog = clamp(depthFog, 0.0, uMaxFogFactor);

      float valleyMist = clamp((24.0 - vElevation) / 34.0, 0.0, 1.0) * 0.12;
      float totalMist = clamp(depthFog + valleyMist * (1.0 - depthFog), 0.0, uMaxFogFactor);

      vec3 normal = normalize(vNormal);
      vec3 sunDir = normalize(uSunDirection);
      float nDotL = max(dot(normal, sunDir), 0.0);

      float elevFactor = clamp(vElevation / 110.0, 0.0, 1.0);
      vec3 terrainAlbedo = mix(uTerrainBaseColor, uTerrainPeakColor, elevFactor * 0.45);

      vec3 diffuse = terrainAlbedo * (uAmbientColor + uSunColor * (nDotL * 0.74 + 0.26));

      vec3 viewDir = normalize(uCameraPos - vWorldPosition);
      float rim = 1.0 - max(dot(viewDir, normal), 0.0);
      diffuse += uSunColor * pow(rim, 3.6) * 0.16;

      vec3 finalColor = mix(diffuse, uFogColor, totalMist);
      gl_FragColor = vec4(finalColor, 1.0);
    }
  `;

  const avilaShaderUniforms = {
    uCameraPos: { value: new THREE.Vector3(0, 24, 112) },
    uFogNear: { value: 95.0 },
    uFogFar: { value: 390.0 },
    uFogDensity: { value: 1.15 },
    uMaxFogFactor: { value: 0.62 },
    uFogColor: { value: new THREE.Color(0x96aec4) },
    uTerrainBaseColor: { value: new THREE.Color(0x2d6434) },
    uTerrainPeakColor: { value: new THREE.Color(0x42703d) },
    uSunDirection: { value: new THREE.Vector3(34, 48, 38).normalize() },
    uSunColor: { value: new THREE.Color(0xfffdf8) },
    uAmbientColor: { value: new THREE.Color(0x3a3228) },
  };

  const avilaTerrainShaderMat = new THREE.ShaderMaterial({
    uniforms: avilaShaderUniforms,
    vertexShader: avilaVertexShader,
    fragmentShader: avilaFragmentShader,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
    transparent: false,
  });

  const avilaDebugMat = new THREE.MeshBasicMaterial({
    color: 0xff0000,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
    fog: false,
  });
  let isAvilaDebugActive = false;

  const avilaTerrainMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(
    avilaTerrainGeo,
    avilaTerrainShaderMat
  );
  avilaTerrainMesh.receiveShadow = true;
  avilaTerrainMesh.castShadow = false;
  avilaTerrainMesh.frustumCulled = false;
  avilaTerrainMesh.renderOrder = 0;
  avilaGroup.add(avilaTerrainMesh);

  // Curvas de nivel arquitectónicas sutiles en bronce sobre la cordillera
  const contourMaterial = new THREE.LineBasicMaterial({
    color: 0xc9a86a,
    transparent: true,
    opacity: 0.32,
    fog: false,
  });

  const contourHeights = [20.0, 40.0, 60.0, 80.0, 100.0];
  const numSampleCols = 140;

  contourHeights.forEach((targetH) => {
    const contourPts: THREE.Vector3[] = [];
    for (let ix = 0; ix <= numSampleCols; ix++) {
      const x = minX + (ix / numSampleCols) * (maxX - minX);
      let bestZ = 0;
      let found = false;
      for (let sZ = maxZ; sZ >= minZ; sZ -= 2.4) {
        const h0 = sampleAvilaElevation(x, sZ);
        const h1 = sampleAvilaElevation(x, sZ - 2.4);
        if ((h0 <= targetH && h1 >= targetH) || (h0 >= targetH && h1 <= targetH)) {
          const t = Math.abs(h1 - h0) > 0.001 ? (targetH - h0) / (h1 - h0) : 0.5;
          bestZ = sZ - t * 2.4;
          found = true;
          break;
        }
      }
      if (found) {
        const arcZOffset = Math.pow(x / 220.0, 2.0) * 26.0;
        contourPts.push(new THREE.Vector3(x, targetH + 0.18, bestZ + arcZOffset));
      }
    }
    if (contourPts.length > 4) {
      const cGeo = new THREE.BufferGeometry().setFromPoints(contourPts);
      avilaGroup.add(new THREE.Line(cGeo, contourMaterial));
    }
  });

  // Silueta icónica del Hotel Humboldt en la cumbre del Pico Ávila
  const humboldtX = -68.0;
  const humboldtZ = -152.0;
  const humboldtArcZ = humboldtZ + Math.pow(humboldtX / 220.0, 2.0) * 26.0;
  const humboldtBaseY = sampleAvilaElevation(humboldtX, humboldtZ);

  const humboldtGroup = new THREE.Group();
  humboldtGroup.position.set(humboldtX, humboldtBaseY - 0.2, humboldtArcZ);

  const humboldtTowerMat = new THREE.MeshStandardMaterial({
    color: 0xeae0cf,
    emissive: new THREE.Color(0xffa83e),
    emissiveIntensity: 0.25,
    roughness: 0.3,
    metalness: 0.65,
  });

  const humboldtTower = new THREE.Mesh(
    new THREE.CylinderGeometry(1.1, 1.25, 6.8, 14),
    humboldtTowerMat
  );
  humboldtTower.position.y = 3.4;
  humboldtGroup.add(humboldtTower);

  const humboldtBeaconMat = new THREE.MeshBasicMaterial({ color: 0xffe89a });
  const humboldtBeacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 10, 10),
    humboldtBeaconMat
  );
  humboldtBeacon.position.y = 7.4;
  humboldtGroup.add(humboldtBeacon);
  avilaGroup.add(humboldtGroup);

  rootGroup.add(avilaGroup);

  // ==========================================================================
  // 9. MOTOR DE INTERPOLACIÓN SOLAR (DÍA / HORA DORADA / NOCHE)
  // ==========================================================================
  const sunDirMorning = new THREE.Vector3(34, 48, 38).normalize();
  const sunDirGolden = new THREE.Vector3(-48, 16.5, 34).normalize();
  const sunDirNight = new THREE.Vector3(18, 42, -28).normalize();

  const sunColMorning = new THREE.Color(0xfffdf8);
  const sunColGolden = new THREE.Color(0xff9238);
  const sunColNight = new THREE.Color(0x5b78b2);

  const groundAmbientMorning = new THREE.Color(0x3a3228);
  const groundAmbientGolden = new THREE.Color(0x462616);
  const groundAmbientNight = new THREE.Color(0x101622);

  const contourColorMorning = new THREE.Color(0xc9a86a);
  const contourColorGolden = new THREE.Color(0xffa83e);
  const contourColorNight = new THREE.Color(0xdfc47b);

  const avilaBaseColGolden = new THREE.Color(0x733718);
  const avilaBaseColNight = new THREE.Color(0x142030);
  const avilaBaseColMorning = new THREE.Color(0x2d6434);

  const avilaPeakColGolden = new THREE.Color(0x9c542e);
  const avilaPeakColNight = new THREE.Color(0x1d2d42);
  const avilaPeakColMorning = new THREE.Color(0x42703d);

  const avilaFogColGolden = new THREE.Color(0xb86b3d);
  const avilaFogColNight = new THREE.Color(0x0f1826);
  const avilaFogColMorning = new THREE.Color(0x96aec4);

  const massingColNight = new THREE.Color(0x262c38);
  const massingColGolden = new THREE.Color(0xdcb998);
  const massingColMorning = new THREE.Color(0xd5cec2);

  const terrainTintNight = new THREE.Color(0x566478);
  const terrainTintGolden = new THREE.Color(0xf6cba2);
  const terrainTintMorning = new THREE.Color(0xffffff);

  const updateContextSolarMode = (
    mode: SolarTimeMode,
    deltaFactor: number = 0.08,
    cameraPosition?: THREE.Vector3
  ) => {
    const t = Math.max(0.01, Math.min(1.0, deltaFactor));
    const nowSeconds =
      typeof performance !== 'undefined' ? performance.now() * 0.001 : Date.now() * 0.001;

    if (cameraPosition) {
      avilaShaderUniforms.uCameraPos.value.copy(cameraPosition);
    }

    if (!isAvilaDebugActive) {
      const targetBaseCol =
        mode === 'golden'
          ? avilaBaseColGolden
          : mode === 'night'
          ? avilaBaseColNight
          : avilaBaseColMorning;
      const targetPeakCol =
        mode === 'golden'
          ? avilaPeakColGolden
          : mode === 'night'
          ? avilaPeakColNight
          : avilaPeakColMorning;
      const targetFogCol =
        mode === 'golden'
          ? avilaFogColGolden
          : mode === 'night'
          ? avilaFogColNight
          : avilaFogColMorning;
      const targetSunDir =
        mode === 'golden' ? sunDirGolden : mode === 'night' ? sunDirNight : sunDirMorning;
      const targetSunCol =
        mode === 'golden' ? sunColGolden : mode === 'night' ? sunColNight : sunColMorning;
      const targetAmbient =
        mode === 'golden'
          ? groundAmbientGolden
          : mode === 'night'
          ? groundAmbientNight
          : groundAmbientMorning;

      avilaShaderUniforms.uTerrainBaseColor.value.lerp(targetBaseCol, t);
      avilaShaderUniforms.uTerrainPeakColor.value.lerp(targetPeakCol, t);
      avilaShaderUniforms.uFogColor.value.lerp(targetFogCol, t);
      avilaShaderUniforms.uSunDirection.value.lerp(targetSunDir, t).normalize();
      avilaShaderUniforms.uSunColor.value.lerp(targetSunCol, t);
      avilaShaderUniforms.uAmbientColor.value.lerp(targetAmbient, t);
    }

    const targetContourCol =
      mode === 'golden'
        ? contourColorGolden
        : mode === 'night'
        ? contourColorNight
        : contourColorMorning;
    contourMaterial.color.lerp(targetContourCol, t);
    contourMaterial.opacity = THREE.MathUtils.lerp(
      contourMaterial.opacity,
      mode === 'golden' ? 0.45 : mode === 'night' ? 0.38 : 0.28,
      t
    );

    humboldtTowerMat.emissiveIntensity = THREE.MathUtils.lerp(
      humboldtTowerMat.emissiveIntensity,
      mode === 'night' ? 2.6 : mode === 'golden' ? 1.6 : 0.35,
      t
    );
    const beaconPulse = Math.pow(Math.sin(nowSeconds * 3.5), 8.0);
    humboldtBeaconMat.color.setHex(
      mode === 'night' || mode === 'golden'
        ? beaconPulse > 0.35
          ? 0xffffaa
          : 0xffa030
        : 0xe6d0a0
    );

    const targetLampEmissive = mode === 'night' ? 2.6 : mode === 'golden' ? 1.5 : 0.05;
    lampBulbMat.emissiveIntensity = THREE.MathUtils.lerp(
      lampBulbMat.emissiveIntensity,
      targetLampEmissive,
      t
    );

    const targetPoolOpacity = mode === 'night' ? 0.78 : mode === 'golden' ? 0.42 : 0.0;
    lightPoolMat.opacity = THREE.MathUtils.lerp(lightPoolMat.opacity, targetPoolOpacity, t);

    const targetNeighborWinGlow = mode === 'night' ? 1.2 : mode === 'golden' ? 0.55 : 0.04;
    neighborWindowMat.emissiveIntensity = THREE.MathUtils.lerp(
      neighborWindowMat.emissiveIntensity,
      targetNeighborWinGlow,
      t
    );

    const targetMassingColor =
      mode === 'night'
        ? massingColNight
        : mode === 'golden'
        ? massingColGolden
        : massingColMorning;
    massingMat.color.lerp(targetMassingColor, t);

    const targetTerrainTint =
      mode === 'night'
        ? terrainTintNight
        : mode === 'golden'
        ? terrainTintGolden
        : terrainTintMorning;
    terrainMaterial.color.lerp(targetTerrainTint, t);
  };

  const setAvilaDebugMode = (enabled: boolean) => {
    isAvilaDebugActive = enabled;
    avilaTerrainMesh.material = enabled ? avilaDebugMat : avilaTerrainShaderMat;
    avilaTerrainMesh.renderOrder = 0;
    avilaTerrainMesh.visible = true;
    if (avilaTerrainMesh.material instanceof THREE.Material) {
      avilaTerrainMesh.material.needsUpdate = true;
    }
  };

  const getAvilaFurthestPointDistance = (cameraPosition: THREE.Vector3): number => {
    const bbox = avilaTerrainGeo.boundingBox;
    if (!bbox) return 520;

    avilaTerrainMesh.updateMatrixWorld(true);
    const m = avilaTerrainMesh.matrixWorld.elements;
    const min = bbox.min;
    const max = bbox.max;

    const cx = cameraPosition.x;
    const cy = cameraPosition.y;
    const cz = cameraPosition.z;

    let maxDistSq = 0;
    const xs = [min.x, max.x];
    const ys = [min.y, max.y];
    const zs = [min.z, max.z];

    for (let xi = 0; xi < 2; xi++) {
      const vx = xs[xi];
      for (let yi = 0; yi < 2; yi++) {
        const vy = ys[yi];
        for (let zi = 0; zi < 2; zi++) {
          const vz = zs[zi];
          const wx = m[0] * vx + m[4] * vy + m[8] * vz + m[12];
          const wy = m[1] * vx + m[5] * vy + m[9] * vz + m[13];
          const wz = m[2] * vx + m[6] * vy + m[10] * vz + m[14];

          const dx = wx - cx;
          const dy = wy - cy;
          const dz = wz - cz;
          const dSq = dx * dx + dy * dy + dz * dz;
          if (dSq > maxDistSq) {
            maxDistSq = dSq;
          }
        }
      }
    }

    return Math.sqrt(maxDistSq);
  };

  const updateCameraPosition = (cameraPos: THREE.Vector3) => {
    avilaShaderUniforms.uCameraPos.value.copy(cameraPos);
  };

  return {
    rootGroup,
    updateContextSolarMode,
    setAvilaDebugMode,
    getAvilaFurthestPointDistance,
    avilaMesh: avilaTerrainMesh,
    updateCameraPosition,
  };
}
